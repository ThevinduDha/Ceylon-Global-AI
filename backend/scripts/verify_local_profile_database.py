"""Operator-only TCP and pool verification. Requires the provisioned local password."""

import asyncio
from getpass import GetPassWarning
from secrets import token_urlsafe
from uuid import UUID

import psycopg
from pydantic import SecretStr

from app.core.profile_database import (
    IDENTITY,
    LOGIN,
    LocalProfileDatabase,
    ProfileDatabaseError,
    open_local_profile_pool,
    profile_transaction,
)
from scripts.smoke_local_supabase_auth import (
    SmokeTestError,
    read_hidden,
    read_local_database_json,
)

FIRST = UUID("4735c168-f3d6-4404-a80d-19c29c851ce6")
SECOND = UUID("9ba8e246-5ea9-4eb5-ab64-eff190bd0872")


class _RollbackFixture(Exception):
    pass


def require(condition: bool, message: str) -> None:
    if not condition:
        raise ProfileDatabaseError(message)


def verify_local_boundary() -> None:
    state = read_local_database_json(
        """
        SELECT json_build_object(
            'version', current_setting('server_version_num'),
            'login_enabled', (SELECT rolcanlogin FROM pg_roles
                              WHERE rolname = 'cgai_profile_login'),
            'capability_disabled', (SELECT NOT rolcanlogin FROM pg_roles
                                    WHERE rolname = 'cgai_profile_runtime'),
            'profile_empty', NOT EXISTS (SELECT 1 FROM public.profiles),
            'profile_closed', (SELECT relrowsecurity FROM pg_class
                               WHERE oid = 'public.profiles'::regclass)
                              AND NOT EXISTS (SELECT 1 FROM pg_policy
                                              WHERE polrelid = 'public.profiles'::regclass),
            'role_migration_applied', EXISTS (
              SELECT 1 FROM supabase_migrations.schema_migrations
              WHERE version = '20261206131708')
        );
        """,
        "Restricted role verification prerequisites",
    )
    require(
        state
        == {
            "version": "170012",
            "login_enabled": True,
            "capability_disabled": True,
            "profile_empty": True,
            "profile_closed": True,
            "role_migration_applied": True,
        },
        "Local roles, migration or closed profile state did not match the checklist",
    )


async def expect_connection_rejection(options: dict, message: str) -> None:
    try:
        connection = await psycopg.AsyncConnection.connect(**options)
    except psycopg.OperationalError as exc:
        require(message in str(exc).lower(), "Unexpected TCP authentication response")
    else:
        await connection.close()
        raise ProfileDatabaseError("Unexpected successful TCP authentication")


async def connection_state(connection: psycopg.AsyncConnection) -> tuple:
    cursor = await connection.execute(
        "SELECT pg_backend_pid(), current_user, session_user, current_setting(%s, true)",
        (IDENTITY,),
    )
    pid, current, session, identity = await cursor.fetchone()
    require(current == session == LOGIN, "Unexpected authenticated database identity")
    return pid, identity


async def verify(configuration: LocalProfileDatabase) -> None:
    options = configuration.connection_options()
    async with await psycopg.AsyncConnection.connect(**options) as connection:
        await connection_state(connection)
    await expect_connection_rejection(
        options | {"password": token_urlsafe(32)}, "password authentication failed"
    )
    await expect_connection_rejection(
        options | {"password": ""}, "no password supplied"
    )
    await expect_connection_rejection(
        options | {"user": "cgai_profile_runtime"}, "password authentication failed"
    )
    print(
        "TCP identity verified. Wrong, missing and capability-role credentials rejected."
    )

    async with open_local_profile_pool(configuration) as pool:
        async with pool.connection() as connection:
            pid, identity = await connection_state(connection)
            require(not identity, "Identity exists outside a profile transaction")

        for statement, parameters in (
            ("SELECT id FROM public.profiles WHERE id = %s", (FIRST,)),
            (
                "INSERT INTO public.profiles (id, full_name) VALUES (%s, %s)",
                (FIRST, "Synthetic check"),
            ),
            (
                "UPDATE public.profiles SET full_name = %s WHERE id = %s",
                ("Synthetic check", FIRST),
            ),
            ("DELETE FROM public.profiles WHERE id = %s", (FIRST,)),
            ("SET ROLE cgai_profile_runtime", ()),
            ("SET ROLE postgres", ()),
            ("SELECT id FROM auth.users WHERE id = %s", (FIRST,)),
        ):
            async with profile_transaction(pool, FIRST) as connection:
                # A savepoint always rolls back before evaluating the result.
                try:
                    async with connection.transaction(force_rollback=True):
                        await connection.execute(statement, parameters)
                except psycopg.errors.InsufficientPrivilege:
                    pass
                else:
                    raise ProfileDatabaseError(
                        "Expected SQLSTATE 42501 was not returned"
                    )
        print(
            "Closed profile operations, Auth access and role assumption denied with SQLSTATE 42501."
        )

        for should_rollback in (False, True):
            try:
                async with profile_transaction(pool, FIRST) as connection:
                    require(
                        await connection_state(connection) == (pid, str(FIRST)),
                        "Unexpected backend or in-transaction identity",
                    )
                    if should_rollback:
                        raise _RollbackFixture
            except _RollbackFixture:
                pass
            async with pool.connection() as connection:
                observed_pid, identity = await connection_state(connection)
                require(
                    observed_pid == pid and not identity,
                    "Profile identity leaked on reuse",
                )
            async with profile_transaction(pool, SECOND) as connection:
                require(
                    await connection_state(connection) == (pid, str(SECOND)),
                    "Independent profile transaction inherited an identity",
                )

        entered = asyncio.Event()

        async def cancelled_operation() -> None:
            async with profile_transaction(pool, FIRST) as connection:
                require(
                    await connection_state(connection) == (pid, str(FIRST)),
                    "Missing identity",
                )
                entered.set()
                await connection.execute("SELECT pg_sleep(2)")

        task = asyncio.create_task(cancelled_operation())
        try:
            await asyncio.wait_for(entered.wait(), timeout=5)
        finally:
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass
        async with pool.connection() as connection:
            observed_pid, identity = await connection_state(connection)
            require(
                observed_pid != pid and not identity,
                "Cancelled connection was not discarded",
            )
        print(
            "Commit, rollback and pooled reuse isolated identities. Cancelled socket discarded."
        )


def main() -> int:
    try:
        if input("Type VERIFY to test the provisioned local role: ") != "VERIFY":
            return 1
        verify_local_boundary()
        configuration = LocalProfileDatabase(
            SecretStr(read_hidden("Local database password: "))
        )
        loop = asyncio.SelectorEventLoop()
        try:
            loop.run_until_complete(verify(configuration))
        finally:
            loop.close()
        verify_local_boundary()
    except ProfileDatabaseError as exc:
        print(exc)
        return 1
    except (
        EOFError,
        GetPassWarning,
        KeyboardInterrupt,
        SmokeTestError,
        psycopg.Error,
        ValueError,
    ):
        print(
            "Local profile database verification failed. No raw diagnostics were retained."
        )
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
