"""Opt-in live verification using two disposable local Auth identities."""

import asyncio
import os
import re
import secrets
import sys
import time
from contextlib import AsyncExitStack, ExitStack
from uuid import UUID, uuid4

import httpx
import psycopg
from pydantic import SecretStr

from app.core.config import Settings
from app.core.profile_database import (
    IDENTITY,
    LocalProfileDatabase,
    open_local_profile_pool,
    profile_transaction,
)
from app.main import create_app
from app.modules.business import service
from app.schemas.business import BusinessInput
from scripts.smoke_local_supabase_auth import (
    API_URL,
    MAILPIT_URL,
    SmokeTestError,
    open_auth,
    open_local_http,
    read_cli_key,
    read_command_json,
    read_local_database_json,
    verified_temporary_session,
)
from scripts.verify_local_otp_lifecycle import check_mailpit_configuration
from scripts.verify_local_profile_runtime_access import (
    PSQL,
    ROOT,
    require,
    verify_ports,
)

COMPLETE = "/me/onboarding/complete"
EDIT = "/me/business"
BUSINESS = {
    "name": "Synthetic බතික්  துணி",
    "business_type": "small_business",
    "district_code": "galle",
    "business_stage": "selling",
    "primary_craft": "batik",
    "objectives": ["improve_pricing", "build_portfolio"],
}


class RollbackProbe(Exception):
    pass


def snapshot():
    return read_local_database_json(
        """
        SELECT json_build_object(
            'auth', (SELECT md5(jsonb_agg(to_jsonb(u) ORDER BY id)::text) FROM auth.users u),
            'profiles', (SELECT md5(jsonb_agg(to_jsonb(p) ORDER BY id)::text) FROM public.profiles p),
            'businesses', (SELECT md5(jsonb_agg(to_jsonb(b) ORDER BY id)::text) FROM public.business_profiles b)
        );
        """,
        "Local fixture fingerprint",
    )


def cleanup_accounts(fixture_ids):
    if not fixture_ids:
        return
    for email, identity in fixture_ids.items():
        require(
            re.fullmatch(r"business-verify-[a-f0-9]{32}@example\.test", email)
            is not None
            and isinstance(identity, UUID),
            "Invalid cleanup identity",
        )
    pairs = ", ".join(
        f"('{identity}'::uuid, '{email}')" for email, identity in fixture_ids.items()
    )
    sql = f"""
        BEGIN;
        SET LOCAL lock_timeout = '2s';
        DO $cleanup$
        DECLARE affected integer;
        BEGIN
            DELETE FROM auth.users AS u USING (VALUES {pairs}) AS f(id, email)
            WHERE u.id = f.id AND u.email = f.email;
            GET DIAGNOSTICS affected = ROW_COUNT;
            IF affected <> {len(fixture_ids)} THEN
                RAISE EXCEPTION 'Unexpected synthetic cleanup count';
            END IF;
        END
        $cleanup$;
        COMMIT;
        SELECT json_build_object('deleted', {len(fixture_ids)});
    """
    require(
        read_command_json([*PSQL, "-c", sql], ROOT, "Exact business fixture cleanup")
        == {"deleted": len(fixture_ids)},
        "Disposable Auth cleanup could not be confirmed",
    )


def mail_ids(mail, email):
    response = mail.get("/api/v1/search", params={"query": "to:" + email})
    require(response.status_code == 200, "Local Mailpit search was unavailable")
    return {
        item["ID"]
        for item in (response.json()["messages"] or [])
        if any(recipient["Address"] == email for recipient in item["To"])
        and re.fullmatch(r"[A-Za-z0-9_-]+", item["ID"])
    }


def otp(mail, email, previous):
    deadline = time.monotonic() + 15
    while time.monotonic() < deadline:
        received = mail_ids(mail, email) - previous
        require(len(received) <= 1, "Unexpected number of synthetic messages")
        if received:
            response = mail.get("/api/v1/message/" + next(iter(received)))
            require(
                response.status_code == 200, "Local synthetic message was unavailable"
            )
            match = re.search(r"<strong>([0-9]{6})</strong>", response.json()["HTML"])
            require(match is not None, "Expected one six-digit local email code")
            return match.group(1)
        time.sleep(0.25)
    raise SmokeTestError("The synthetic email did not arrive before the deadline")


def bearer(token):
    return {"Authorization": "Bearer " + token}


def checked(response, status, label, code=None):
    require(
        response.status_code == status,
        f"{label} returned HTTP {response.status_code}, expected {status}",
    )
    require(
        response.headers.get("cache-control") == "private, no-store",
        f"{label} lacked private cache controls",
    )
    body = response.json()
    if code is not None:
        require(
            body.get("error", {}).get("code") == code,
            f"{label} returned a different error code",
        )
    return body


