"""Verify direct PostgREST profile denial on the approved local stack."""

import logging
import re
import sys
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from getpass import GetPassWarning
from uuid import UUID, uuid4

import httpx
from supabase_auth.errors import AuthApiError

from scripts.smoke_local_supabase_auth import (
    API_URL,
    MAILPIT_URL,
    SmokeTestError,
    check_apis,
    expect_status,
    open_auth,
    open_local_http,
    read_cli_key,
    read_code,
    read_hidden,
    read_local_database_json,
    response_object,
    verify_session,
)

PROFILES_PATH = "/rest/v1/profiles"
MODES = ("--anonymous", "--password", "--recovery")
SYNTHETIC_EMAIL = re.compile(r"artisan-[0-9a-f]{32}@example\.test")
BASELINE_NAME = "Synthetic verification baseline"


@dataclass(frozen=True)
class FixtureAccount:
    email: str
    profile: dict[str, str] | None


def read_fixture_snapshot(
    insert_id: UUID, existing_id: UUID
) -> tuple[FixtureAccount, FixtureAccount]:
    sql = f"""
        SELECT json_build_object(
            'migration_applied', EXISTS (
                SELECT 1 FROM supabase_migrations.schema_migrations
                WHERE version = '20261206075129'
            ),
            'accounts', json_object_agg(u.id, json_build_object(
                'email', u.email, 'profile', CASE WHEN p.id IS NOT NULL THEN
                    json_build_object('id', p.id, 'full_name', p.full_name,
                                      'created_at', p.created_at, 'updated_at', p.updated_at)
                END
            ))
        )
        FROM auth.users AS u
        LEFT JOIN public.profiles AS p ON p.id = u.id
        WHERE u.id IN ('{insert_id}'::uuid, '{existing_id}'::uuid)
          AND u.email COLLATE "C" ~ '^artisan-[0-9a-f]{{32}}@example[.]test$'
          AND u.email_confirmed_at IS NOT NULL AND NOT u.is_anonymous
          AND NOT u.is_sso_user AND u.deleted_at IS NULL;
    """
    result = read_local_database_json(sql, "Read-only fixture snapshot")
    accounts = result.get("accounts")
    if result.get("migration_applied") is not True or not isinstance(accounts, dict):
        raise SmokeTestError(
            "The migration or confirmed synthetic fixtures are missing."
        )

    def read_account(account_id: UUID) -> FixtureAccount:
        account = accounts.get(str(account_id))
        if not isinstance(account, dict) or "profile" not in account:
            raise SmokeTestError("Use two confirmed synthetic smoke-test accounts.")
        email = account.get("email")
        profile = account["profile"]
        if not isinstance(email, str) or not SYNTHETIC_EMAIL.fullmatch(email):
            raise SmokeTestError("Use two confirmed synthetic smoke-test accounts.")
        if profile is not None and not isinstance(profile, dict):
            raise SmokeTestError("Unexpected profile snapshot response.")
        return FixtureAccount(email, profile.copy() if profile is not None else None)

    insert, existing = read_account(insert_id), read_account(existing_id)
    profile = existing.profile
    if (
        insert.profile is not None
        or not isinstance(profile, dict)
        or profile.keys() != {"id", "full_name", "created_at", "updated_at"}
        or profile["id"] != str(existing_id)
        or profile["full_name"] != BASELINE_NAME
        or not all(isinstance(value, str) and value for value in profile.values())
    ):
        raise SmokeTestError(
            "Expected an absent insert row and the designated baseline profile."
        )
    return insert, existing


def prepare_mutation_probes(
    insert_id: UUID, existing_id: UUID
) -> tuple[httpx.Request, httpx.Request, httpx.Request]:
    """Build requests for separately approved synthetic fixtures without sending them."""
    if (
        not all(
            isinstance(value, UUID) and value.version == 4
            for value in (insert_id, existing_id)
        )
        or insert_id == existing_id
    ):
        raise SmokeTestError(
            "Use distinct UUIDv4 Auth fixture IDs for insert and existing rows."
        )
    url = f"{API_URL}{PROFILES_PATH}"
    headers = {"Content-Profile": "public", "Prefer": "return=minimal"}
    match = {"id": f"eq.{existing_id}"}
    return (
        httpx.Request(
            "POST",
            url,
            headers=headers,
            json={"id": str(insert_id), "full_name": "Synthetic verification profile"},
        ),
        httpx.Request(
            "PATCH",
            url,
            headers=headers,
            params=match,
            json={"full_name": "Synthetic verification update"},
        ),
        httpx.Request("DELETE", url, headers=headers, params=match),
    )


