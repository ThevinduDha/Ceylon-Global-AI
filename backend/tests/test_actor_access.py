from contextlib import asynccontextmanager
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.api import protected
from app.api.routes import actor, dashboards, public_portfolios
from app.core.admission import AdmissionError
from app.core.config import Settings
from app.main import create_app
from app.schemas.portfolio import DirectoryPage

SUBJECT = UUID("81b58748-aa22-48d9-9485-127da1b145c7")
ROLES = ["artisan", "buyer", "operator"]


@pytest.fixture
def actor_app(monkeypatch):
    app = create_app(
        Settings(
            _env_file=None,
            local_auth=True,
            local_actor_access=True,
            actor_enrolment_key=SecretStr("fixture-coordinator-key-only-for-tests"),
        )
    )
    state = {"row": ("artisan", "active"), "otp": False, "invalid": False}

    async def admitted(request, *, signup_proof=False):
        if request.headers.get("authorization") != "Bearer fixture" or state["invalid"]:
            raise AdmissionError(401)
        if signup_proof != state["otp"]:
            raise AdmissionError(403)
        return SUBJECT

    class Connection:
        async def execute(self, statement, parameters):
            assert statement.startswith("SELECT role, status")
            assert parameters == (SUBJECT,)
            return self

        async def fetchone(self):
            return state["row"]

    @asynccontextmanager
    async def transaction(pool, subject, *, read_only, login):
        assert subject == SUBJECT and read_only and login == "cgai_actor_lookup_login"
        yield Connection()

    async def pool():
        return object()

    monkeypatch.setattr(protected, "session_identity", admitted)
    monkeypatch.setattr(actor, "session_identity", admitted)
    monkeypatch.setattr(protected, "profile_transaction", transaction)
    with TestClient(app) as client:
        app.state.get_actor_pool = pool
        yield client, state


@pytest.mark.parametrize("role", ROLES)
@pytest.mark.parametrize("target", ROLES)
def test_workspace_matrix(actor_app, role, target):
    client, state = actor_app
    state["row"] = (role, "active")
    result = client.get(
        f"/me/{target}/workspace", headers={"Authorization": "Bearer fixture"}
    )
    assert result.status_code == (200 if target == role else 403)
    assert result.headers["cache-control"] == "private, no-store"


@pytest.mark.parametrize("row", [None, ("unknown", "active"), ("artisan", "revoked")])
def test_role_lookup_fails_closed(actor_app, row):
    client, state = actor_app
    state["row"] = row
    assert client.get("/me/actor").status_code == 401
    assert (
        client.get("/me/actor", headers={"Authorization": "Bearer fixture"}).status_code
        == 403
    )


def test_revocation_is_rechecked_and_contract_contains_no_identity(actor_app):
    client, state = actor_app
    headers = {"Authorization": "Bearer fixture"}
    assert client.get("/me/actor", headers=headers).json() == {
        "role": "artisan",
        "account_state": "active",
        "destination": "/dashboard",
    }
    state["row"] = ("artisan", "revoked")
    assert client.get("/me/actor", headers=headers).status_code == 403
    state["invalid"] = True
    assert client.get("/me/actor", headers=headers).status_code == 401


@pytest.mark.parametrize("role", ["buyer", "operator"])
def test_legacy_artisan_endpoints_deny_other_actors(actor_app, role):
    client, state = actor_app
    state["row"] = (role, "active")
    product = str(SUBJECT)
    headers = {"Authorization": "Bearer fixture"}
    for method, path in (
        ("GET", "/me"),
        ("POST", "/me/profile"),
        ("POST", "/me/onboarding/complete"),
        ("GET", "/me/products"),
        ("GET", f"/me/products/{product}/images/{product}"),
        ("GET", f"/me/products/{product}/ai-analyses"),
        ("GET", f"/me/products/{product}/market-intelligence/availability"),
        ("GET", f"/me/products/{product}/export-readiness/availability"),
        ("POST", "/me/export-consultant/query"),
        ("GET", "/me/export-consultant/history"),
        ("GET", "/me/portfolio"),
    ):
        assert client.request(method, path, headers=headers).status_code == 403, path


def test_anonymous_directory_has_no_actor_guard(actor_app, monkeypatch):
    client, _ = actor_app

    async def directory(*args, **kwargs):
        return DirectoryPage(items=[], next_page=None)

    @asynccontextmanager
    async def transaction(*args, **kwargs):
        yield object()

    class Pool:
        connection = staticmethod(transaction)

    async def pool():
        return Pool()

    monkeypatch.setattr(public_portfolios, "directory_page", directory)
    client.app.state.get_publication_pool = pool
    assert client.get("/public/artisans").status_code == 200


