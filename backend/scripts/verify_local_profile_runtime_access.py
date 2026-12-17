"""Opt-in authorization matrix for the runtime-enabled local profile table."""

import asyncio
import logging
import subprocess
import sys
from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path
from uuid import UUID, uuid4

import psycopg
from pydantic import SecretStr

from app.core.profile_database import (
    IDENTITY,
    LocalProfileDatabase,
    ProfileDatabaseError,
    open_local_profile_pool,
    profile_transaction,
)
from scripts.inspect_local_auth_sessions import FIXTURE_EMAILS
from scripts.smoke_local_supabase_auth import (
    API_URL,
    DOCKER,
    PROJECT_ID,
    SmokeTestError,
    check_apis,
    open_local_http,
    read_cli_key,
    read_command_json,
    read_hidden,
    read_local_database_json,
)
from scripts.verify_local_profile_api_denial import (
    PROFILES_PATH,
    check_profile_mutation,
    prepare_mutation_probes,
    require_profile_denial,
    verified_user_session,
)
from scripts.verify_local_profile_database import FIRST, SECOND, connection_state

ROOT = Path(__file__).resolve().parents[2]
DB = f"supabase_db_{PROJECT_ID}"
PSQL = [
    *DOCKER,
    "exec",
    DB,
    "psql",
    "-X",
    "-w",
    "-qAt",
    "-v",
    "ON_ERROR_STOP=1",
    "-h",
    "/var/run/postgresql",
    "-p",
    "5432",
    "-U",
    "postgres",
    "-d",
    "postgres",
]
SELECT = "SELECT id, full_name, created_at, updated_at FROM public.profiles"
INSERT = (
    "INSERT INTO public.profiles (id, full_name) VALUES (%s, %s) "
    "ON CONFLICT (id) DO NOTHING RETURNING id, full_name, created_at, updated_at"
)
VERSIONS = ["20261206075129", "20261206131708", "20261206143030"]
Row = tuple[UUID, str, datetime, datetime]


class RollbackProbe(Exception):
    """Roll back the current test transaction."""


def require(condition: bool, message: str) -> None:
    if not condition:
        raise SmokeTestError(message)


def verify_ports() -> None:
    for container, internal, external in (
        (DB, "5432/tcp", "54322"),
        (f"supabase_kong_{PROJECT_ID}", "8000/tcp", "54321"),
    ):
        expected = [
            {"HostIp": host, "HostPort": external} for host in ("127.0.0.1", "::1")
        ]
        ports = read_command_json(
            [
                *DOCKER,
                "inspect",
                "--format",
                "{{json .NetworkSettings.Ports}}",
                container,
            ],
            ROOT,
            "Local port inspection",
        ).get(internal)
        require(
            isinstance(ports, list)
            and len(ports) == 2
            and all(binding in ports for binding in expected),
            "Local published port bindings differ from the approved loopback target",
        )


def verify_catalog() -> None:
    directory = ROOT / "supabase/verification"
    sql = (directory / "verify_profile_runtime_access.sql").read_text(encoding="utf-8")
    historical = (directory / "verify_profiles_closed.sql").read_text(encoding="utf-8")
    # Reuse the unchanged infrastructure assertions, valid in either table state.
    declarations = historical.split("DO $verify_catalog$\n", 1)[1].split(
        "BEGIN\n    -- A.", 1
    )[0]
    infrastructure = historical.split("    -- C.", 1)[1].split("    -- E.", 1)[0]
    sql += (
        "\nBEGIN READ ONLY;\nSET LOCAL search_path = pg_catalog, pg_temp;\n"
        "DO $verify_catalog$\n"
        + declarations
        + "BEGIN\n    -- C."
        + infrastructure
        + "END;\n$verify_catalog$;\nROLLBACK;\n"
    )
    result = subprocess.run(
        [*PSQL[:-4], "-U", "supabase_admin", "-d", "postgres"],
        cwd=ROOT,
        input=sql.encode("utf-8"),
        capture_output=True,
        timeout=15,
        check=False,
    )
    require(result.returncode == 0, "Runtime catalog verification failed")


