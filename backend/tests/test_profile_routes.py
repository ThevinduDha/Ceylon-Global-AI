from datetime import datetime, timezone
from unittest.mock import AsyncMock
from uuid import uuid4

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from pydantic import SecretStr

from app.core.config import Settings
from app.main import create_app

ORIGIN = "http://127.0.0.1:54321"
USER = str(uuid4())
SESSION = str(uuid4())


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("method", "path", "payload"),
    [
        ("POST", "/me/profile", {"full_name": "Maker", "id": USER}),
        ("POST", "/me/onboarding/complete", {"owner_profile_id": USER}),
        ("PUT", "/me/business", {"owner_profile_id": USER}),
    ],
)
@pytest.mark.parametrize(
    ("scenario", "expected"),
    [
        ("missing", 401),
        ("duplicate", 401),
        ("invalid-token", 401),
        ("expired", 401),
        ("otp", 403),
        ("invalid-amr", 403),
        ("revoked", 401),
        ("outage", 503),
        ("unconfirmed", 403),
        ("mismatch", 401),
        ("foreign-field", 422),
    ],
)
async def test_denied_request_never_acquires_database(
    method, path, payload, scenario, expected
):
    private = ec.generate_private_key(ec.SECP256R1())
    jwk = jwt.algorithms.ECAlgorithm.to_jwk(private.public_key(), as_dict=True)
    jwk |= {"alg": "ES256", "kid": "test", "use": "sig", "key_ops": ["verify"]}
    now = int(datetime.now(timezone.utc).timestamp())
    iat = now - 180 if scenario == "expired" else now - 1
    claims = {
        "iss": ORIGIN + "/auth/v1",
        "aud": "authenticated",
        "iat": iat,
        "exp": now - 10 if scenario == "expired" else now + 60,
        "sub": USER,
        "session_id": SESSION,
        "role": "authenticated",
        "aal": "aal1",
        "is_anonymous": False,
        "amr": [
            {"method": "otp" if scenario == "otp" else "password", "timestamp": iat}
        ],
    }
    if scenario == "invalid-amr":
        claims["amr"][0]["timestamp"] = True
    token = jwt.encode(claims, private, algorithm="ES256", headers={"kid": "test"})
    if scenario == "invalid-token":
        token = "invalid"
    observed = []

    def provider(request):
        if request.url.path.endswith("/jwks.json"):
            return httpx.Response(200, json={"keys": [jwk]})
        observed.append(request.headers["Authorization"])
        if scenario == "revoked":
            return httpx.Response(403, json={"error_code": "session_not_found"})
        if scenario == "outage":
            raise httpx.ConnectTimeout("private")
        return httpx.Response(
            200,
            json={
                "id": str(uuid4()) if scenario == "mismatch" else USER,
                "email_confirmed_at": None
                if scenario == "unconfirmed"
                else "confirmed",
            },
        )

    app = create_app(
        Settings(
            _env_file=None,
            local_auth=True,
            local_supabase_url=ORIGIN,
            local_supabase_publishable_key=SecretStr("sb_publishable_fixture"),
        )
    )
    app.state.get_profile_pool = AsyncMock(
        side_effect=AssertionError("Unauthorized pool acquisition")
    )
    async with httpx.AsyncClient(
        transport=httpx.MockTransport(provider)
    ) as provider_client:
        app.state.auth_http = provider_client
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        ) as client:
            headers = (
                [] if scenario == "missing" else [("Authorization", f"Bearer {token}")]
            )
            if scenario == "duplicate":
                headers += headers[:]
            response = await client.request(method, path, headers=headers, json=payload)
    assert response.status_code == expected
    assert response.headers["cache-control"] == "private, no-store"
    assert token not in response.text and "private" not in response.text
    app.state.get_profile_pool.assert_not_awaited()
    assert observed == (
        [f"Bearer {token}"]
        if scenario in {"revoked", "outage", "mismatch", "unconfirmed", "foreign-field"}
        else []
    )


@pytest.mark.anyio
async def test_get_is_read_only_and_provision_retries_preserve_owner(monkeypatch):
    from contextlib import asynccontextmanager
    from uuid import UUID

    from app.api import protected
    from app.api.routes import profile as routes
    from app.modules.business import service

    owners = {name: uuid4() for name in ("artisan-a", "artisan-b")}
    rows = {}
    operations = []

    async def admit_request(bearer, *_):
        return owners[bearer]

    class Cursor:
        def __init__(self, row):
            self.row = row

        async def fetchone(self):
            return self.row

    class Connection:
        def __init__(self, owner):
            self.owner = owner

        async def execute(self, sql, args):
            assert isinstance(args[0], UUID) and args[0] == self.owner
            operations.append(sql)
            if sql == routes.INSERT:
                if self.owner in rows:
                    return Cursor(None)
                now = datetime.now(timezone.utc)
                rows[self.owner] = (self.owner, args[1], now, now)
            row = rows.get(self.owner)
            if sql == service.SELECT_ACCOUNT and row:
                row = (*row, *(None for _ in service.BUSINESS_COLUMNS))
            return Cursor(row)

    @asynccontextmanager
    async def transaction(_pool, owner):
        yield Connection(owner)

    monkeypatch.setattr(protected, "admit", admit_request)
    monkeypatch.setattr(routes, "profile_transaction", transaction)
    app = create_app(
        Settings(
            _env_file=None,
            local_auth=True,
            local_supabase_url=ORIGIN,
            local_supabase_publishable_key=SecretStr("sb_publishable_fixture"),
        )
    )
    app.state.auth_http = object()
    app.state.get_profile_pool = AsyncMock(return_value=object())
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        a = {"Authorization": "Bearer artisan-a"}
        b = {"Authorization": "Bearer artisan-b"}
        initial = await client.get("/me", headers=a)
        assert initial.json() == {
            "id": str(owners["artisan-a"]),
            "profile": None,
            "business": None,
            "onboarding_status": "not_started",
        }
        assert operations == [service.SELECT_ACCOUNT]
        created = await client.post(
            "/me/profile", headers=a, json={"full_name": "\u0085Artisan A\u3000"}
        )
        assert created.status_code == 201 and created.json()["full_name"] == "Artisan A"
        retry = await client.post(
            "/me/profile", headers=a, json={"full_name": "Another name"}
        )
        assert retry.status_code == 200 and retry.json() == created.json()
        snapshot = (await client.get("/me", headers=a)).json()
        assert snapshot["profile"] == created.json()
        assert (
            snapshot["business"] is None
            and snapshot["onboarding_status"] == "not_started"
        )
        assert (await client.get("/me", headers=b)).json()["profile"] is None