@pytest.mark.parametrize(
    ("method", "path", "required"),
    [
        ("GET", "/me/artisan/dashboard", "artisan"),
        ("GET", "/me/buyer/gallery", "buyer"),
        ("GET", "/me/buyer/saved", "buyer"),
        ("PUT", "/me/buyer/saved/artisan/artisan-0000000000000001", "buyer"),
        ("DELETE", "/me/buyer/saved/artisan/artisan-0000000000000001", "buyer"),
        ("GET", "/me/operator/dashboard", "operator"),
    ],
)
def test_dashboard_endpoints_deny_missing_wrong_and_revoked_roles(
    actor_app, method, path, required
):
    client, state = actor_app
    headers = {"Authorization": "Bearer fixture"}
    assert client.request(method, path).status_code == 401
    for actor_role in set(ROLES) - {required}:
        state["row"] = (actor_role, "active")
        response = client.request(method, path, headers=headers)
        assert response.status_code == 403
        assert response.headers["cache-control"] == "private, no-store"
    state["row"] = (required, "suspended")
    assert client.request(method, path, headers=headers).status_code == 403


@pytest.mark.parametrize(
    ("method", "eligible", "expected"),
    [
        ("PUT", True, 204),
        ("PUT", False, 404),
        ("DELETE", False, 204),
    ],
)
def test_buyer_mutation_uses_bound_identity_and_current_eligibility(
    actor_app, monkeypatch, method, eligible, expected
):
    client, state = actor_app
    state["row"] = ("buyer", "active")
    calls = []

    class Connection:
        async def execute(self, statement, parameters):
            calls.append((statement, parameters))
            return self

        async def fetchone(self):
            return (True,)

    @asynccontextmanager
    async def transaction(_pool, subject, *, read_only, login):
        assert subject == SUBJECT and not read_only and login == "cgai_buyer_login"
        yield Connection()

    async def one(_connection, statement, parameters):
        assert "gallery.current_items" in statement
        assert parameters == ("artisan", "artisan-0000000000000001", SUBJECT)
        return {"eligible": eligible}

    async def pool(role):
        assert role == "buyer"
        return object()

    monkeypatch.setattr(dashboards, "profile_transaction", transaction)
    monkeypatch.setattr(dashboards.service, "one", one)
    client.app.state.get_dashboard_pool = pool
    result = client.request(
        method,
        "/me/buyer/saved/artisan/artisan-0000000000000001",
        headers={"Authorization": "Bearer fixture"},
    )
    assert result.status_code == expected
    assert calls[0][1] == ("buyer", True)
    if method == "DELETE":
        assert "DELETE FROM gallery.saved_items" in calls[1][0]
        assert calls[1][1][0] == SUBJECT


@pytest.mark.parametrize("saved", [False, True], ids=["gallery", "saved"])
def test_buyer_projection_validates_jsonb_asset_id(actor_app, monkeypatch, saved):
    client, _ = actor_app
    slug = "artisan-0000000000000001"
    item = {
        "kind": "artisan",
        "target": slug,
        "slug": slug,
        "name": "Fictional workshop",
        "business_name": "Fictional workshop",
        "category": None,
        "image": {
            "asset_id": str(SUBJECT),
            "width": 480,
            "height": 320,
            "alt_text": None,
        },
        "has_contact": False,
        "saved": saved,
    }

    @asynccontextmanager
    async def scope(_request, role):
        assert role == "buyer"
        yield object(), SUBJECT

    async def rows(_connection, _sql, _parameters):
        return [{"kind": "artisan", "target": slug, "item": item}] if saved else [item]

    monkeypatch.setattr(dashboards, "dashboard_scope", scope)
    monkeypatch.setattr(dashboards.service, "many", rows)
    result = client.get(
        "/me/buyer/saved" if saved else "/me/buyer/gallery?kind=artisan"
    )
    assert result.status_code == 200
    returned = result.json()["items"][0]
    assert (returned["item"] if saved else returned) == item


