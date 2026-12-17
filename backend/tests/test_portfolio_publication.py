from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.api.routes import public_portfolios
from app.core.config import Settings
from app.main import create_app
from app.modules import portfolio
from app.modules import portfolio_publication as publication
from app.modules.products import service
from app.schemas.portfolio import PortfolioPublish

SLUG = "artisan-0000000000000000"
KEY = SecretStr("local-test-signing-key-used-only-in-tests")
NOW = datetime.now(timezone.utc)


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
def ready():
    product, image, draft = uuid4(), uuid4(), uuid4()
    return [
        {
            "id": draft,
            "slug": SLUG,
            "revision": 2,
            "title": "Silk",
            "introduction": "A small collection",
            "business_name": "Atelier",
            "product_id": product,
            "image_id": image,
            "cover_image_id": image,
            "width": 640,
            "height": 960,
            "alt_text": "Woven scarf",
            "name": "Scarf",
            "description": "A woven piece",
            "category": "accessory",
            "craft_type": "handloom",
            "production_cost": "100.00",
            "object_key": "internal",
            "byte_size": 48,
            "approved_revision": None,
            "approval_digest": None,
        }
    ]


@pytest.mark.parametrize(
    "difference",
    [
        "title",
        "description",
        "contact",
        "cover_image_id",
        "wrong_owner",
        "expiry",
        "token",
    ],
)
def test_signed_preview_rejects_drift_and_wrong_scope(ready, difference):
    owner = uuid4()
    draft = ready[0]["id"]
    reviewed = portfolio.project(ready)
    proof = publication.approve_preview(reviewed, KEY, owner, draft, now=NOW)
    assert proof.approval_token and proof.expires_at
    publication._verify(proof.approval_token, reviewed, KEY, owner, draft, NOW)
    time = NOW
    token = proof.approval_token
    if difference == "wrong_owner":
        owner = uuid4()
    elif difference == "expiry":
        time += timedelta(minutes=15)
    elif difference == "token":
        token = ("A" if token[0] != "A" else "B") + token[1:]
    elif difference == "contact":
        ready[0]["contact"] = {"email": "different@example.test"}
    else:
        ready[0][difference] = uuid4() if difference == "cover_image_id" else "Changed"
    with pytest.raises(service.ProductError) as result:
        publication._verify(token, portfolio.project(ready), KEY, owner, draft, time)
    assert result.value.error[0] == "PREVIEW_STALE"


def test_public_snapshot_uses_only_explicit_contact(ready):
    ready[0].update(
        {
            "contact": {
                "email": "studio@example.test",
                "website": "https://example.test",
            },
            "auth_email": "private@example.test",
            "consultation_history": "private consultation",
        }
    )
    edition, _ = publication._snapshot(portfolio.project(ready).candidate, SLUG)
    payload = edition.model_dump_json()
    assert edition.contact.email == "studio@example.test"
    assert "private" not in payload


@pytest.mark.anyio
async def test_incomplete_preview_has_no_proof_and_cannot_write(ready, monkeypatch):
    ready[0]["introduction"] = None
    owner = uuid4()
    preview = publication.approve_preview(
        portfolio.project(ready), KEY, owner, ready[0]["id"], now=NOW
    )
    assert preview.approval_token is None
    monkeypatch.setattr(portfolio, "load_rows", AsyncMock(return_value=ready))
    connection = AsyncMock()
    request = PortfolioPublish(expected_revision=2, approval_token="A" * 75)
    with pytest.raises(service.ProductError) as result:
        await publication.publish(connection, uuid4(), owner, request, KEY)
    assert result.value.error[0] == "PORTFOLIO_NOT_READY"
    connection.execute.assert_not_awaited()


@pytest.mark.anyio
async def test_public_projection_requires_exact_assets_and_allowlist(
    ready, monkeypatch
):
    edition, _ = publication._snapshot(portfolio.project(ready).candidate, SLUG)
    encoded = edition.model_dump(mode="json")
    assert set(encoded) == {
        "slug",
        "title",
        "introduction",
        "business_name",
        "cover_image",
        "items",
    }
    assert set(encoded["items"][0]) == {
        "name",
        "description",
        "category",
        "craft_type",
        "image",
    }
    assert set(encoded["cover_image"]) == {"asset_id", "width", "height", "alt_text"}
    row = {
        "projection_version": 1,
        "projection": encoded,
        "asset_count": 1,
        "asset_id": edition.cover_image.asset_id,
        "object_key": "unused",
        "byte_size": 48,
    }
    query = AsyncMock(return_value=[row])
    monkeypatch.setattr(service, "many", query)
    assert (await publication.public_edition(AsyncMock(), SLUG))[0] == edition
    for corrupted in (
        dict(row, asset_id=uuid4()),
        dict(row, asset_count=2),
        dict(row, projection=dict(encoded, production_cost="100.00")),
        dict(row, projection_version=2),
    ):
        query.return_value = [corrupted]
        with pytest.raises(service.ProductError) as result:
            await publication.public_edition(AsyncMock(), SLUG)
        assert result.value.error[0] == "PUBLIC_NOT_FOUND"


def test_anonymous_page_and_asset_routes_are_no_store_and_fail_closed(
    ready, monkeypatch
):
    edition, _ = publication._snapshot(portfolio.project(ready).candidate, SLUG)
    asset = edition.cover_image.asset_id
    loader = AsyncMock(return_value=(edition, {asset: ("approved-object", 5)}))
    monkeypatch.setattr(public_portfolios, "load_edition", loader)
    download = AsyncMock(return_value=b"image")
    monkeypatch.setattr(
        public_portfolios,
        "storage",
        lambda _: type("Storage", (), {"download": download})(),
    )
    with TestClient(create_app(Settings(_env_file=None))) as browser:
        path = "/public/portfolios/" + SLUG
        for response, expected in (
            (browser.get(path), 200),
            (browser.get(f"{path}/images/{asset}"), 200),
            (browser.get(f"{path}/images/{uuid4()}"), 404),
            (browser.get("/public/portfolios/bad"), 404),
        ):
            assert response.status_code == expected
            assert response.headers["cache-control"] == "no-store"
            assert response.headers["x-robots-tag"] == "noindex, nofollow"
        download.assert_awaited_once_with("approved-object", 5)