async def select(connection, sql, args=None):
    return await (await connection.execute(sql, args)).fetchone()


async def denied_sql(connection, sql, args, sqlstate):
    try:
        async with connection.transaction():
            await connection.execute(sql, args)
    except psycopg.Error as exc:
        require(exc.sqlstate == sqlstate, "Unexpected SQL denial category")
    else:
        raise SmokeTestError("Restricted SQL operation unexpectedly succeeded")


async def runtime_checks(pool, a, b, first):
    async with profile_transaction(pool, a) as conn:
        (pid,) = await select(conn, "SELECT pg_backend_pid()")
        row = await select(conn, service.SELECT_BUSINESS, (a,))
        require(
            row is not None and str(row[0]) == first["id"],
            "Own business was not visible",
        )
        for column in (
            "owner_profile_id",
            "onboarding_completed_at",
            "revision",
            "updated_at",
        ):
            await denied_sql(
                conn,
                f"UPDATE public.business_profiles SET {column} = DEFAULT",
                (),
                "42501",
            )
        await denied_sql(
            conn,
            "UPDATE public.business_profiles SET district_code = %s",
            ("unknown",),
            "23514",
        )
        await denied_sql(
            conn,
            "UPDATE public.business_profiles SET objectives = %s",
            ([None],),
            "23514",
        )
        await denied_sql(conn, "DELETE FROM public.business_profiles", (), "42501")
    async with profile_transaction(pool, b) as conn:
        require(
            (await select(conn, "SELECT pg_backend_pid()")) == (pid,),
            "Physical connection was not reused",
        )
        require(
            await select(conn, service.SELECT_BUSINESS, (a,)) is None,
            "Cross-owner SELECT leaked a row",
        )
        result = await conn.execute(
            "UPDATE public.business_profiles SET name = %s WHERE owner_profile_id = %s",
            ("Cross-owner probe", a),
        )
        require(result.rowcount == 0, "Cross-owner UPDATE changed a row")
        await denied_sql(conn, service.INSERT_BUSINESS, (a, *row[1:9]), "42501")
    async with pool.connection() as conn:
        require(
            await select(conn, "SELECT pg_backend_pid()") == (pid,),
            "Expected pooled physical reuse",
        )
        for identity in (None, "invalid", str(UUID(int=0))):
            async with conn.transaction():
                if identity is not None:
                    await conn.execute(
                        "SELECT pg_catalog.set_config(%s, %s, true)",
                        (IDENTITY, identity),
                    )
                require(
                    await select(conn, "SELECT id FROM public.business_profiles")
                    is None,
                    "Unbound or malformed identity had visibility",
                )
                await denied_sql(conn, service.INSERT_BUSINESS, (a, *row[1:9]), "42501")
    print(
        "Live PostgreSQL owner isolation, immutable grants, constraints and clean pooled reuse passed."
    )


