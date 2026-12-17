import asyncio
from contextlib import asynccontextmanager
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock
from uuid import UUID, uuid4

import psycopg
import pytest
from psycopg.pq import TransactionStatus
from pydantic import SecretStr

from app.core import profile_database as db
from app.core.config import Settings
from app.main import create_app
from scripts import verify_local_profile_database as live


@pytest.fixture
def fake_connection():
    events = []
    connection = Mock()
    connection.closed = False
    connection.info.transaction_status = TransactionStatus.IDLE
    cursor = Mock()
    cursor.fetchone = AsyncMock(return_value=(db.LOGIN, db.LOGIN, None))
    connection.execute = AsyncMock(return_value=cursor)

    @asynccontextmanager
    async def transaction():
        events.append("begin")
        try:
            yield
        except BaseException:
            events.append("rollback")
            raise
        else:
            events.append("commit")

    @asynccontextmanager
    async def checkout(*, timeout):
        assert timeout == 3
        events.append("checkout")
        yield connection

    async def close():
        connection.closed = True
        events.append("discard")

    connection.transaction = transaction
    connection.close = close
    return SimpleNamespace(connection=checkout), connection, cursor, events


@pytest.mark.parametrize(
    "overrides",
    [
        {"host": "localhost"},
        {"host": "db.example.test"},
        {"port": 5432},
        {"database": "_supabase"},
        {"username": "postgres"},
        {"password": SecretStr("")},
    ],
)
def test_unapproved_configuration(overrides):
    with pytest.raises(db.ProfileDatabaseError):
        db.LocalProfileDatabase(**({"password": SecretStr("test-only")} | overrides))


def test_reject_ambient_credentials(monkeypatch):
    monkeypatch.setenv("PGPASSWORD", "test-only")
    configuration = db.LocalProfileDatabase(SecretStr("test-only"))
    assert "test-only" not in repr(configuration)
    with pytest.raises(db.ProfileDatabaseError, match="libpq"):
        configuration.connection_options()


@pytest.mark.parametrize("identity", [None, "", "malformed", UUID(int=0)])
def test_invalid_identity_never_checks_out(fake_connection, identity):
    pool, _, _, events = fake_connection

    async def run():
        with pytest.raises(db.ProfileDatabaseError):
            async with db.profile_transaction(pool, identity):
                pytest.fail("Invalid identity was admitted")

    asyncio.run(run())
    assert events == []


@pytest.mark.parametrize(
    "failure", [None, ValueError, asyncio.CancelledError, psycopg.Error]
)
def test_transaction_outcomes(fake_connection, failure):
    pool, connection, _, events = fake_connection
    identity = uuid4()

    async def run():
        async with db.profile_transaction(pool, identity):
            if failure:
                raise failure("test-only private diagnostic")

    if failure:
        expected = db.ProfileDatabaseError if failure is psycopg.Error else failure
        with pytest.raises(expected) as caught:
            asyncio.run(run())
        if failure is psycopg.Error:
            assert "test-only private" not in str(caught.value)
    else:
        asyncio.run(run())
    assert events[:3] == ["checkout", "begin", "rollback" if failure else "commit"]
    assert ("discard" in events) is (failure is asyncio.CancelledError)
    connection.execute.assert_any_await(
        "SELECT pg_catalog.set_config(%s, %s, true)", (db.IDENTITY, str(identity))
    )


def test_dirty_connection_is_discarded_before_reset(fake_connection):
    pool, _, cursor, events = fake_connection

    async def run():
        with pytest.raises(
            db.ProfileDatabaseError, match="Unexpected profile connection"
        ):
            async with db.profile_transaction(pool, uuid4()):
                cursor.fetchone.return_value = (db.LOGIN, db.LOGIN, str(uuid4()))

    asyncio.run(run())
    assert events == ["checkout", "begin", "commit", "discard"]