def snapshot() -> dict[str, object]:
    # All interpolated values are fixed, designated synthetic fixtures.
    return read_local_database_json(
        f"""
        SELECT json_build_object(
            'version', current_setting('server_version_num'),
            'migrations', (SELECT json_agg(version ORDER BY version)
                           FROM supabase_migrations.schema_migrations),
            'fixtures', (SELECT count(*) FROM auth.users u
                         WHERE ((u.id = '{FIRST}' AND u.email = '{FIXTURE_EMAILS["A"]}')
                             OR (u.id = '{SECOND}' AND u.email = '{FIXTURE_EMAILS["B"]}')
                             OR u.email = '{FIXTURE_EMAILS["C"]}')
                           AND u.email_confirmed_at IS NOT NULL
                           AND NOT u.is_anonymous AND NOT u.is_sso_user AND u.deleted_at IS NULL),
            'rows', (SELECT count(*) FROM public.profiles),
            'profiles', (SELECT coalesce(json_object_agg(id, to_jsonb(p)), '{{}}'::json)
                         FROM public.profiles p WHERE id IN ('{FIRST}', '{SECOND}'))
        );
        """,
        "Local profile fixture snapshot",
    )


def verify_empty_baseline() -> None:
    require(
        snapshot()
        == {
            "version": "170012",
            "migrations": VERSIONS,
            "fixtures": 3,
            "rows": 0,
            "profiles": {},
        },
        "Expected PostgreSQL 17.12, three migrations, three fixtures and zero profile rows",
    )


def cleanup(run_id: UUID, rows: list[Row]) -> int:
    if not rows:
        return 0
    matches = []
    names = {f"Synthetic runtime {run_id.hex} {label}" for label in "ABWLR"}
    for user, name, created, updated in rows:
        require(
            user in (FIRST, SECOND)
            and name in names
            and isinstance(created, datetime)
            and created.tzinfo is not None
            and isinstance(updated, datetime)
            and updated.tzinfo is not None,
            "Cleanup evidence does not match this run's synthetic fixtures",
        )
        # UUID, enumerated name, and UTC timestamp strings contain no SQL quoting characters.
        matches.append(
            f"(id = '{user}' AND full_name COLLATE \"C\" = '{name}' "
            f"AND created_at = '{created.isoformat()}' AND updated_at = '{updated.isoformat()}')"
        )
    where = " OR ".join(matches)
    ids = ", ".join(f"'{user}'::uuid" for user in {row[0] for row in rows})
    sql = f"""
        BEGIN;
        SET LOCAL lock_timeout = '2s';
        SET LOCAL statement_timeout = '5s';
        LOCK TABLE public.profiles IN SHARE ROW EXCLUSIVE MODE;
        DO $guard$
        BEGIN
            IF EXISTS (SELECT 1 FROM public.profiles WHERE id IN ({ids}) AND NOT ({where}))
            THEN RAISE EXCEPTION 'Cleanup guard rejected changed fixture'; END IF;
        END $guard$;
        WITH removed AS (DELETE FROM public.profiles WHERE {where} RETURNING id)
        SELECT json_build_object('removed', count(*)) FROM removed;
        COMMIT;
    """
    result = read_command_json(
        [*PSQL, "-c", sql], ROOT, "Guarded profile fixture cleanup"
    )
    removed = result.get("removed")
    require(
        type(removed) is int and 0 <= removed <= len(rows), "Unexpected cleanup result"
    )
    return removed


async def query(connection, sql, args=None):
    return await (await connection.execute(sql, args)).fetchall()


async def bind(connection, identity: str) -> None:
    await connection.execute(
        "SELECT pg_catalog.set_config(%s, %s, true)", (IDENTITY, identity)
    )


async def expect_denial(connection, sql, args, state: str, category: str) -> None:
    try:
        async with connection.transaction(force_rollback=True):
            await connection.execute(sql, args)
    except psycopg.Error as exc:
        message = exc.diag.message_primary or ""
        require(
            exc.sqlstate == state and category in message,
            f"Expected {category} (SQLSTATE {state}); received a different database error",
        )
    else:
        raise SmokeTestError(
            f"Expected {category} (SQLSTATE {state}); statement succeeded"
        )


async def prove_unbound(connection, name: str) -> None:
    require(not await query(connection, SELECT), "Unbound SELECT exposed a profile")
    await expect_denial(
        connection, INSERT, (FIRST, name), "42501", "row-level security policy"
    )


