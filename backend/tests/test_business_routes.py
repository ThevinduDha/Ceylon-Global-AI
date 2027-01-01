from contextlib import asynccontextmanager
from datetime import datetime, timezone
from unittest.mock import AsyncMock
from uuid import uuid4

import httpx
import pytest
from pydantic import ValidationError

from app.api import protected
from app.api.routes import business as routes
from app.api.routes import profile
from app.core.config import Settings
from app.core.profile_database import ProfileDatabaseError
from app.main import create_app
from app.modules.business import service
from app.schemas.business import DISTRICT_PROVINCES, BusinessInput, BusinessReplacement

pytestmark = pytest.mark.anyio
COMPLETE = "/me/onboarding/complete"
EDIT = "/me/business"
REQUIRED = {
    "name": "Test Batik",
    "business_type": "small_business",
    "district_code": "galle",
    "business_stage": "selling",
    "primary_craft": "batik",
}


@pytest.fixture
def anyio_backend():
    return "asyncio"


def test_canonical_names_and_choices():
    name = "\u0085\u0d9a  e\u0301 \u0ba4\U0001f9f5\u3000"
    model = BusinessInput.model_validate(
        REQUIRED | {"name": name, "objectives": ["improve_pricing", "build_portfolio"]}
    )
    assert model.name == name.strip("\u0085\u3000")
    assert model.objectives == ["build_portfolio", "improve_pricing"]
    assert model.sales_channels == [] and model.market_experience is None
    assert len(DISTRICT_PROVINCES) == 25
    assert (
        BusinessInput.model_validate(REQUIRED | {"name": "🧵" * 100}).name == "🧵" * 100
    )


@pytest.mark.parametrize(
    "changes",
    [
        {"name": "\u3000"},
        {"name": "x" * 101},
        {"name": "\0"},
        {"name": "\ud800"},
        {"name": 8},
        {"business_type": "unlisted"},
        {"district_code": "Galle"},
        {"business_stage": "new"},
        {"primary_craft": "ceramics"},
        {"sales_channels": None},
        {"sales_channels": ["direct_in_person"] * 2},
        {"sales_channels": ["direct_in_person"] * 6},
        {"sales_channels": ["unlisted"]},
        {"market_experience": True},
        {"market_experience": "unknown"},
        {"objectives": None},
        {"objectives": [None]},
        {"objectives": ["improve_pricing"] * 2},
        {
            "objectives": [
                "improve_pricing",
                "build_portfolio",
                "grow_local_sales",
                "find_export_markets",
            ]
        },
        {"owner_profile_id": "sensitive"},
        {"id": "immutable"},
        {"province_code": "eastern"},
        {"onboarding_completed_at": "immutable"},
        {"revision": 12},
    ],
)
def test_invalid_business_fields(changes):
    with pytest.raises(ValidationError):
        BusinessInput.model_validate(REQUIRED | changes)


@pytest.mark.parametrize("revision", [0, True, "1", 1.0, 2_147_483_648, None])
def test_invalid_revision(revision):
    with pytest.raises(ValidationError):
        BusinessReplacement.model_validate(
            {"business": REQUIRED, "expected_revision": revision}
        )


class FakeResult:
    def __init__(self, value):
        self.value = value

    async def fetchone(self):
        return self.value


@pytest.fixture
async def api(monkeypatch):
    owner, business_id = uuid4(), uuid4()
    now = datetime.now(timezone.utc)
    fields = (*REQUIRED.values(), [], None, [], ["batik"], None)
    row = (business_id, *fields, now, now, now, 1)
    operations = []
    expected = []
    failures = []

    async def admit(*_):
        return owner

    class Connection:
        async def execute(self, sql, arguments):
            exp_sql, exp_args, value = expected.pop(0)
            assert (sql, arguments) == (exp_sql, exp_args)
            operations.append(sql)
            return FakeResult(value)

    @asynccontextmanager
    async def transaction(_pool, user):
        assert user == owner
        try:
            yield Connection()
            if failures:
                raise failures.pop(0)
        except Exception:
            operations.append("rollback")
            raise
        operations.append("commit")

    monkeypatch.setattr(protected, "admit", admit)
    monkeypatch.setattr(routes, "profile_transaction", transaction)
    monkeypatch.setattr(profile, "profile_transaction", transaction)
    app = create_app(
        Settings(
            _env_file=None,
            local_auth=True,
            local_supabase_url="http://127.0.0.1:54321",
            local_supabase_publishable_key="sb_publishable_test",
        )
    )
    app.state.auth_http = object()
    app.state.get_profile_pool = AsyncMock()
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://test",
        headers={"Authorization": "Bearer test"},
    ) as client:
        yield client, owner, row, expected, operations, failures
    assert not expected and not failures


