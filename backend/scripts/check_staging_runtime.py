"""Read-only restricted-login verification for an approved staging project.

Run with explicit hosted variables in a fresh shell. Does not load the local
ignored .env files, create accounts, apply migrations, or change records.
"""

import asyncio
import sys

import psycopg
from psycopg_pool import PoolClosed, PoolTimeout, TooManyRequests
from pydantic import ValidationError

from app.core.config import Settings
from app.core.profile_database import (
    LocalActorEnrolDatabase,
    LocalActorLookupDatabase,
    LocalBuyerDatabase,
    LocalMarketDatabase,
    LocalOperatorDatabase,
    LocalPaymentDatabase,
    LocalProfileDatabase,
    LocalPublicationDatabase,
    LocalTradeDatabase,
    open_local_profile_pool,
)
from app.core.staging import staging_database, validate_staging


async def check(settings: Settings) -> None:
    validate_staging(settings)
    target = staging_database(settings)
    configurations = [
        LocalProfileDatabase(
            settings.profile_db_password, actor_enforced=True, staging_target=target
        ),
        LocalPublicationDatabase(
            settings.publication_db_password, staging_target=target
        ),
        LocalActorLookupDatabase(
            settings.actor_lookup_db_password, staging_target=target
        ),
        LocalActorEnrolDatabase(
            settings.actor_enrol_db_password, staging_target=target
        ),
        LocalBuyerDatabase(settings.buyer_db_password, staging_target=target),
        LocalOperatorDatabase(settings.operator_db_password, staging_target=target),
    ]
    if settings.market_db_password.get_secret_value():
        configurations.append(
            LocalMarketDatabase(settings.market_db_password, staging_target=target)
        )
    if settings.payhere_sandbox_enabled:
        configurations.append(
            LocalPaymentDatabase(settings.payment_db_password, staging_target=target)
        )
    if settings.retrieval_db_password.get_secret_value():
        configurations.append(
            LocalTradeDatabase(settings.retrieval_db_password, staging_target=target)
        )
    for configuration in configurations:
        role = configuration.expected_login
        async with open_local_profile_pool(configuration) as pool:
            # Two sequential borrows also exercise DISCARD ALL and reconfiguration.
            for _ in range(2):
                async with pool.connection() as connection:
                    result = await (
                        await connection.execute(
                            "SELECT current_user, session_user, "
                            "current_setting('search_path'), "
                            "current_setting('default_transaction_read_only'), "
                            "current_setting('cgai.profile_user_id', true), "
                            "rolsuper, rolbypassrls, rolcreaterole, rolcreatedb, "
                            "(SELECT ssl FROM pg_catalog.pg_stat_ssl "
                            "WHERE pid = pg_catalog.pg_backend_pid()) "
                            "FROM pg_roles WHERE rolname=current_user"
                        )
                    ).fetchone()
                    read_only = isinstance(configuration, LocalPublicationDatabase)
                    if (
                        result is None
                        or result[:3] != (role, role, "pg_catalog, pg_temp")
                        or result[3] != ("on" if read_only else "off")
                        or result[4] not in (None, "")
                        or any(result[5:9])
                        or result[9] is not True
                        or not connection.pgconn.ssl_in_use
                    ):
                        raise RuntimeError("Restricted connection assertion failed")
                    has_market_schema = role in {
                        "cgai_profile_login",
                        "cgai_buyer_login",
                        "cgai_operator_login",
                        "cgai_publication_login",
                    }
                    if has_market_schema:
                        denied = await (
                            await connection.execute(
                                "SELECT NOT has_table_privilege(current_user, "
                                "'marketplace.orders', 'SELECT,INSERT,UPDATE,DELETE'), "
                                "NOT has_function_privilege(current_user, "
                                "'marketplace.notify(uuid,numeric,text,text,text)', 'EXECUTE')"
                            )
                        ).fetchone()
                        if denied != (True, True):
                            raise RuntimeError(
                                "Marketplace direct privilege assertion failed"
                            )
                    if role == "cgai_payment_login":
                        allowed = await (
                            await connection.execute(
                                "SELECT NOT has_table_privilege(current_user, "
                                "'marketplace.orders', 'SELECT,INSERT,UPDATE,DELETE'), "
                                "has_function_privilege(current_user, "
                                "'marketplace.notify(uuid,numeric,text,text,text)', 'EXECUTE')"
                            )
                        ).fetchone()
                        if allowed != (True, True):
                            raise RuntimeError(
                                "Sandbox payment privilege assertion failed"
                            )
        print(
            f"PASS {role}: client and backend TLS, SQL identities, restricted state and reuse"
        )


def main() -> int:
    try:
        settings = Settings(_env_file=None)
        if not settings.staging_enabled:
            raise RuntimeError("Explicit hosted staging configuration is required")
        if sys.platform == "win32":
            with asyncio.Runner(loop_factory=asyncio.SelectorEventLoop) as runner:
                runner.run(check(settings))
        else:
            asyncio.run(check(settings))
    except (
        RuntimeError,
        ValidationError,
        OSError,
        psycopg.Error,
        PoolClosed,
        PoolTimeout,
        TooManyRequests,
    ):
        print(
            "BLOCKED: staging configuration, connectivity or privilege verification failed."
        )
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