async def verify_api(settings, identities, tokens, signup, recovery):
    app, peer = create_app(settings), create_app(settings)
    a, b = identities
    a_headers, b_headers = map(bearer, tokens)
    async with AsyncExitStack() as stack:
        for application in (app, peer):
            await stack.enter_async_context(
                application.router.lifespan_context(application)
            )
        api, second = [
            await stack.enter_async_context(
                httpx.AsyncClient(
                    transport=httpx.ASGITransport(app=application),
                    base_url="http://test",
                )
            )
            for application in (app, peer)
        ]
        for isolated in (signup, recovery):
            checked(
                await api.post(COMPLETE, headers=bearer(isolated), json=BUSINESS),
                403,
                "OTP completion",
                "FORBIDDEN",
            )
            checked(
                await api.put(
                    EDIT,
                    headers=bearer(isolated),
                    json={"business": BUSINESS, "expected_revision": 1},
                ),
                403,
                "OTP update",
                "FORBIDDEN",
            )
        checked(
            await api.post(COMPLETE, headers=a_headers, json=BUSINESS),
            409,
            "Missing profile",
            "PROFILE_REQUIRED",
        )
        for headers in (a_headers, b_headers):
            created = checked(
                await api.post(
                    "/me/profile",
                    headers=headers,
                    json={"full_name": "Synthetic maker"},
                ),
                201,
                "Profile provision",
            )
            replay = checked(
                await api.post(
                    "/me/profile", headers=headers, json={"full_name": "Ignored edit"}
                ),
                200,
                "Profile replay",
            )
            require(replay == created, "Existing profile replay changed the row")
            incomplete = checked(
                await api.get("/me", headers=headers), 200, "Incomplete snapshot"
            )
            require(
                incomplete["profile"] == created
                and incomplete["business"] is None
                and incomplete["onboarding_status"] == "not_started",
                "Incomplete snapshot differed",
            )
        pool = await app.state.get_profile_pool()
        # Roll back a genuine insert, then prove it was never visible as complete.
        try:
            async with profile_transaction(pool, a) as conn:
                await service.complete(conn, a, BusinessInput.model_validate(BUSINESS))
                raise RollbackProbe
        except RollbackProbe:
            pass
        restored = checked(
            await api.get("/me", headers=a_headers), 200, "After rollback"
        )
        require(restored["business"] is None, "Rolled-back insert survived")
        concurrently = await asyncio.gather(
            api.post(COMPLETE, headers=a_headers, json=BUSINESS),
            second.post(COMPLETE, headers=a_headers, json=BUSINESS),
        )
        responses = {result.status_code: result for result in concurrently}
        require(
            set(responses) == {200, 201},
            "Concurrent completion did not yield one create and one replay",
        )
        first = checked(responses[201], 201, "Business create")
        require(
            responses[200].json() == first,
            "Equivalent concurrent replay changed the result",
        )
        replay = checked(
            await api.post(
                COMPLETE,
                headers=a_headers,
                json=BUSINESS
                | {
                    "name": "  " + BUSINESS["name"] + "  ",
                    "objectives": list(reversed(BUSINESS["objectives"])),
                },
            ),
            200,
            "Canonical replay",
        )
        require(replay == first, "Equivalent replay changed metadata")
        checked(
            await api.post(
                COMPLETE, headers=a_headers, json=BUSINESS | {"name": "Different"}
            ),
            409,
            "Conflicting replay",
            "ONBOARDING_ALREADY_COMPLETE",
        )
        complete = checked(
            await api.get("/me", headers=a_headers), 200, "Completed snapshot"
        )
        require(
            complete["business"] == first
            and complete["onboarding_status"] == "complete",
            "Completed snapshot differed",
        )
        separate = checked(
            await api.get("/me", headers=b_headers), 200, "Separate owner snapshot"
        )
        require(
            separate["id"] == str(b) and separate["business"] is None,
            "A's business leaked to B",
        )
        checked(
            await api.put(
                EDIT,
                headers=b_headers,
                json={"business": BUSINESS, "expected_revision": 1},
            ),
            409,
            "B before completion",
            "ONBOARDING_REQUIRED",
        )
        checked(
            await api.put(
                EDIT,
                headers=b_headers,
                json={
                    "business": BUSINESS | {"id": first["id"]},
                    "expected_revision": 1,
                },
            ),
            422,
            "Foreign business field",
            "VALIDATION_ERROR",
        )
        independent = checked(
            await api.post(
                COMPLETE, headers=b_headers, json=BUSINESS | {"name": "Synthetic B"}
            ),
            201,
            "B creates independently",
        )
        require(independent["id"] != first["id"], "Both owners share one business")
        await runtime_checks(pool, a, b, first)

        edit = {
            "expected_revision": 1,
            "business": BUSINESS | {"name": "Concurrent edit A"},
        }
        other = edit | {"business": BUSINESS | {"name": "Concurrent edit B"}}
        concurrently = await asyncio.gather(
            api.put(EDIT, headers=a_headers, json=edit),
            second.put(EDIT, headers=a_headers, json=other),
        )
        responses = {result.status_code: result for result in concurrently}
        require(
            set(responses) == {200, 409}, "Concurrent update allowed a silent overwrite"
        )
        saved = checked(responses[200], 200, "Saved concurrent edit")
        require(
            saved["revision"] == 2 and saved["updated_at"] >= first["updated_at"],
            "Revision or clock failed to advance",
        )
        for field in ("id", "created_at", "onboarding_completed_at"):
            require(saved[field] == first[field], "A server-owned field changed")
        checked(
            responses[409],
            409,
            "Concurrent update conflict",
            "BUSINESS_VERSION_CONFLICT",
        )
        checked(
            await api.put(EDIT, headers=a_headers, json=edit),
            409,
            "Stale update",
            "BUSINESS_VERSION_CONFLICT",
        )
        no_op = checked(
            await api.put(
                EDIT,
                headers=a_headers,
                json={
                    "expected_revision": 2,
                    "business": BUSINESS | {"name": saved["name"]},
                },
            ),
            200,
            "Equivalent update",
        )
        require(no_op == saved, "A no-op changed revision metadata")
    print(
        "Real FastAPI requests passed for two password users and both OTP session types."
    )
    return first


def verify_rest(key, token, recovery, first, owner):
    with open_local_http(API_URL, key, None) as rest:
        path = "/rest/v1/business_profiles"
        for session in (None, token, recovery):
            headers = {"apikey": key} | (bearer(session) if session else {})
            for result in (
                rest.get(
                    path,
                    headers=headers,
                    params={"select": "id", "id": "eq." + first["id"]},
                ),
                rest.post(
                    path,
                    headers=headers,
                    json=BUSINESS | {"owner_profile_id": str(owner)},
                ),
                rest.patch(
                    path,
                    headers=headers,
                    params={"id": "eq." + first["id"]},
                    json={"name": "Denied probe"},
                ),
            ):
                require(
                    result.status_code == (403 if session else 401)
                    and result.json().get("code") == "42501",
                    f"Data API ACL denial was not confirmed (HTTP {result.status_code})",
                )
    print("Nine live Data API read, insert and update probes returned SQLSTATE 42501.")