async def test_completed_snapshot_is_one_read(api):
    client, owner, row, expected, operations, _ = api
    expected.append(
        (service.SELECT_ACCOUNT, (owner,), (owner, "Maker", row[-2], row[-2], *row))
    )
    response = await client.get("/me")
    account = response.json()
    assert response.status_code == 200 and account["id"] == account["profile"]["id"]
    assert account["onboarding_status"] == "complete"
    assert account["business"]["province_code"] == "southern"
    assert "owner_profile_id" not in account["business"]
    assert operations == [service.SELECT_ACCOUNT, "commit"]


@pytest.mark.parametrize(
    "case",
    ["created", "equivalent", "conflict", "missing-profile", "rollback", "no-winner"],
)
async def test_completion_transaction(api, case):
    client, owner, row, expected, operations, failures = api
    expected.append(
        (
            service.SELECT_PROFILE,
            (owner,),
            None if case == "missing-profile" else (owner,),
        )
    )
    created = case in {"created", "rollback"}
    if case != "missing-profile":
        expected.append(
            (service.INSERT_BUSINESS, (owner, *row[1:11]), row if created else None)
        )
    if case in {"equivalent", "conflict", "no-winner"}:
        winner = (row[0], "Different", *row[2:]) if case == "conflict" else row
        expected.append(
            (service.SELECT_BUSINESS, (owner,), None if case == "no-winner" else winner)
        )
    if case == "rollback":
        failures.append(ProfileDatabaseError("private database fault"))
    response = await client.post(COMPLETE, json=REQUIRED | {"name": " Test Batik "})
    statuses = {
        "created": 201,
        "equivalent": 200,
        "conflict": 409,
        "missing-profile": 409,
        "rollback": 503,
        "no-winner": 503,
    }
    assert response.status_code == statuses[case]
    assert response.headers["cache-control"] == "private, no-store"
    codes = {
        "conflict": "ONBOARDING_ALREADY_COMPLETE",
        "missing-profile": "PROFILE_REQUIRED",
        "rollback": "SERVICE_UNAVAILABLE",
        "no-winner": "SERVICE_UNAVAILABLE",
    }
    if case in codes:
        assert response.json()["error"]["code"] == codes[case]
        assert "private" not in response.text and operations[-1] == "rollback"
    else:
        assert response.json()["id"] == str(row[0]) and operations[-1] == "commit"


@pytest.mark.parametrize(
    "case", ["replace", "no-op", "stale", "missing-business", "missing-profile"]
)
async def test_revision_and_missing_business(api, case):
    client, owner, row, expected, operations, _ = api
    expected.append(
        (
            service.SELECT_PROFILE,
            (owner,),
            None if case == "missing-profile" else (owner,),
        )
    )
    if case != "missing-profile":
        expected.append(
            (
                service.SELECT_BUSINESS + " FOR NO KEY UPDATE",
                (owner,),
                None if case == "missing-business" else row,
            )
        )
    name = REQUIRED["name"] if case == "no-op" else "Edited"
    if case == "replace":
        updated = (row[0], name, *row[2:-1], 2)
        expected.append(
            (service.UPDATE_BUSINESS, (name, *row[2:11], owner, 1), updated)
        )
    response = await client.put(
        EDIT,
        json={
            "business": REQUIRED | {"name": name},
            "expected_revision": 2 if case == "stale" else 1,
        },
    )
    conflicts = {
        "stale": "BUSINESS_VERSION_CONFLICT",
        "missing-business": "ONBOARDING_REQUIRED",
        "missing-profile": "PROFILE_REQUIRED",
    }
    if case in conflicts:
        assert (
            response.status_code == 409
            and response.json()["error"]["code"] == conflicts[case]
        )
        assert operations[-1] == "rollback"
    else:
        assert response.status_code == 200
        assert response.json()["revision"] == (2 if case == "replace" else 1)
        assert response.json()["id"] == str(row[0])
        assert (
            response.json()["onboarding_completed_at"] == response.json()["created_at"]
        )
        assert operations[-1] == "commit"


@pytest.mark.parametrize(
    "content_type, body",
    [("text/plain", "{}"), ("application/json", "{"), ("application/json", " " * 8193)],
)
async def test_invalid_request_is_bounded_and_sanitized(api, content_type, body):
    client, _, _, _, operations, _ = api
    response = await client.post(
        COMPLETE, content=body, headers={"Content-Type": content_type}
    )
    assert (
        response.status_code == 422
        and response.json()["error"]["code"] == "VALIDATION_ERROR"
    )
    assert operations == []


async def test_account_commit_failure_returns_no_snapshot(api):
    client, owner, _, expected, operations, failures = api
    expected.append((service.SELECT_ACCOUNT, (owner,), None))
    failures.append(ProfileDatabaseError("private SQL exception"))
    response = await client.get("/me")
    assert response.status_code == 503
    assert response.json() == {
        "error": {
            "code": "SERVICE_UNAVAILABLE",
            "message": "The account service is temporarily unavailable.",
        }
    }
    assert operations[-1] == "rollback"