def require_profile_denial(response: httpx.Response, *, authenticated: bool) -> None:
    status = response.status_code
    if response.is_success:
        raise SmokeTestError(f"Unexpected successful profile response (HTTP {status}).")
    if status >= 500:
        raise SmokeTestError(f"Unexpected profile server error (HTTP {status}).")
    if status in (400, 422):
        raise SmokeTestError(
            f"Profile request was rejected as malformed (HTTP {status})."
        )

    body = response_object(response)
    code = body.get("code")
    message = body.get("message")
    expected = 403 if authenticated else 401
    if (
        status == expected
        and code == "42501"
        and message == "permission denied for table profiles"
    ):
        return
    if code in ("23503", "23505"):
        raise SmokeTestError(
            "A profile fixture constraint failed. Authorization is unverified."
        )
    if status == 404 and code == "PGRST205":
        raise SmokeTestError(
            "Profile relation unavailable in the schema cache. ACL denial is unverified."
        )
    if status == 401 and message == "No API key found in request":
        raise SmokeTestError(
            "The gateway requires an API key. Profile denial is unverified."
        )
    if status == 401 and (
        authenticated or code in ("PGRST301", "PGRST302", "PGRST303")
    ):
        raise SmokeTestError(
            "Profile request failed authentication. Authorization is unverified."
        )
    raise SmokeTestError(f"Unexpected profile denial response (HTTP {status}).")


def check_profile_select(
    http: httpx.Client, key: str, token: str | None = None
) -> None:
    headers = {"apikey": key, "Accept-Profile": "public"}
    if token is not None:
        headers["Authorization"] = f"Bearer {token}"
    response = http.get(
        PROFILES_PATH,
        params={"select": "id", "id": f"eq.{uuid4()}", "limit": 1},
        headers=headers,
    )
    require_profile_denial(response, authenticated=token is not None)
    print(
        f"Direct profile SELECT denied by PostgreSQL (HTTP {response.status_code}, SQLSTATE 42501)."
    )


@contextmanager
def verified_user_session(
    http: httpx.Client,
    key: str,
    mode: str,
    transport: httpx.BaseTransport | None,
    email: str,
    expected_id: UUID | None = None,
) -> Iterator[str]:
    with open_auth(API_URL, key, transport) as auth:
        if mode == "--password":
            result = auth.sign_in_with_password(
                {
                    "email": email,
                    "password": read_hidden("Synthetic account password: "),
                }
            )
        else:
            auth.reset_password_for_email(email)
            print(f"Open {MAILPIT_URL} for the recovery code.")
            result = auth.verify_otp(
                {"email": email, "token": read_code("Recovery OTP"), "type": "recovery"}
            )
        if result.session is None or not result.session.access_token:
            raise SmokeTestError("Local Auth did not issue a user session.")
        token = result.session.access_token
        try:
            verified = auth.get_user(token)
            if (
                verified is None
                or verified.user is None
                or verified.user.email != email
                or not verified.user.email_confirmed_at
                or (expected_id is not None and verified.user.id != str(expected_id))
            ):
                raise SmokeTestError(
                    "Local Auth did not verify the expected synthetic user."
                )
            verify_session(result, email, verified.user.id)
            print("Local Auth verified the synthetic user session.")
            yield token
        finally:
            probe_failed = sys.exc_info()[0] is not None
            try:
                # Use the session's bearer to revoke only this session. Require a
                # provider response before reporting cleanup as successful.
                expect_status(
                    http.post(
                        "/auth/v1/logout",
                        params={"scope": "local"},
                        headers={"apikey": key, "Authorization": f"Bearer {token}"},
                    ),
                    204,
                    "Local session cleanup",
                )
            except (httpx.HTTPError, SmokeTestError):
                message = (
                    "Local session cleanup could not be confirmed. Review the runbook."
                )
                if not probe_failed:
                    raise SmokeTestError(message) from None
                print(message)
            else:
                print("Local Auth acknowledged session sign-out.")


def check_user_select(
    http: httpx.Client, key: str, mode: str, transport: httpx.BaseTransport | None
) -> None:
    email = read_hidden("Existing synthetic local account email: ").strip().lower()
    if not SYNTHETIC_EMAIL.fullmatch(email):
        raise SmokeTestError(
            "Use an existing synthetic account from the local Auth smoke test."
        )
    with verified_user_session(http, key, mode, transport, email) as token:
        check_profile_select(http, key, token)