async def verify_sql(pool, name) -> None:
    absent = uuid4()
    require(
        read_local_database_json(
            f"SELECT json_build_object('absent', NOT EXISTS "
            f"(SELECT 1 FROM auth.users WHERE id = '{absent}'::uuid));",
            "Absent Auth parent verification",
        )
        == {"absent": True},
        "Expected the synthetic foreign-key UUID to have no Auth parent",
    )
    async with pool.connection() as connection:
        pid, identity = await connection_state(connection)
        require(
            identity is None,
            "Expected a fresh physical connection with missing identity",
        )
        async with connection.transaction(force_rollback=True):
            await prove_unbound(connection, name("A"))
            for value in (
                "",
                "malformed",
                str(FIRST).upper(),
                FIRST.hex,
                f"{{{FIRST}}}",
                f"{FIRST}\n",
                str(UUID(int=0)),
            ):
                await bind(connection, value)
                await prove_unbound(connection, name("A"))
            await bind(connection, str(FIRST))
            require(
                not await query(connection, SELECT + " WHERE id = %s", (FIRST,)),
                "Own absent SELECT unexpectedly returned a row",
            )
            await expect_denial(
                connection,
                INSERT,
                (SECOND, name("B")),
                "42501",
                "row-level security policy",
            )
            own = await query(connection, INSERT, (FIRST, name("A")))
            require(
                len(own) == 1
                and own[0][:2] == (FIRST, name("A"))
                and own[0][2] is not None
                and own[0][2] == own[0][3],
                "Own INSERT did not return the expected row and timestamp defaults",
            )
            require(
                await query(connection, SELECT) == own,
                "Own SELECT did not return the inserted row",
            )
            require(
                not await query(connection, INSERT, (FIRST, name("R"))),
                "Replay unexpectedly inserted",
            )
            require(
                await query(connection, SELECT) == own,
                "Replay changed the original row",
            )
            for statement, args in (
                (
                    "UPDATE public.profiles SET full_name = %s WHERE id = %s",
                    (name("R"), FIRST),
                ),
                ("DELETE FROM public.profiles WHERE id = %s", (FIRST,)),
                ("TRUNCATE public.profiles", None),
                (
                    "INSERT INTO public.profiles (id, full_name, created_at) VALUES (%s, %s, now())",
                    (FIRST, name("A")),
                ),
                (
                    "INSERT INTO public.profiles (id, full_name, updated_at) VALUES (%s, %s, now())",
                    (FIRST, name("A")),
                ),
                ("SET ROLE cgai_profile_runtime", None),
                ("SET ROLE postgres", None),
                ("SELECT id FROM auth.users WHERE id = %s", (FIRST,)),
            ):
                await expect_denial(
                    connection, statement, args, "42501", "permission denied"
                )
            await bind(connection, str(absent))
            await expect_denial(
                connection,
                INSERT,
                (absent, name("A")),
                "23503",
                "foreign key constraint",
            )
        observed, identity = await connection_state(connection)
        require(
            observed == pid and not identity,
            "Rollback left identity on the physical socket",
        )
        async with connection.transaction(force_rollback=True):
            await bind(connection, str(FIRST))
            require(
                not await query(connection, SELECT), "A rollback-only profile survived"
            )
    print(
        "Cases 1–5, 7–13 and 15 passed initial restricted SQL checks. Cross-user conflict check follows."
    )


async def concurrent_provisioning(
    configuration, name, rows: list[Row], *, rollback: bool
) -> None:
    async with (
        open_local_profile_pool(configuration) as winner_pool,
        open_local_profile_pool(configuration) as contender_pool,
    ):
        ready = asyncio.Event()
        contender_pid = 0

        async def contender():
            nonlocal contender_pid
            async with profile_transaction(contender_pool, FIRST) as connection:
                contender_pid, _ = await connection_state(connection)
                await connection.execute("SET LOCAL lock_timeout = '3s'")
                await connection.execute("SET LOCAL statement_timeout = '4s'")
                require(
                    await query(connection, "SHOW transaction_isolation")
                    == [("read committed",)],
                    "Contender isolation differs",
                )
                ready.set()
                inserted = await query(connection, INSERT, (FIRST, name("L")))
                rows.extend(inserted)
                visible = await query(connection, SELECT + " WHERE id = %s", (FIRST,))
                return inserted, visible

        task = None
        try:
            try:
                async with profile_transaction(winner_pool, FIRST) as winner:
                    winner_pid, _ = await connection_state(winner)
                    require(
                        await query(winner, "SHOW transaction_isolation")
                        == [("read committed",)],
                        "Winner isolation differs",
                    )
                    original = await query(winner, INSERT, (FIRST, name("W")))
                    require(len(original) == 1, "Expected one winning insert")
                    rows.extend(original)
                    task = asyncio.create_task(contender())
                    await asyncio.wait_for(ready.wait(), 2)
                    require(
                        contender_pid != winner_pid,
                        "Expected independent physical connections",
                    )
                    for _ in range(45):
                        blockers = await query(
                            winner, "SELECT pg_blocking_pids(%s)", (contender_pid,)
                        )
                        if winner_pid in blockers[0][0]:
                            break
                        await asyncio.sleep(0.02)
                    else:
                        raise SmokeTestError(
                            "Contender did not reach the conflicting insert"
                        )
                    if rollback:
                        raise RollbackProbe
            except RollbackProbe:
                pass
            inserted, visible = await asyncio.wait_for(task, 4)
            if rollback:
                require(
                    len(inserted) == 1
                    and visible == inserted
                    and inserted[0][:2] == (FIRST, name("L")),
                    "Contender did not create the row after the first transaction rolled back",
                )
            else:
                require(
                    not inserted and visible == original,
                    "Contender did not retrieve the committed winner",
                )
        finally:
            if task is not None and not task.done():
                task.cancel()
                try:
                    await task
                except asyncio.CancelledError:
                    pass
            elif task is not None and not task.cancelled():
                task.exception()


