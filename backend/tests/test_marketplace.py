from decimal import Decimal
from uuid import UUID

import pytest
from pydantic import ValidationError

from app.core.config import Settings
from app.modules import payhere
from app.schemas.marketplace import Purchase

REFERENCE = "98000000-0000-4000-8000-000000000001"


def config():
    return Settings(
        _env_file=None,
        payhere_sandbox_enabled=True,
        payhere_merchant_id="1234567",
        payhere_merchant_secret="fictional-merchant-secret",
        payhere_notify_url="https://callback.example.com/marketplace/payhere/notify",
        payment_db_password="fictional-password",
    )


def test_provider_disabled_by_default():
    assert not payhere.enabled(Settings(_env_file=None))


@pytest.mark.parametrize("status, expected", list(payhere.STATUSES.items()))
def test_signed_fixture_notification(status, expected):
    settings = config()
    fields = {
        "merchant_id": settings.payhere_merchant_id,
        "order_id": REFERENCE,
        "payhere_amount": "2500.00",
        "payhere_currency": "LKR",
        "status_code": status,
        "payment_id": "fixture001",
    }
    fields["md5sig"] = payhere.signature(
        settings, fields["merchant_id"], REFERENCE, "2500.00", "LKR", status
    )
    assert payhere.verify_notification(settings, fields) == (
        UUID(REFERENCE),
        Decimal("2500.00"),
        "LKR",
        expected,
        "fixture001",
    )
    for key, value in (
        ("payhere_amount", "1.00"),
        ("payhere_amount", "1e1000000000"),
        ("payhere_currency", "USD"),
        ("merchant_id", "999999"),
        ("order_id", "98000000-0000-4000-8000-000000000002"),
        ("md5sig", "FORGED"),
    ):
        assert payhere.verify_notification(settings, {**fields, key: value}) is None


def test_checkout_is_sandbox_and_has_no_secret():
    settings = config()
    payload = payhere.checkout(
        settings,
        {
            "reference": REFERENCE,
            "total": "2500.00",
            "currency": "LKR",
            "payment_status": "pending",
            "provider_reference": None,
            "snapshot": {"name": "Fictional textile"},
        },
    )
    assert payload["url"] == payhere.CHECKOUT_URL
    assert payload["fields"]["amount"] == "2500.00"
    assert "fictional-merchant-secret" not in str(payload)
    assert payload["fields"]["email"] == "buyer@example.com"


@pytest.mark.parametrize("quantity", [0, -1, 100001, True, "2", 2.5])
def test_invalid_quantity(quantity):
    with pytest.raises(ValidationError):
        Purchase(
            asset_id=REFERENCE,
            revision=1,
            price="1200",
            currency="LKR",
            quantity=quantity,
            request_key=REFERENCE,
        )


def test_order_jsonb_projection_is_serialized_by_actor_endpoint(monkeypatch):
    from contextlib import asynccontextmanager

    from fastapi.testclient import TestClient

    from app.api.routes import marketplace
    from app.main import create_app

    order = {
        "reference": REFERENCE,
        "snapshot": {
            "name": "Fictional batik",
            "business_name": "Fictional workshop",
            "slug": "artisan-0000000000000001",
            "description": None,
            "category": "accessory",
            "craft_type": "batik",
            "image": {
                "asset_id": REFERENCE,
                "width": 480,
                "height": 320,
                "alt_text": None,
            },
        },
        "unit_price": "1250.00",
        "quantity": 2,
        "total": "2500.00",
        "currency": "LKR",
        "payment_status": "pending",
        "order_status": "placed",
        "sandbox": True,
        "created_at": "2026-12-18T01:00:00+00:00",
        "updated_at": "2026-12-18T01:00:00+00:00",
        "provider_reference": None,
    }

    @asynccontextmanager
    async def scope(_request, role, *, write=False):
        assert role == "buyer"
        yield object(), UUID(REFERENCE)

    async def value(_connection, query, args=()):
        if "place_order" in query:
            assert args[4] == 2
            return order
        return [order]

    monkeypatch.setattr(marketplace, "dashboard_scope", scope)
    monkeypatch.setattr(marketplace, "value", value)
    app = create_app(Settings(_env_file=None))
    with TestClient(app) as client:
        response = client.post(
            "/me/buyer/marketplace/orders",
            json={
                "asset_id": REFERENCE,
                "revision": 1,
                "price": "1250.00",
                "currency": "LKR",
                "quantity": 2,
                "request_key": REFERENCE,
            },
        )
        assert response.status_code == 200
        assert response.json()["order"]["total"] == "2500.00"
        assert response.json()["checkout"] is None
        result = client.get("/me/buyer/marketplace/orders")
        assert result.status_code == 200
        assert result.json()["orders"][0]["snapshot"]["image"]["asset_id"] == REFERENCE


def test_gallery_filters_require_one_currency(monkeypatch):
    from contextlib import asynccontextmanager

    from fastapi.testclient import TestClient

    from app.api.routes import dashboards
    from app.main import create_app

    requests = []

    @asynccontextmanager
    async def scope(_request, role):
        assert role == "buyer"
        yield object(), UUID(REFERENCE)

    async def many(_connection, query, args):
        requests.append((query, args))
        return []

    monkeypatch.setattr(dashboards, "dashboard_scope", scope)
    monkeypatch.setattr(dashboards.service, "many", many)
    with TestClient(create_app(Settings(_env_file=None))) as client:
        assert client.get("/me/buyer/gallery?sort=price_asc").status_code == 422
        assert client.get("/me/buyer/gallery?minimum=10").status_code == 422
        assert (
            client.get(
                "/me/buyer/gallery?currency=LKR&minimum=20&maximum=10"
            ).status_code
            == 422
        )
        assert requests == []
        result = client.get(
            "/me/buyer/gallery",
            params={
                "q": "batik",
                "craft": "batik",
                "category": "accessory",
                "currency": "LKR",
                "minimum": 10,
                "maximum": 100,
                "availability": "in_stock",
                "sort": "price_desc",
            },
        )
        assert result.status_code == 200
        query, args = requests[0]
        assert query.count("%s") == len(args)
        assert "LKR" in args and "price_desc" in args and "batik" in args
        assert Decimal(10) in args and Decimal(100) in args
        assert "meta.offer ->> 'currency'" in query
