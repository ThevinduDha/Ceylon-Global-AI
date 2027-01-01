from contextlib import asynccontextmanager
from unittest.mock import AsyncMock, MagicMock
from uuid import UUID

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.api.routes import actor
from app.core.admission import AdmissionError
from app.core.config import Settings
from app.core.profile_database import (
    LocalBuyerDatabase,
    LocalProfileDatabase,
    LocalPublicationDatabase,
    ProfileDatabaseError,
    _configure_staging,
)
from app.core.staging import (
    StagingConfigurationError,
    staging_database,
    validate_staging,
)
from app.main import create_app


@pytest.fixture
def staging(tmp_path):
    ca = tmp_path / "test-ca.pem"
    ca.write_text("test placeholder; no connection is made")
    return Settings(
        _env_file=None,
        environment="staging",
        hosted_staging=True,
        staging_project_ref="abcdefghijklmnopqrst",
        staging_web_origin="https://staging.example.test",
        staging_gateway_key="a" * 32,
        actor_enrolment_key="b" * 32,
        publication_signing_key="c" * 32,
        staging_db_host="aws-0-ap-southeast-1.pooler.supabase.com",
        staging_db_ca=ca,
        staging_storage_secret="sb_secret_" + "s" * 32,
        supabase_url="https://abcdefghijklmnopqrst.supabase.co",
        supabase_publishable_key="sb_publishable_test",
        profile_db_password="profile-only-test",
        publication_db_password="publication-only-test",
        actor_lookup_db_password="lookup-only-test",
        actor_enrol_db_password="enrol-only-test",
        buyer_db_password="buyer-only-test",
        operator_db_password="operator-only-test",
        cors_allowed_origins=[],
        export_response_provider="disabled",
    )


def test_exact_session_pooler_identity_and_tls(staging):
    validate_staging(staging)
    target = staging_database(staging)
    options = LocalBuyerDatabase(
        staging.buyer_db_password, staging_target=target
    ).connection_options()
    assert options["host"] == staging.staging_db_host
    assert options["user"] == "cgai_buyer_login.abcdefghijklmnopqrst"
    assert options["port"] == 5432
    assert options["sslmode"] == "verify-full"
    assert options["sslrootcert"] == str(staging.staging_db_ca)
    assert "hostaddr" not in options and "options" not in options
    assert LocalBuyerDatabase.expected_login == "cgai_buyer_login"
    reader = LocalPublicationDatabase(
        staging.publication_db_password, staging_target=target
    )
    assert "options" not in reader.connection_options()


def test_local_remains_loopback_only():
    options = LocalProfileDatabase(SecretStr("test")).connection_options()
    assert options["host"] == options["hostaddr"] == "127.0.0.1"
    assert options["sslmode"] == "disable"


@pytest.mark.anyio
async def test_staging_connection_without_tls_never_executes_sql():
    connection = MagicMock()
    connection.pgconn.ssl_in_use = False
    with pytest.raises(ProfileDatabaseError, match="TLS is required"):
        await _configure_staging(connection, "cgai_profile_login", read_only=False)
    connection.execute.assert_not_called()


@pytest.mark.anyio
@pytest.mark.parametrize("backend_tls", [None, (False,), (True,)])
async def test_staging_requires_tls_on_the_postgres_backend(backend_tls):
    connection = MagicMock()
    connection.pgconn.ssl_in_use = True
    connection.info.transaction_status = 0  # libpq IDLE
    identity = MagicMock()
    identity.fetchone = AsyncMock(return_value=("cgai_profile_login",) * 2 + (None,))
    tls = MagicMock()
    tls.fetchone = AsyncMock(return_value=backend_tls)
    connection.execute = AsyncMock(side_effect=[identity, tls, None, None, identity])
    if backend_tls == (True,):
        await _configure_staging(connection, "cgai_profile_login", read_only=False)
        assert connection.execute.await_count == 5
    else:
        with pytest.raises(
            ProfileDatabaseError, match="PostgreSQL backend TLS is required"
        ):
            await _configure_staging(connection, "cgai_profile_login", read_only=False)
        assert connection.execute.await_count == 2


@pytest.mark.parametrize(
    "changes",
    [
        {"local_auth": True},
        {"local_actor_access": True},
        {"environment": "production"},
        {"local_vision_enabled": True},
        {"payhere_sandbox_enabled": True},
        {"payment_db_password": SecretStr("test")},
        {"export_response_provider": "deterministic"},
        {"supabase_url": "https://other-project.supabase.co"},
        {"staging_db_host": "db.other-project.supabase.co"},
        {"staging_web_origin": "http://localhost:3000"},
        {"cors_allowed_origins": ["https://staging.example.test"]},
        {"staging_gateway_key": SecretStr("short")},
        {"staging_gateway_key": SecretStr("b" * 32)},
        {"staging_storage_secret": SecretStr("sb_publishable_test")},
        {"market_db_password": SecretStr("profile-only-test")},
    ],
)
def test_staging_rejects_unsafe_settings(staging, changes):
    with pytest.raises(StagingConfigurationError):
        validate_staging(staging.model_copy(update=changes))


def test_gateway_denies_direct_access_and_payment_stays_disabled(staging):
    with TestClient(create_app(staging)) as client:
        assert client.get("/health").status_code == 200
        assert client.get("/openapi.json").status_code == 403
        assert client.get("/me").status_code == 403
        assert (
            client.get(
                "/me",
                headers={
                    "X-Ceylon-Staging-Key": "a" * 32,
                },
            ).status_code
            == 401
        )
        assert (
            client.get(
                "/me",
                headers=[
                    ("X-Ceylon-Staging-Key", "a" * 32),
                    ("X-Ceylon-Staging-Key", "a" * 32),
                ],
            ).status_code
            == 403
        )
        assert (
            client.post(
                "/marketplace/payhere/notify",
                headers={
                    "X-Ceylon-Staging-Key": "a" * 32,
                },
            ).status_code
            == 503
        )
        assert not hasattr(client.app.state, "product_analyzer")
        assert client.app.state.export_assessment.worker is None