def check_profile_mutation(
    http: httpx.Client,
    key: str,
    requests: tuple[httpx.Request, ...],
    verify_fixtures: Callable[[], None],
    token: str | None = None,
) -> None:
    for request in requests:
        verify_fixtures()
        request.headers["apikey"] = key
        if token is not None:
            request.headers["authorization"] = f"Bearer {token}"
        try:
            response = http.send(request)
        finally:
            verify_fixtures()
        require_profile_denial(response, authenticated=token is not None)
        operation = {"POST": "INSERT", "PATCH": "UPDATE", "DELETE": "DELETE"}[
            request.method
        ]
        print(
            f"Direct profile {operation} denied by PostgreSQL (HTTP {response.status_code}, SQLSTATE 42501). Fixture state verified."
        )


def check_mutations(
    http: httpx.Client, key: str, mode: str, transport: httpx.BaseTransport | None
) -> None:
    try:
        insert_id = UUID(
            read_hidden("Approved insert-only fixture Auth UUID: ").strip()
        )
        existing_id = UUID(
            read_hidden("Approved existing-profile fixture Auth UUID: ").strip()
        )
    except ValueError:
        raise SmokeTestError(
            "Enter the two approved synthetic fixture UUIDs."
        ) from None
    insert, update, delete = prepare_mutation_probes(insert_id, existing_id)
    baseline = read_fixture_snapshot(insert_id, existing_id)

    def verify_fixtures() -> None:
        try:
            current = read_fixture_snapshot(insert_id, existing_id)
        except SmokeTestError:
            raise SmokeTestError(
                "Fixture state is uncertain. Stop and inspect both approved IDs."
            ) from None
        if current != baseline:
            raise SmokeTestError(
                "Fixture state changed. Stop and inspect both approved IDs."
            )

    if mode == "--anonymous":
        check_profile_mutation(http, key, (insert, update, delete), verify_fixtures)
        return
    for account_id, account, requests, purpose in (
        (insert_id, baseline[0], (insert,), "insert-only fixture"),
        (existing_id, baseline[1], (update, delete), "existing-profile fixture"),
    ):
        print(f"Authenticate the {purpose}.")
        with verified_user_session(
            http, key, mode, transport, account.email, account_id
        ) as token:
            check_profile_mutation(http, key, requests, verify_fixtures, token)


def main(*, transport: httpx.BaseTransport | None = None) -> int:
    args = sys.argv[1:]
    mutations = args[-1:] == ["--mutations"]
    args = args[:-1] if mutations else args
    if len(args) != 1 or args[0] not in MODES:
        print(
            "Use --anonymous, --password or --recovery, optionally followed by --mutations."
        )
        return 2
    mode = args[0]
    if (mutations or mode != "--anonymous") and not (
        sys.stdin.isatty() and sys.stdout.isatty()
    ):
        print("Use an interactive terminal for live authentication or mutations.")
        return 2

    previous_logging_level = logging.root.manager.disable
    logging.disable(logging.CRITICAL)
    try:
        if (
            mutations
            and input("After Developer A approves both fixtures, type MUTATE: ")
            != "MUTATE"
        ):
            print("Cancelled before making any requests.")
            return 2
        if (
            not mutations
            and mode != "--anonymous"
            and input(
                "After separate approval, type RUN to authenticate the synthetic local account: "
            )
            != "RUN"
        ):
            print("Cancelled before making any requests.")
            return 2
        key = read_cli_key()
        check_apis(API_URL, key, transport)
        with open_local_http(API_URL, key, transport) as http:
            if mutations:
                check_mutations(http, key, mode, transport)
            elif mode == "--anonymous":
                check_profile_select(http, key)
            else:
                check_user_select(http, key, mode, transport)
        return 0
    except SmokeTestError as error:
        print(error)
    except AuthApiError:
        print(
            "Local Auth could not verify the test session. No denial result recorded."
        )
    except httpx.HTTPError:
        print("The local HTTP request failed. No denial result recorded.")
    except (KeyboardInterrupt, EOFError, GetPassWarning):
        print(
            "Verification stopped. Review the runbook if authentication already started."
        )
    except Exception:  # noqa: BLE001 - Keep raw transport and provider diagnostics out of output.
        print("Local profile verification stopped unexpectedly.")
    finally:
        logging.disable(previous_logging_level)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