async def verify_pool(pool, name, rows: list[Row]) -> None:
    async with profile_transaction(pool, FIRST) as connection:
        pid, _ = await connection_state(connection)
        first = await query(connection, INSERT, (FIRST, name("A")))
        rows.extend(first)
        require(len(first) == 1, "Failed to create the first pool fixture")
    async with pool.connection() as connection:
        clean_pid, identity = await connection_state(connection)
        require(
            clean_pid == pid and not identity,
            "Commit leaked identity or lost physical reuse",
        )
        await prove_unbound(connection, name("A"))
    async with profile_transaction(pool, SECOND) as connection:
        second = await query(connection, INSERT, (SECOND, name("B")))
        rows.extend(second)
        require(
            len(second) == 1 and await query(connection, SELECT) == second,
            "Second user did not see exactly their own row",
        )
        require(
            await connection_state(connection) == (pid, str(SECOND)),
            "Second user did not reuse the physical socket",
        )
    async with profile_transaction(pool, FIRST) as connection:
        require(
            await query(connection, SELECT) == first,
            "First user did not see exactly their own row",
        )
        for user in (FIRST, SECOND):
            other = SECOND if user == FIRST else FIRST
            await bind(connection, str(user))
            require(
                not await query(connection, SELECT + " WHERE id = %s", (other,)),
                "Cross-user SELECT exposed a row",
            )
        await bind(connection, str(FIRST))
        await expect_denial(
            connection,
            INSERT,
            (SECOND, name("B")),
            "42501",
            "row-level security policy",
        )
    try:
        async with profile_transaction(pool, FIRST):
            raise RollbackProbe
    except RollbackProbe:
        pass
    async with pool.connection() as connection:
        actual_pid, identity = await connection_state(connection)
        require(
            actual_pid == pid and not identity,
            "Exception leaked identity or lost physical reuse",
        )
        await prove_unbound(connection, name("A"))

    ready = asyncio.Event()

    async def sleep_inside_transaction():
        async with profile_transaction(pool, FIRST) as connection:
            require(
                await connection_state(connection) == (pid, str(FIRST)),
                "Cancellation probe has wrong session",
            )
            ready.set()
            await connection.execute("SELECT pg_catalog.pg_sleep(2)")

    task = asyncio.create_task(sleep_inside_transaction())
    try:
        await asyncio.wait_for(ready.wait(), 3)
    finally:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass
    async with pool.connection() as connection:
        replacement, identity = await connection_state(connection)
        require(
            replacement != pid and not identity,
            "Cancelled socket was reused or leaked identity",
        )
        await prove_unbound(connection, name("A"))
        async with connection.transaction(force_rollback=True):
            for value in (
                "",
                "malformed",
                str(FIRST).upper(),
                FIRST.hex,
                f"{{{FIRST}}}",
                f"{FIRST}\n",
                str(UUID(int=0)),
            ):
                await bind(connection, value)
                await prove_unbound(connection, name("A"))

    # Poison within the same checkout, before the pool's DISCARD ALL can repair it.
    async with pool.connection() as connection:
        await connection.execute(
            "SELECT pg_catalog.set_config(%s, %s, false)", (IDENTITY, str(FIRST))
        )

        class DirtyCheckout:
            @asynccontextmanager
            async def connection(self, *, timeout):
                yield connection

        try:
            async with profile_transaction(DirtyCheckout(), SECOND):
                raise SmokeTestError("Dirty checkout reached application SQL")
        except ProfileDatabaseError as exc:
            require(
                connection.closed
                and str(exc) == "Unexpected profile connection identity or state",
                "Dirty connection was not discarded for the expected reason",
            )
    print(
        "Cases 6–7 and 16–19 passed. Physical reuse, filtered reads and connection discard verified."
    )