def test_staging_sandbox_uses_signed_callback_and_dedicated_login(staging):
    from app.core.profile_database import LocalPaymentDatabase
    from app.modules.payhere import enabled

    configured = staging.model_copy(
        update={
            "payhere_sandbox_enabled": True,
            "payhere_merchant_id": "123456",
            "payhere_merchant_secret": SecretStr("sandbox-test-secret"),
            "payment_db_password": SecretStr("payment-only-test"),
            "payhere_notify_url": "https://staging-api.example.test/marketplace/payhere/notify",
            "payhere_return_origin": staging.staging_web_origin,
        }
    )
    validate_staging(configured)
    assert enabled(configured)
    options = LocalPaymentDatabase(
        configured.payment_db_password, staging_target=staging_database(configured)
    ).connection_options()
    assert options["user"] == "cgai_payment_login.abcdefghijklmnopqrst"
    assert options["sslmode"] == "verify-full"
    with TestClient(create_app(configured)) as client:
        assert client.get("/me").status_code == 403
        assert client.get("/marketplace/payhere/notify").status_code == 403
        assert (
            client.post(
                "/marketplace/payhere/notify", data={"merchant_id": "123456"}
            ).status_code
            == 403
        )


@pytest.mark.parametrize("role", ["artisan", "buyer"])
@pytest.mark.parametrize(
    "provider_status, body, expected",
    [
        (
            200,
            {"access_token": "fixture-signup", "user": {"email_confirmed_at": "auto"}},
            202,
        ),
        (200, {"user": {"email_confirmed_at": None}}, 503),
        (422, {"error_code": "user_already_exists"}, 409),
        (429, {"error_code": "over_request_rate_limit"}, 429),
    ],
)
@pytest.mark.parametrize("mode", ["staging", "local_demo"])
def test_password_signup_checks_provider_and_never_returns_signup_session(
    staging, monkeypatch, role, provider_status, body, expected, mode
):
    configured = staging.model_copy(update={"staging_password_signup": True})
    if mode == "local_demo":
        configured = Settings(
            _env_file=None,
            local_auth=True,
            local_actor_access=True,
            local_password_signup=True,
            actor_enrolment_key="b" * 32,
            local_supabase_url="http://127.0.0.1:54321",
            local_supabase_publishable_key="sb_publishable_test",
        )
    reserve = AsyncMock(return_value=("fixture-marker", "open"))
    monkeypatch.setattr(actor, "reserve", reserve)
    with TestClient(create_app(configured)) as client:
        provider = AsyncMock()
        provider.post.return_value = httpx.Response(provider_status, json=body)
        client.app.state.auth_http = provider
        headers = {"X-Ceylon-Staging-Key": "a" * 32, "X-Ceylon-Enrolment": "b" * 32}
        fields = {
            "email": "demo@example.test",
            "password": "fixture password",
            "full_name": "Demo user",
        }
        response = client.post(
            f"/auth/enrol/{role}/password", headers=headers, json=fields
        )
        assert response.status_code == expected
        assert (
            "fixture-signup" not in response.text
            and "fixture password" not in response.text
        )
        assert reserve.await_args.args[-1] is True
        assert (
            client.post(f"/auth/enrol/{role}", headers=headers, json=fields).status_code
            == 503
        )
        assert (
            client.post(
                "/auth/enrol/operator/password", headers=headers, json=fields
            ).status_code
            == 404
        )


def test_password_completion_requires_configured_mode_password_proof_and_bound_role(
    staging, monkeypatch
):
    configured = staging.model_copy(update={"staging_password_signup": True})
    subject = UUID("81b58748-aa22-48d9-9485-127da1b145c7")
    calls = []

    async def identity(request, *, signup_proof=False):
        assert not signup_proof
        if request.headers.get("authorization") != "Bearer password-proof":
            raise AdmissionError(403)
        return subject

    class Connection:
        async def execute(self, query, params):
            calls.append((query, params))
            return self

        async def fetchone(self):
            return (True,)

    @asynccontextmanager
    async def connection(timeout):
        yield Connection()

    monkeypatch.setattr(actor, "session_identity", identity)
    with TestClient(create_app(configured)) as client:
        client.app.state.get_actor_pool = AsyncMock(
            return_value=type("Pool", (), {"connection": staticmethod(connection)})()
        )
        headers = {
            "X-Ceylon-Staging-Key": "a" * 32,
            "X-Ceylon-Enrolment": "b" * 32,
            "Authorization": "Bearer password-proof",
        }
        body = {"continuation": "a" * 64, "expected_role": "buyer"}
        assert (
            client.post(
                "/auth/enrol/complete-password", headers=headers, json=body
            ).status_code
            == 204
        )
        assert calls[0][1][1:] == (subject, "buyer", "password_unverified")
        assert (
            client.post(
                "/auth/enrol/complete-password",
                headers=headers,
                json={**body, "expected_role": "operator"},
            ).status_code
            == 403
        )
        assert (
            client.post(
                "/auth/enrol/complete-password",
                headers={**headers, "Authorization": "Bearer otp-proof"},
                json=body,
            ).status_code
            == 403
        )
        assert (
            client.post("/auth/enrol/complete", headers=headers, json=body).status_code
            == 503
        )
    with TestClient(create_app(staging)) as client:
        assert (
            client.post(
                "/auth/enrol/complete-password", headers=headers, json=body
            ).status_code
            == 503
        )
