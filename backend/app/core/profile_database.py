"""Opt-in local profile database infrastructure for the closed-table rollout."""

import asyncio
import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from functools import partial
from typing import Any, ClassVar
from uuid import UUID

import psycopg
from psycopg.pq import TransactionStatus
from psycopg_pool import AsyncConnectionPool, PoolClosed, PoolTimeout, TooManyRequests
from pydantic import SecretStr

from app.core.admission import AdmissionError
from app.core.staging import StagingDatabaseTarget

LOGIN = "cgai_profile_login"
IDENTITY = "cgai.profile_user_id"
BOUNDARY_ERRORS = (
    psycopg.Error,
    PoolClosed,
    PoolTimeout,
    TooManyRequests,
    asyncio.TimeoutError,
)
Connection = psycopg.AsyncConnection[tuple[Any, ...]]


class ProfileDatabaseError(RuntimeError):
    """A sanitized database failure safe to report outside the DB boundary."""


@dataclass(frozen=True, slots=True)
class LocalProfileDatabase:
    expected_login: ClassVar[str] = LOGIN
    password: SecretStr = field(repr=False)
    host: str = "127.0.0.1"
    port: int = 54322
    database: str = "postgres"
    username: str = LOGIN
    actor_enforced: bool = False
    staging_target: StagingDatabaseTarget | None = field(default=None, repr=False)

    def __post_init__(self) -> None:
        if (self.host, self.port, self.database, self.username) != (
            "127.0.0.1",
            54322,
            "postgres",
            self.expected_login,
        ):
            raise ProfileDatabaseError("Unapproved local profile database target")
        if not isinstance(self.password, SecretStr):
            raise ProfileDatabaseError("A local profile database password is required")
        value = self.password.get_secret_value()
        if not value or "\x00" in value:
            raise ProfileDatabaseError("A local profile database password is required")

    def connection_options(self) -> dict[str, Any]:
        if any(name.upper().startswith("PG") for name in os.environ):
            raise ProfileDatabaseError(
                "Clear libpq environment overrides before connecting"
            )
        options = {
            "host": self.host,
            "hostaddr": self.host,
            "port": self.port,
            "dbname": self.database,
            "user": self.username,
            "password": self.password.get_secret_value(),
            "passfile": os.devnull,
            "sslmode": "disable",
            "gssencmode": "disable",
            "require_auth": "scram-sha-256",
            "connect_timeout": 3,
            "autocommit": True,
            "prepare_threshold": None,
            "client_encoding": "UTF8",
            "options": (
                "-c search_path=pg_catalog,pg_temp -c statement_timeout=3000 "
                "-c lock_timeout=1000 -c idle_in_transaction_session_timeout=5000 "
                "-c default_transaction_isolation=read\\ committed"
            ),
        }
        if self.staging_target is not None:
            target = self.staging_target
            options.pop("hostaddr")
            options.pop("options")
            options.update(
                host=target.host,
                port=5432,
                user=target.connection_user(self.username),
                sslmode="verify-full",
                sslrootcert=str(target.ca),
            )
        return options


@dataclass(frozen=True, slots=True)
class LocalPublicationDatabase(LocalProfileDatabase):
    expected_login: ClassVar[str] = "cgai_publication_login"
    username: str = expected_login

    def connection_options(self) -> dict[str, Any]:
        options = super(LocalPublicationDatabase, self).connection_options()
        if self.staging_target is None:
            options["options"] += " -c default_transaction_read_only=on"
        return options


@dataclass(frozen=True, slots=True)
class LocalMarketDatabase(LocalPublicationDatabase):
    expected_login: ClassVar[str] = "cgai_market_reader"
    username: str = expected_login


@dataclass(frozen=True, slots=True)
class LocalTradeDatabase(LocalPublicationDatabase):
    expected_login: ClassVar[str] = "cgai_retrieval_login"
    username: str = expected_login


@dataclass(frozen=True, slots=True)
class LocalActorLookupDatabase(LocalPublicationDatabase):
    expected_login: ClassVar[str] = "cgai_actor_lookup_login"
    username: str = expected_login


@dataclass(frozen=True, slots=True)
class LocalActorEnrolDatabase(LocalProfileDatabase):
    expected_login: ClassVar[str] = "cgai_actor_enrol_login"
    username: str = expected_login


@dataclass(frozen=True, slots=True)
class LocalBuyerDatabase(LocalProfileDatabase):
    expected_login: ClassVar[str] = "cgai_buyer_login"
    username: str = expected_login


@dataclass(frozen=True, slots=True)
class LocalOperatorDatabase(LocalPublicationDatabase):
    expected_login: ClassVar[str] = "cgai_operator_login"
    username: str = expected_login


@dataclass(frozen=True, slots=True)
class LocalPaymentDatabase(LocalProfileDatabase):
    expected_login: ClassVar[str] = "cgai_payment_login"
    username: str = expected_login


class LocalProfilePool(AsyncConnectionPool[Connection]):
    actor_enforced = False


class _LocalConnection(Connection):
    @classmethod
    async def connect(cls, *args: Any, **kwargs: Any) -> "_LocalConnection":
        try:
            return await super().connect(*args, **kwargs)
        except (psycopg.Error, ValueError):
            # psycopg_pool logs failed worker connection attempts.
            raise psycopg.OperationalError(
                "Local profile database connection failed"
            ) from None