@pytest.mark.parametrize(
    ("flags", "vision", "consultant", "portfolio"),
    [
        ({}, "disabled", "deterministic", "disabled"),
        ({"export_response_provider": "disabled"}, "disabled", "disabled", "disabled"),
        ({"local_vision_enabled": True}, "legacy-cu126", "deterministic", "disabled"),
        (
            {"local_vision_enabled": True, "local_vision_runtime": "cpu-v5"},
            "cpu-v5",
            "deterministic",
            "disabled",
        ),
        (
            {
                "local_consultant_article1_enabled": True,
                "local_portfolio_description_enabled": True,
            },
            "disabled",
            "local-qwen",
            "local-qwen",
        ),
        (
            {
                "gemini_product_enabled": True,
                "gemini_consultant_enabled": True,
                "gemini_portfolio_enabled": True,
            },
            "gemini",
            "gemini",
            "gemini",
        ),
        (
            {"gemini_consultant_enabled": True, "export_response_provider": "disabled"},
            "disabled",
            "disabled",
            "disabled",
        ),
    ],
)
def test_operator_fetches_only_read_projections(
    actor_app, monkeypatch, flags, vision, consultant, portfolio
):
    client, state = actor_app
    state["row"] = ("operator", "active")
    # Inspect configuration only; never construct or call a model in this test.
    client.app.state.settings = client.app.state.settings.model_copy(update=flags)

    class Connection:
        async def execute(self, statement, parameters):
            assert statement.startswith("SELECT app_access.require_dashboard_actor")
            assert parameters == ("operator", False)
            return self

        async def fetchone(self):
            return (True,)

    @asynccontextmanager
    async def transaction(_pool, subject, *, read_only, login):
        assert subject == SUBJECT and read_only and login == "cgai_operator_login"
        yield Connection()

    async def one(_connection, statement, parameters):
        assert statement.lstrip().startswith("SELECT statement_timestamp()")
        assert "evidence." not in statement
        assert "operations.market" in statement and not parameters
        return {
            "as_of": "2026-12-17T00:00:00Z",
            "sources": [],
            "ingestion": [],
            "quality": [],
            "market": [],
            "knowledge": [],
            "trade": {"rows": 0, "available": 0, "last_retrieved": None},
        }

    async def pool(role):
        assert role == "operator"
        return object()

    monkeypatch.setattr(dashboards, "profile_transaction", transaction)
    monkeypatch.setattr(dashboards.service, "one", one)
    client.app.state.get_dashboard_pool = pool
    headers = {"Authorization": "Bearer fixture"}
    result = client.get("/me/operator/dashboard", headers=headers)
    assert result.status_code == 200
    assert result.json()["api"] == "responding"
    assert (
        result.json()["vision"],
        result.json()["consultant"],
        result.json()["portfolio"],
    ) == (vision, consultant, portfolio)
    assert client.post("/me/operator/dashboard", headers=headers).status_code == 405


def test_signup_operations_require_trusted_coordinator(actor_app):
    client, _ = actor_app
    assert client.post("/auth/enrol/operator", json={}).status_code == 404
    assert (
        client.post("/auth/enrol/buyer", json={"role": "operator"}).status_code == 403
    )
    headers = {"X-Ceylon-Enrolment": "fixture-coordinator-key-only-for-tests"}
    invalid = {
        "email": "buyer@example.test",
        "password": "synthetic-test-password",
        "full_name": "Buyer",
        "role": "operator",
    }
    rejected = client.post("/auth/enrol/buyer", json=invalid, headers=headers)
    assert (
        rejected.status_code == 422 and "synthetic-test-password" not in rejected.text
    )
    assert (
        client.post(
            "/auth/enrol/complete",
            json={"continuation": "a" * 64},
            headers={**headers, "Authorization": "Bearer fixture"},
        ).status_code
        == 403
    )


@pytest.mark.parametrize(
    "settings",
    [
        {"local_demo_accounts": False},
        {"environment": "production"},
        {"local_supabase_url": "https://example.test"},
    ],
)
def test_demo_gate_is_closed_outside_approved_local_conditions(monkeypatch, settings):
    from scripts import provision_local_actors

    monkeypatch.setattr(
        provision_local_actors,
        "read_cli_key",
        lambda: pytest.fail("Reached live project"),
    )
    local = {
        "environment": "development",
        "local_auth": True,
        "local_actor_access": True,
        "local_demo_accounts": True,
        "local_supabase_url": provision_local_actors.API_URL,
    }
    with pytest.raises(provision_local_actors.SmokeTestError, match="disabled"):
        provision_local_actors.ensure_local(
            Settings(_env_file=None, **(local | settings)), demo=True
        )