async def verify_database(configuration, run_id: UUID, active: list[Row]) -> None:
    def name(label):
        return f"Synthetic runtime {run_id.hex} {label}"

    async with open_local_profile_pool(configuration) as pool:
        await verify_sql(pool, name)
    for rollback in (False, True):
        await concurrent_provisioning(configuration, name, active, rollback=rollback)
        require(
            cleanup(run_id, active) == 1,
            "Expected one exact committed concurrency row to be removed",
        )
        active.clear()
        verify_empty_baseline()
    print(
        "Cases 13–15 passed. Both races, the follow-up SELECT and exact fixture cleanup verified."
    )
    async with open_local_profile_pool(configuration) as pool:
        await verify_pool(pool, name, active)


def verify_api(key: str) -> None:
    baseline = snapshot()
    require(
        baseline.get("rows") == 1
        and set(baseline.get("profiles", {})) == {str(SECOND)},
        "Expected exactly the existing-profile API fixture",
    )

    def unchanged() -> None:
        require(snapshot() == baseline, "API fixture state changed; stop for review")

    def probes(http, token, user, requests):
        headers = {"apikey": key, "Accept-Profile": "public"}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        response = http.get(
            PROFILES_PATH, headers=headers, params={"select": "id", "id": f"eq.{user}"}
        )
        require_profile_denial(response, authenticated=bool(token))
        print(
            f"Direct profile SELECT denied (HTTP {response.status_code}, SQLSTATE 42501)."
        )
        check_profile_mutation(http, key, requests, unchanged, token)

    with open_local_http(API_URL, key, None) as http:
        probes(http, None, SECOND, prepare_mutation_probes(FIRST, SECOND))
        for mode in ("--password", "--recovery"):
            insert, update, delete = prepare_mutation_probes(FIRST, SECOND)
            # Keep the SELECT on the existing own row and test each mutation as its target owner.
            for label, user, requests in (
                ("A", FIRST, (insert,)),
                ("B", SECOND, (update, delete)),
            ):
                print(f"Authenticate Fixture {label} for {mode[2:]} verification.")
                with verified_user_session(
                    http, key, mode, None, FIXTURE_EMAILS[label], user
                ) as token:
                    if label == "A":
                        check_profile_mutation(http, key, requests, unchanged, token)
                    else:
                        probes(http, token, user, requests)
    unchanged()
    print(
        "Case 20 passed. All 12 direct Data API requests returned PostgreSQL permission denial."
    )


def main() -> int:
    previous_logging = logging.root.manager.disable
    logging.disable(logging.CRITICAL)
    run_id = uuid4()
    active: list[Row] = []
    started = False
    exit_code = 0
    try:
        if not (sys.stdin.isatty() and sys.stdout.isatty()):
            print("Use an interactive terminal.")
            return 2
        if (
            input(
                "Type RUNTIME to approve the local authorization and temporary fixture checks: "
            )
            != "RUNTIME"
        ):
            return 2
        verify_ports()
        verify_empty_baseline()
        verify_catalog()
        print(
            "Cases 21–22 passed. Provider capabilities, runtime ACLs, policies and role paths verified."
        )
        key = read_cli_key()
        check_apis(API_URL, key, None)
        configuration = LocalProfileDatabase(
            SecretStr(read_hidden("Restricted local PostgreSQL password: "))
        )
        loop = asyncio.SelectorEventLoop()
        started = True
        try:
            loop.run_until_complete(verify_database(configuration, run_id, active))
        finally:
            pending = asyncio.all_tasks(loop)
            for task in pending:
                task.cancel()
            try:
                if pending:
                    loop.run_until_complete(
                        asyncio.gather(*pending, return_exceptions=True)
                    )
            finally:
                loop.close()
        first = [row for row in active if row[0] == FIRST]
        require(
            cleanup(run_id, first) == 1,
            "Expected the exact first profile to be removed before API probes",
        )
        active[:] = [row for row in active if row[0] != FIRST]
        verify_api(key)
        require(
            cleanup(run_id, active) == 1, "Expected the exact API profile to be removed"
        )
        active.clear()
    except SmokeTestError as exc:
        print(exc)
        exit_code = 1
    except (Exception, KeyboardInterrupt):  # noqa: BLE001 - Never print driver or provider diagnostics.
        print("Local runtime verification stopped. No raw diagnostics were retained.")
        exit_code = 1
    finally:
        logging.disable(previous_logging)
        if started:
            try:
                cleanup(run_id, active)
                verify_empty_baseline()
                verify_catalog()
                print(
                    "Final cleanup verified. Zero profile rows and three confirmed fixtures."
                )
            except (Exception, KeyboardInterrupt):  # noqa: BLE001 - Report an uncertain cleanup safely.
                print(
                    "Fixture cleanup could not be verified. Stop for Developer A review."
                )
                exit_code = 1
    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