async def _require_clean(connection: Connection, login: str = LOGIN) -> None:
    if connection.info.transaction_status != TransactionStatus.IDLE:
        raise ProfileDatabaseError("Profile connection is not idle")
    try:
        cursor = await connection.execute(
            "SELECT current_user, session_user, pg_catalog.current_setting(%s, true)",
            (IDENTITY,),
        )
        row = await cursor.fetchone()
    except psycopg.Error:
        raise ProfileDatabaseError(
            "Could not verify profile connection state"
        ) from None
    if row not in ((login, login, None), (login, login, "")):
        raise ProfileDatabaseError("Unexpected profile connection identity or state")


async def _configure_staging(
    connection: Connection, login: str, *, read_only: bool
) -> None:
    # Session poolers can reject startup options. Set the same restrictions after
    # identity verification and again after DISCARD ALL, before lending a session.
    if not connection.pgconn.ssl_in_use:
        raise ProfileDatabaseError("Staging database TLS is required")
    await _require_clean(connection, login)
    backend_tls = await (
        await connection.execute(
            "SELECT ssl FROM pg_catalog.pg_stat_ssl WHERE pid = pg_catalog.pg_backend_pid()"
        )
    ).fetchone()
    if backend_tls != (True,):
        raise ProfileDatabaseError("Staging PostgreSQL backend TLS is required")
    await connection.execute(
        "SET search_path TO pg_catalog, pg_temp; "
        "SET statement_timeout TO 3000; SET lock_timeout TO 1000; "
        "SET idle_in_transaction_session_timeout TO 5000; "
        "SET default_transaction_isolation TO 'read committed'"
    )
    await connection.execute(
        "SET default_transaction_read_only TO on"
        if read_only
        else "SET default_transaction_read_only TO off"
    )
    await _require_clean(connection, login)


async def _reset(
    connection: Connection,
    login: str = LOGIN,
    *,
    staging: bool = False,
    read_only: bool = False,
) -> None:
    try:
        await connection.execute("DISCARD ALL")
        if staging:
            await _configure_staging(connection, login, read_only=read_only)
        else:
            await _require_clean(connection, login)
    except (psycopg.Error, ProfileDatabaseError):
        # psycopg_pool closes a connection whose reset fails.
        raise ProfileDatabaseError("Profile connection reset failed") from None


@asynccontextmanager
async def open_local_profile_pool(
    configuration: LocalProfileDatabase,
) -> AsyncIterator[AsyncConnectionPool[Connection]]:
    """Open one bounded local pool on the caller's existing selector loop."""
    staging = configuration.staging_target is not None
    read_only = isinstance(configuration, LocalPublicationDatabase)
    configure = (
        partial(_configure_staging, login=configuration.username, read_only=read_only)
        if staging
        else partial(_require_clean, login=configuration.username)
    )
    pool = LocalProfilePool(
        connection_class=_LocalConnection,
        kwargs=configuration.connection_options(),
        name=configuration.username,
        open=False,
        min_size=1,
        max_size=1,
        max_waiting=4,
        timeout=3,
        configure=configure,
        reset=partial(
            _reset, login=configuration.username, staging=staging, read_only=read_only
        ),
    )
    pool.actor_enforced = configuration.actor_enforced
    try:
        try:
            await pool.open(wait=True, timeout=5)
        except BOUNDARY_ERRORS:
            raise ProfileDatabaseError("Local profile pool unavailable") from None
        yield pool
    finally:
        await pool.close()


@asynccontextmanager
async def profile_transaction(
    pool: AsyncConnectionPool[Connection],
    verified_user_id: UUID,
    *,
    read_only: bool = False,
    login: str = LOGIN,
) -> AsyncIterator[Connection]:
    """Bind a previously admitted user for one explicit transaction."""
    if not isinstance(verified_user_id, UUID) or not verified_user_id.int:
        raise ProfileDatabaseError("A verified nonzero profile UUID is required")
    try:
        async with pool.connection(timeout=3) as connection:
            try:
                await _require_clean(connection, login)
                async with connection.transaction():
                    if read_only:
                        await connection.execute("SET TRANSACTION READ ONLY")
                    await connection.execute(
                        "SELECT pg_catalog.set_config(%s, %s, true)",
                        (IDENTITY, str(verified_user_id)),
                    )
                    if isinstance(pool, LocalProfilePool) and pool.actor_enforced:
                        row = await (
                            await connection.execute(
                                "SELECT app_access.require_active_artisan(%s)",
                                (not read_only,),
                            )
                        ).fetchone()
                        if row != (True,):
                            raise AdmissionError(403)
                    yield connection
            except asyncio.CancelledError:
                await connection.close()
                raise
            except ProfileDatabaseError:
                await connection.close()
                raise
            finally:
                if not connection.closed:
                    try:
                        await _require_clean(connection, login)
                    except (Exception, asyncio.CancelledError):
                        await connection.close()
                        raise
    except BOUNDARY_ERRORS:
        raise ProfileDatabaseError("Local profile database operation failed") from None