@pytest.mark.parametrize("fails", [False, True])
def test_pool_is_bounded_and_closes_on_startup_failure(monkeypatch, fails):
    pool = Mock()
    pool.open = AsyncMock(
        side_effect=db.PoolTimeout("test-only secret") if fails else None
    )
    pool.close = AsyncMock()
    factory = Mock(return_value=pool)
    monkeypatch.setattr(db, "LocalProfilePool", factory)
    monkeypatch.setattr(db.os, "environ", {})
    config = db.LocalProfileDatabase(SecretStr("test-only"))

    async def run():
        async with db.open_local_profile_pool(config) as opened:
            assert opened is pool

    if fails:
        with pytest.raises(db.ProfileDatabaseError, match="pool unavailable") as caught:
            asyncio.run(run())
        assert "test-only" not in str(caught.value)
    else:
        asyncio.run(run())
    assert factory.call_args.kwargs["max_size"] == 1
    assert factory.call_args.kwargs["open"] is False
    assert factory.call_args.kwargs["kwargs"]["require_auth"] == "scram-sha-256"
    assert pool.actor_enforced is False
    pool.close.assert_awaited_once()


def test_reset_sanitizes_driver_errors(fake_connection):
    _, connection, _, _ = fake_connection
    connection.execute.side_effect = psycopg.Error("test-only private diagnostic")

    with pytest.raises(
        db.ProfileDatabaseError, match="^Profile connection reset failed$"
    ):
        asyncio.run(db._reset(connection))


@pytest.mark.parametrize(
    ("database", "role", "read_only"),
    [
        (db.LocalActorLookupDatabase, "cgai_actor_lookup_login", True),
        (db.LocalActorEnrolDatabase, "cgai_actor_enrol_login", False),
    ],
)
def test_actor_database_defaults_to_its_restricted_login(
    monkeypatch, database, role, read_only
):
    monkeypatch.setattr(db.os, "environ", {})
    options = database(SecretStr("test-only")).connection_options()
    assert options["user"] == role
    assert options["require_auth"] == "scram-sha-256"
    assert ("default_transaction_read_only=on" in options["options"]) is read_only


def test_pool_checkout_timeout_is_sanitized_and_cannot_run_operation():
    connection = AsyncMock()
    connection.__aenter__.side_effect = db.PoolTimeout("test-only private diagnostic")
    checkout = Mock(return_value=connection)

    async def run():
        async with db.profile_transaction(
            SimpleNamespace(connection=checkout), uuid4()
        ):
            pytest.fail("Operation ran without an available connection")

    with pytest.raises(
        db.ProfileDatabaseError, match="^Local profile database operation failed$"
    ) as caught:
        asyncio.run(run())

    checkout.assert_called_once_with(timeout=3)
    assert caught.value.__suppress_context__


def test_connection_worker_exposes_only_sanitized_errors(monkeypatch):
    connect = AsyncMock(
        side_effect=psycopg.OperationalError("test-only private diagnostic")
    )
    monkeypatch.setattr(psycopg.AsyncConnection, "connect", connect)

    with pytest.raises(
        psycopg.OperationalError, match="^Local profile database connection failed$"
    ) as caught:
        asyncio.run(db._LocalConnection.connect())

    connect.assert_awaited_once()
    assert caught.value.__suppress_context__


def test_fastapi_lifespan_does_not_create_restricted_pool(monkeypatch):
    factory = Mock(side_effect=AssertionError("Unexpected profile pool startup"))
    monkeypatch.setattr(db, "AsyncConnectionPool", factory)

    async def run():
        app = create_app(Settings(_env_file=None))
        async with app.router.lifespan_context(app):
            pass

    asyncio.run(run())
    factory.assert_not_called()


def test_manual_verifier_requires_confirmation_before_docker_or_password(monkeypatch):
    boundary = Mock()
    hidden = Mock()
    monkeypatch.setattr("builtins.input", lambda _: "no")
    monkeypatch.setattr(live, "verify_local_boundary", boundary)
    monkeypatch.setattr(live, "read_hidden", hidden)

    assert live.main() == 1
    boundary.assert_not_called()
    hidden.assert_not_called()
