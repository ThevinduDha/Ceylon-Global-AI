from contextlib import asynccontextmanager
from unittest.mock import AsyncMock
from uuid import UUID

import pytest
from fastapi.testclient import TestClient

from app.api.routes import marketplace
from app.core.admission import AdmissionError
from app.core.config import Settings
from app.main import create_app

REFERENCE = "98000000-0000-4000-8000-000000000001"
PATH = f"/me/buyer/marketplace/orders/{REFERENCE}/simulation"
ORDER = {
    "reference": REFERENCE,
    "snapshot": {
        "name": "Fictional batik",
        "business_name": "Fictional workshop",
        "slug": "artisan-0000000000000001",
        "description": None,
        "category": "accessory",
        "craft_type": "batik",
        "image": {"asset_id": REFERENCE, "width": 480, "height": 320, "alt_text": None},
    },
    "unit_price": "1250.00",
    "quantity": 2,
    "total": "2500.00",
    "currency": "LKR",
    "payment_status": "verified",
    "order_status": "placed",
    "sandbox": True,
    "payment_mode": "simulation",
    "provider_reference": None,
    "created_at": "2026-12-31T01:00:00+00:00",
    "updated_at": "2026-12-31T01:00:00+00:00",
}


@pytest.fixture
def boundary(monkeypatch):
    state = {"admission": None}

    @asynccontextmanager
    async def scope(_request, role, *, write=False):
        assert role == "buyer" and write
        if state["admission"]:
            raise AdmissionError(state["admission"])
        yield object(), UUID(REFERENCE)

    value = AsyncMock(return_value=ORDER)
    monkeypatch.setattr(marketplace, "dashboard_scope", scope)
    monkeypatch.setattr(marketplace, "value", value)
    return state, value


@pytest.mark.parametrize(
    "outcome,status",
    [("success", "verified"), ("failed", "failed"), ("cancelled", "cancelled")],
)
def test_outcomes_use_buyer_transaction_and_server_order(boundary, outcome, status):
    _, value = boundary
    value.return_value = {**ORDER, "payment_status": status}
    with TestClient(
        create_app(Settings(_env_file=None, payment_simulation_enabled=True))
    ) as client:
        response = client.post(PATH, json={"outcome": outcome})
    assert response.status_code == 200
    assert response.json()["payment_mode"] == "simulation"
    assert response.json()["payment_status"] == status
    assert response.headers["cache-control"] == "private, no-store"
    assert value.call_args.args[1:] == (
        "SELECT marketplace.simulate_payment(%s,%s)",
        (UUID(REFERENCE), outcome),
    )


@pytest.mark.parametrize(
    "settings",
    [{}, {"payment_simulation_enabled": True, "payhere_sandbox_enabled": True}],
)
def test_disabled_or_provider_mode_cannot_simulate(boundary, settings):
    _, value = boundary
    with TestClient(create_app(Settings(_env_file=None, **settings))) as client:
        assert client.post(PATH, json={"outcome": "success"}).status_code == 503
    value.assert_not_awaited()


@pytest.mark.parametrize("status", [401, 403])
def test_unadmitted_actor_cannot_mutate(boundary, status):
    state, value = boundary
    state["admission"] = status
    with TestClient(
        create_app(Settings(_env_file=None, payment_simulation_enabled=True))
    ) as client:
        assert client.post(PATH, json={"outcome": "success"}).status_code == status
    value.assert_not_awaited()


@pytest.mark.parametrize(
    "payload",
    [
        {"outcome": "verified"},
        {"outcome": "success", "total": "1"},
        {"outcome": None},
        {},
    ],
)
def test_unknown_or_client_payment_fields_are_rejected(boundary, payload):
    _, value = boundary
    with TestClient(
        create_app(Settings(_env_file=None, payment_simulation_enabled=True))
    ) as client:
        assert client.post(PATH, json=payload).status_code == 422
    value.assert_not_awaited()


def test_missing_foreign_or_conflicting_order_is_generic(boundary):
    _, value = boundary
    value.return_value = None
    with TestClient(
        create_app(Settings(_env_file=None, payment_simulation_enabled=True))
    ) as client:
        response = client.post(PATH, json={"outcome": "success"})
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "MARKETPLACE_CONFLICT"


def test_simulation_creation_never_returns_provider_checkout(boundary):
    _, value = boundary
    value.return_value = {**ORDER, "payment_status": "pending"}
    with TestClient(
        create_app(Settings(_env_file=None, payment_simulation_enabled=True))
    ) as client:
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
    assert response.json()["checkout"] is None
    assert "place_simulated_order" in value.call_args.args[1]
