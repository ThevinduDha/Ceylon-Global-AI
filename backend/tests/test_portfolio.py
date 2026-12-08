import json
from datetime import datetime, timezone
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.modules import portfolio
from app.modules.products import service
from app.schemas.portfolio import Portfolio, PortfolioInput, PortfolioUpdate


@pytest.fixture
def anyio_backend():
    return "asyncio"


def test_draft_schema_rejects_duplicate_selections_and_oversized_drafts():
    base = {"title": None, "introduction": None, "cover_image_id": None}
    item = {"product_id": str(uuid4()), "image_id": None}
    for entries in (
        [item, item],
        [dict(item, product_id=str(uuid4())) for _ in range(13)],
    ):
        with pytest.raises(ValidationError):
            PortfolioInput.model_validate_json(json.dumps(dict(base, items=entries)))


def test_draft_schema_normalizes_copy_and_requires_selected_cover():
    image = str(uuid4())
    value = {
        "title": "  Atelier  ",
        "introduction": "Two\r\nlines",
        "cover_image_id": image,
        "items": [{"product_id": str(uuid4()), "image_id": image}],
    }
    draft = PortfolioInput.model_validate_json(json.dumps(value))
    assert draft.title == "Atelier"
    assert draft.introduction == "Two\nlines"
    with pytest.raises(ValidationError):
        PortfolioInput.model_validate_json(
            json.dumps(dict(value, cover_image_id=str(uuid4())))
        )


@pytest.mark.anyio
async def test_revision_checked_before_comparison_and_equal_update_is_noop(monkeypatch):
    business = uuid4()
    timestamp = datetime.now(timezone.utc)
    draft = PortfolioInput(title=None, introduction=None, cover_image_id=None, items=[])
    model = Portfolio(
        **draft.model_dump(),
        id=uuid4(),
        revision=2,
        created_at=timestamp,
        updated_at=timestamp,
    )
    monkeypatch.setattr(portfolio, "read", AsyncMock(return_value=model))
    monkeypatch.setattr(portfolio, "validate_sources", AsyncMock())
    db = AsyncMock()
    with pytest.raises(service.ProductError) as caught:
        await portfolio.update(
            db, business, PortfolioUpdate(portfolio=draft, expected_revision=1)
        )
    assert caught.value.error[0] == "PORTFOLIO_VERSION_CONFLICT"
    assert (
        await portfolio.update(
            db, business, PortfolioUpdate(portfolio=draft, expected_revision=2)
        )
        == model
    )
    db.execute.assert_not_awaited()


@pytest.mark.anyio
async def test_source_errors_distinguish_unavailable_from_wrong_owned_association(
    monkeypatch,
):
    product, business, image = uuid4(), uuid4(), uuid4()
    draft = PortfolioInput.model_validate_json(
        json.dumps(
            {
                "title": None,
                "introduction": None,
                "cover_image_id": None,
                "items": [{"product_id": str(product), "image_id": str(image)}],
            }
        )
    )
    monkeypatch.setattr(service, "many", AsyncMock(side_effect=[[], []]))
    with pytest.raises(service.ProductError) as unavailable:
        await portfolio.validate_sources(AsyncMock(), business, draft)
    assert unavailable.value.status == 404

    monkeypatch.setattr(
        service,
        "many",
        AsyncMock(
            side_effect=[
                [{"id": product, "status": "active"}],
                [{"id": image, "product_id": uuid4(), "state": "ready"}],
            ]
        ),
    )
    with pytest.raises(service.ProductError) as invalid:
        await portfolio.validate_sources(AsyncMock(), business, draft)
    assert invalid.value.status == 422


def test_preview_allowlist_and_missing_source_photo():
    product = uuid4()
    row = {
        "title": "Textile collection",
        "introduction": "Made locally",
        "revision": 4,
        "cover_image_id": uuid4(),
        "business_name": "Weavers",
        "product_id": product,
        "name": "Scarf",
        "description": None,
        "category": "accessory",
        "craft_type": "batik",
        "image_id": None,
        "production_cost": "9999.99",
        "owner_profile_id": uuid4(),
    }
    preview = portfolio.project([row]).model_dump()
    assert preview["candidate"]["items"] == [
        {
            "name": "Scarf",
            "description": None,
            "category": "accessory",
            "craft_type": "batik",
            "image": None,
        }
    ]
    assert preview["candidate"]["cover_image"] is None
    assert preview["issues"] == [
        {"code": "ITEM_IMAGE_REQUIRED", "product_id": product},
        {"code": "COVER_REQUIRED", "product_id": None},
    ]
    assert preview["approval_token"] is None and preview["expires_at"] is None