async def check_runtime_connection(settings):
    async with open_local_profile_pool(
        LocalProfileDatabase(settings.profile_db_password)
    ):
        pass


def main():
    if sys.argv[1:] != ["--local-disposable"]:
        print(
            "Use --local-disposable to create and clean up two synthetic local accounts."
        )
        return 2
    os.environ["DOCKER_HOST"] = "npipe:////./pipe/docker_engine"
    os.environ.pop("DOCKER_CONTEXT", None)
    fixture_ids = {}
    emails = [f"business-verify-{uuid4().hex}@example.test" for _ in range(2)]
    loop = asyncio.SelectorEventLoop()
    try:
        verify_ports()
        check_mailpit_configuration()
        key = read_cli_key()
        settings = Settings()
        require(
            settings.environment == "development",
            "Expected backend development configuration",
        )
        loop.run_until_complete(check_runtime_connection(settings))
        settings = settings.model_copy(
            update={
                "local_auth": True,
                "local_supabase_url": API_URL,
                "local_supabase_publishable_key": SecretStr(key),
            }
        )
        baseline = snapshot()
        with httpx.Client(
            base_url=MAILPIT_URL, trust_env=False, follow_redirects=False, timeout=4
        ) as mail:
            require(
                not any(mail_ids(mail, email) for email in emails),
                "Synthetic mail already exists",
            )
            try:
                with ExitStack() as stack:
                    tokens = []
                    for email in emails:
                        auth = stack.enter_context(open_auth(API_URL, key, None))
                        credentials = {
                            "email": email,
                            "password": secrets.token_urlsafe(28),
                        }
                        signup = auth.sign_up(credentials)
                        require(
                            signup.user is not None and signup.user.email == email,
                            "Local signup did not return the synthetic identity",
                        )
                        identity = fixture_ids[email] = UUID(signup.user.id)
                        require(
                            signup.session is None,
                            "Signup unexpectedly returned an ordinary session",
                        )
                        proof = auth.verify_otp(
                            {
                                "email": email,
                                "token": otp(mail, email, set()),
                                "type": "signup",
                            }
                        )
                        stack.enter_context(
                            verified_temporary_session(
                                auth, proof, email, str(identity)
                            )
                        )
                        login = auth.sign_in_with_password(credentials)
                        stack.enter_context(
                            verified_temporary_session(
                                auth, login, email, str(identity)
                            )
                        )
                        tokens.append(login.session.access_token)
                    recovery_auth = stack.enter_context(open_auth(API_URL, key, None))
                    prior_mail = mail_ids(mail, email)
                    recovery_auth.reset_password_for_email(email)
                    recovery = recovery_auth.verify_otp(
                        {
                            "email": email,
                            "token": otp(mail, email, prior_mail),
                            "type": "recovery",
                        }
                    )
                    stack.enter_context(
                        verified_temporary_session(
                            recovery_auth, recovery, email, str(identity)
                        )
                    )
                    first = loop.run_until_complete(
                        verify_api(
                            settings,
                            tuple(fixture_ids.values()),
                            tokens,
                            proof.session.access_token,
                            recovery.session.access_token,
                        )
                    )
                    verify_rest(
                        key,
                        tokens[0],
                        recovery.session.access_token,
                        first,
                        next(iter(fixture_ids.values())),
                    )
            finally:
                cleanup_accounts(fixture_ids)
                ids = sorted(set().union(*(mail_ids(mail, email) for email in emails)))
                if ids:
                    discarded = mail.request(
                        "DELETE", "/api/v1/messages", json={"IDs": ids}
                    )
                    require(
                        discarded.is_success
                        and not any(mail_ids(mail, email) for email in emails),
                        "Exact Mailpit message cleanup could not be verified",
                    )
                require(
                    snapshot() == baseline,
                    "Baseline fixture or application rows differ after cleanup",
                )
                print(
                    f"Cleaned {len(fixture_ids)} disposable accounts and {len(ids)} exact Mailpit messages. Existing rows preserved."
                )
        return 0
    except SmokeTestError as exc:
        print(exc)
        return 1
    except Exception as exc:  # noqa: BLE001 - provider and driver messages may carry secrets
        print(f"Live verification stopped ({type(exc).__name__}).")
        return 1
    finally:
        loop.close()


if __name__ == "__main__":
    raise SystemExit(main())
