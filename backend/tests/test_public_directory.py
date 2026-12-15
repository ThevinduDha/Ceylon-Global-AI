from datetime import datetime, timezone
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.modules import portfolio, portfolio_publication, public_directory
from app.modules.products.service import ProductError
from app.schemas.portfolio import PortfolioDiscovery

SLUG = "artisan-0000000000000000"
ASSET = uuid4()
IMAGE = {"asset_id": str(ASSET), "width": 640, "height": 640, "alt_text": "Batik"}


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
def edition():
    return {
        "slug": SLUG,
        "asset_count": 1,
        "assets": [ASSET],
        "projection": {
            "slug": SLUG,
            "title": "Batik textiles",
            "business_name": "Fictional studio",
            "introduction": "Textile " * 40,
            "contact": {"email": "approved@example.test"},
            "cover_image": IMAGE,
            "items": [
                {
                    "name": "Scarf",
                    "description": "Batik textile",
                    "craft_type": "batik",
                    "category": "accessory",
                    "image": IMAGE,
                }
            ],
        },
    }


def test_directory_projection_excludes_contact_and_requires_current_assets(edition):
    card = public_directory.directory_item(edition)
    assert card is not None
    assert len(card.introduction) <= 240
    assert card.categories == ["accessory"] and card.crafts == ["batik"]
    assert card.products[0].name == "Scarf"
    assert "approved@example.test" not in card.model_dump_json()
    edition["assets"] = []
    assert public_directory.directory_item(edition) is None


@pytest.mark.anyio
async def test_filter_arguments_are_bound_and_pagination_is_capped(
    monkeypatch, edition
):
    many = AsyncMock(return_value=[edition] * 13)
    monkeypatch.setattr(public_directory, "many", many)
    result = await public_directory.directory_page(
        None, "batik%_", "accessory", "batik", 2
    )
    args = many.await_args.args
    assert "p.discoverable" in args[1] and "ORDER BY" in args[1]
    assert "batik%_" not in args[1]
    assert args[2] == (
        1,
        "accessory",
        "accessory",
        "batik",
        "batik",
        "batik%_",
        "batik%_",
        "batik%_",
        13,
        12,
    )
    assert len(result.items) == 12 and result.next_page == 3
    assert (
        await public_directory.directory_page(None, "", None, None, 50)
    ).next_page is None


@pytest.mark.parametrize(
    "query",
    [
        "page=0",
        "page=51",
        "page=1&page=2",
        "q=%00",
        "q=" + "a" * 81,
        "category=unknown",
        "craft=unknown",
        "unknown=true",
    ],
)
def test_directory_rejects_invalid_inputs(query):
    with TestClient(create_app(Settings())) as client:
        assert client.get("/public/artisans?" + query).status_code == 422


def test_directory_unavailable_and_anonymous_owner_write_rejected():
    with TestClient(create_app(Settings())) as client:
        assert client.get("/public/artisans").status_code == 503
        assert (
            client.post(
                "/me/portfolio/discovery",
                json={
                    "expected_revision": 2,
                    "discoverable": True,
                },
            ).status_code
            == 401
        )


@pytest.mark.anyio
async def test_consent_requires_current_published_owner_edition(monkeypatch):
    identity = uuid4()
    draft = {"id": uuid4(), "revision": 2, "published_at": None, "discoverable": False}
    monkeypatch.setattr(portfolio, "load_rows", AsyncMock(return_value=[draft]))
    advance = AsyncMock()
    monkeypatch.setattr(portfolio_publication, "_advance", advance)
    connection = AsyncMock()
    request = PortfolioDiscovery(expected_revision=2, discoverable=True)
    with pytest.raises(ProductError) as missing:
        await portfolio_publication.change_discovery(connection, identity, request)
    assert missing.value.error[0] == "PORTFOLIO_NOT_READY"
    connection.execute.assert_not_awaited()
    draft["published_at"] = datetime.now(timezone.utc)
    with pytest.raises(ProductError) as stale:
        await portfolio_publication.change_discovery(
            connection, identity, request.model_copy(update={"expected_revision": 1})
        )
    assert stale.value.error[0] == "PORTFOLIO_VERSION_CONFLICT"
    connection.execute.assert_not_awaited()
    await portfolio_publication.change_discovery(connection, identity, request)
    assert connection.execute.await_args.args[1] == (True, identity, draft["id"])
    advance.assert_awaited_once_with(connection, identity, draft["id"])
