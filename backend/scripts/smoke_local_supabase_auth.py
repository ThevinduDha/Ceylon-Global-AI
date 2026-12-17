"""Opt-in smoke checks for the standard local Supabase stack."""

import json
import logging
import os
import re
import subprocess
import sys
import warnings
from collections.abc import Iterator
from contextlib import contextmanager
from getpass import GetPassWarning, getpass
from pathlib import Path
from uuid import UUID, uuid4

import httpx
from supabase import ClientOptions, create_client
from supabase_auth import SyncGoTrueClient, SyncMemoryStorage
from supabase_auth.errors import AuthApiError, AuthError
from supabase_auth.types import AuthResponse

API_URL = "http://127.0.0.1:54321"
MAILPIT_URL = "http://127.0.0.1:54324"
REST_PROBE = "/rest/v1/ceylon_global_ai_smoke_missing_relation"
PROJECT_ID = "Ceylon-Global-AI"
CLI_PACKAGE = "supabase@3.5.0"
DOCKER = ["docker", "--host", "npipe:////./pipe/docker_engine"]
FIXTURE_SIGNUP_EMAIL = "artisan-e5791cbf17214cd2842774dde93e56de@example.test"


class SmokeTestError(Exception):
    """A fixed message safe to show in the terminal."""


def read_hidden(prompt: str) -> str:
    with warnings.catch_warnings():
        warnings.simplefilter("error", GetPassWarning)
        return getpass(prompt)


def read_password(label: str) -> str:
    password = read_hidden(f"{label}: ")
    if len(password) < 12 or len(password.encode("utf-8")) > 72:
        raise SmokeTestError("Use at least 12 characters and at most 72 UTF-8 bytes.")
    if password != read_hidden(f"Confirm {label.lower()}: "):
        raise SmokeTestError("Password confirmation did not match.")
    return password


def read_code(label: str) -> str:
    code = read_hidden(f"{label} (six digits): ").strip()
    if not re.fullmatch(r"[0-9]{6}", code):
        raise SmokeTestError("Expected a six-digit code.")
    return code


def validate_local_target(url: str, key: str) -> None:
    if url != API_URL:
        raise SmokeTestError("Use only the approved local Supabase gateway.")
    if not re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]+", key):
        raise SmokeTestError("Enter the publishable key from the local Supabase CLI.")


def read_command_json(
    command: list[str], root: Path, operation: str
) -> dict[str, object]:
    environment = {
        name: value
        for name, value in os.environ.items()
        if not name.upper().startswith("SUPABASE_")
    }
    environment["npm_config_logs_max"] = "0"
    try:
        result = subprocess.run(
            command,
            cwd=root,
            env=environment,
            stdin=subprocess.DEVNULL,
            capture_output=True,
            timeout=30,
            check=False,
        )
    except (OSError, subprocess.SubprocessError):
        raise SmokeTestError(f"{operation} failed. See the local runbook.") from None
    if result.returncode != 0:
        raise SmokeTestError(f"{operation} failed. See the local runbook.")
    try:
        data = json.loads(result.stdout)
    except ValueError:
        raise SmokeTestError(f"{operation} returned unexpected output.") from None
    if not isinstance(data, dict):
        raise SmokeTestError(f"{operation} returned unexpected output.")
    return data


def read_cli_key() -> str:
    root = Path(__file__).resolve().parents[2]
    if not (root / "supabase" / "config.jsonc").is_file():
        raise SmokeTestError("The local Supabase project configuration is missing.")
    labels = read_command_json(
        [
            "docker",
            "container",
            "inspect",
            "--format",
            "{{json .Config.Labels}}",
            f"supabase_kong_{PROJECT_ID}",
        ],
        root,
        "Local gateway inspection",
    )
    workdir = labels.get("com.supabase.cli.workdir")
    if (
        labels.get("com.supabase.cli.project") != PROJECT_ID
        or not isinstance(workdir, str)
        or Path(workdir) != root
    ):
        raise SmokeTestError(
            "The local gateway does not belong to this project checkout."
        )

    status = read_command_json(
        [
            "npx.cmd" if os.name == "nt" else "npx",
            "--offline",
            "--no-install",
            CLI_PACKAGE,
            "status",
            "--workdir",
            ".",
            "-o",
            "json",
        ],
        root,
        "Local Supabase CLI status",
    )
    if status.get("API_URL") != API_URL:
        raise SmokeTestError("Local CLI status did not report the approved API URL.")
    key = status.get("PUBLISHABLE_KEY")
    if not isinstance(key, str) or not re.fullmatch(
        r"sb_publishable_[A-Za-z0-9_-]+", key
    ):
        raise SmokeTestError("Local CLI status did not report a valid publishable key.")
    return key


def read_local_database_json(sql: str, operation: str) -> dict[str, object]:
    root = Path(__file__).resolve().parents[2]
    container = f"supabase_db_{PROJECT_ID}"
    labels = read_command_json(
        [
            *DOCKER,
            "container",
            "inspect",
            "--format",
            "{{json .Config.Labels}}",
            container,
        ],
        root,
        "Local fixture database inspection",
    )
    workdir = labels.get("com.supabase.cli.workdir")
    if (
        labels.get("com.supabase.cli.project") != PROJECT_ID
        or not isinstance(workdir, str)
        or Path(workdir) != root
    ):
        raise SmokeTestError("The fixture database does not belong to this checkout.")
    return read_command_json(
        [
            *DOCKER,
            "exec",
            container,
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
            "-c",
            f"BEGIN READ ONLY; {sql} ROLLBACK;",
        ],
        root,
        operation,
    )


def require_local_request(request: httpx.Request) -> None:
    url = request.url
    if (url.scheme, url.host, url.port) != ("http", "127.0.0.1", 54321) or url.userinfo:
        raise SmokeTestError("Blocked a request outside the approved local gateway.")


def reject_redirect(response: httpx.Response) -> None:
    if 300 <= response.status_code < 400:
        raise SmokeTestError("The local gateway returned an unexpected redirect.")


@contextmanager
def open_local_http(
    url: str, key: str, transport: httpx.BaseTransport | None
) -> Iterator[httpx.Client]:
    validate_local_target(url, key)
    with httpx.Client(
        base_url=url,
        timeout=15,
        follow_redirects=False,
        trust_env=False,
        transport=transport,
        event_hooks={"request": [require_local_request], "response": [reject_redirect]},
    ) as http:
        yield http


@contextmanager
def open_auth(
    url: str, key: str, transport: httpx.BaseTransport | None
) -> Iterator[SyncGoTrueClient]:
    with open_local_http(url, key, transport) as http:
        options = ClientOptions(
            storage=SyncMemoryStorage(),
            persist_session=False,
            auto_refresh_token=False,
            httpx_client=http,
        )
        yield create_client(url, key, options=options).auth


def expect_status(
    response: httpx.Response, expected: int, checkpoint: str
) -> httpx.Response:
    if response.status_code != expected:
        raise SmokeTestError(
            f"{checkpoint} returned HTTP {response.status_code}. Expected {expected}."
        )
    return response


def response_object(response: httpx.Response) -> dict[str, object]:
    try:
        body = response.json()
    except ValueError:
        raise SmokeTestError("The local API returned invalid JSON.") from None
    if not isinstance(body, dict):
        raise SmokeTestError("The local API returned an unexpected JSON shape.")
    return body


def check_apis(url: str, key: str, transport: httpx.BaseTransport | None) -> None:
    with open_local_http(url, key, transport) as http:
        headers = {"apikey": key}
        expect_status(http.get("/auth/v1/health"), 200, "Auth health")
        for settings_headers in ({}, headers):
            response = expect_status(
                http.get("/auth/v1/settings", headers=settings_headers),
                200,
                "Auth settings",
            )
            settings = response_object(response)
            providers = settings.get("external")
            if (
                not isinstance(providers, dict)
                or providers.get("email") is not True
                or settings.get("disable_signup") is not False
                or settings.get("mailer_autoconfirm") is not False
            ):
                raise SmokeTestError(
                    "Auth settings did not confirm email signup with confirmation."
                )
        print("Local Auth health and email signup settings passed.")

        expect_status(http.get("/auth/v1/user"), 401, "Auth user without a bearer")
        response = http.get("/auth/v1/user", headers=headers)
        if (
            response.status_code == 401
            and response_object(response).get("error_code") == "no_authorization"
        ):
            raise SmokeTestError(
                "Local Auth returned HTTP 401 (no_authorization) with the API key. "
                "Check that the key is the publishable key from this local CLI stack."
            )
        expect_status(response, 403, "Auth user with API key only")
        if response_object(response).get("error_code") != "bad_jwt":
            raise SmokeTestError("Expected Auth to reject the anonymous bearer.")
        print(
            "The local gateway accepted the publishable key. User Auth needs a session."
        )

        for rest_headers in ({}, headers):
            response = expect_status(
                http.get(REST_PROBE, headers=rest_headers, params={"limit": 0}),
                404,
                "REST missing relation",
            )
            if response_object(response).get("code") != "PGRST205":
                raise SmokeTestError(
                    "Expected a missing-relation response from PostgREST."
                )
        print("Local REST reached PostgREST with and without an API key.")


def verify_session(result: AuthResponse, email: str, user_id: str) -> None:
    if (
        result.session is None
        or result.session.user.id != user_id
        or result.user is None
        or result.user.id != user_id
        or result.user.email != email
        or not result.user.email_confirmed_at
    ):
        raise SmokeTestError("The provider did not establish the expected session.")


@contextmanager
def verified_temporary_session(
    auth: SyncGoTrueClient, result: AuthResponse, email: str, user_id: str
) -> Iterator[None]:
    if result.session is None or not result.session.access_token:
        raise SmokeTestError("Local Auth did not issue a user session.")
    token = result.session.access_token
    try:
        verify_session(result, email, user_id)
        yield
    finally:
        operation_failed = sys.exc_info()[0] is not None
        try:
            # This SDK method sends the issued user's bearer to /logout.
            auth.admin.sign_out(token, scope="local")
        except (AuthError, httpx.HTTPError, SmokeTestError):
            message = (
                "Local session sign-out could not be confirmed. Review the runbook."
            )
            if not operation_failed:
                raise SmokeTestError(message) from None
            print(message)


def signup_and_login(auth: SyncGoTrueClient, email: str, password: str) -> str:
    print("Requesting local signup and email confirmation.")
    credentials = {"email": email, "password": password}
    signup = auth.sign_up(credentials)
    user = signup.user
    if signup.session is not None or (user and user.email_confirmed_at):
        raise SmokeTestError("Local signup did not require email confirmation.")
    if user is None or not user.id or user.email != email or not user.identities:
        raise SmokeTestError("Local signup did not return a usable test account.")
    try:
        auth.sign_in_with_password(credentials)
    except AuthApiError as error:
        if error.code != "email_not_confirmed":
            raise
    else:
        raise SmokeTestError("Expected password login to reject unconfirmed email.")

    print("Password login was rejected before email confirmation.")
    print(f"Open {MAILPIT_URL} and find the new signup confirmation email.")
    verify_session(
        auth.verify_otp(
            {"email": email, "token": read_code("Signup OTP"), "type": "signup"}
        ),
        email,
        user.id,
    )
    auth.sign_out({"scope": "local"})
    verify_session(auth.sign_in_with_password(credentials), email, user.id)
    auth.sign_out({"scope": "local"})
    print("Signup verification, confirmed password login and local sign-out passed.")
    return user.id


def recover_password(
    auth: SyncGoTrueClient, email: str, user_id: str, replacement: str
) -> None:
    print("Requesting local password recovery.")
    auth.reset_password_for_email(email)
    print(f"Open {MAILPIT_URL} and find the new password recovery email.")
    result = auth.verify_otp(
        {"email": email, "token": read_code("Recovery OTP"), "type": "recovery"}
    )
    with verified_temporary_session(auth, result, email, user_id):
        updated = auth.update_user({"password": replacement})
        if (
            updated.user is None
            or updated.user.id != user_id
            or updated.user.email != email
        ):
            raise SmokeTestError("Password update did not confirm the test account.")


def recover_and_verify_login(
    key: str,
    email: str,
    user_id: str,
    replacement: str,
    transport: httpx.BaseTransport | None,
) -> None:
    with open_auth(API_URL, key, transport) as auth:
        recover_password(auth, email, user_id, replacement)
    with open_auth(API_URL, key, transport) as auth:
        result = auth.sign_in_with_password({"email": email, "password": replacement})
        with verified_temporary_session(auth, result, email, user_id):
            print("Fresh replacement-password login verified.")
    print("Recovery, fresh replacement-password login and local sign-out passed.")


def smoke_auth(
    key: str, original: str, replacement: str, transport: httpx.BaseTransport | None
) -> None:
    email = f"artisan-{uuid4().hex}@example.test"
    with open_auth(API_URL, key, transport) as auth:
        user_id = signup_and_login(auth, email, original)
    recover_and_verify_login(key, email, user_id, replacement, transport)


def reset_existing_password(key: str, transport: httpx.BaseTransport | None) -> None:
    email = read_hidden("Confirmed synthetic account email: ").strip().lower()
    if not re.fullmatch(r"artisan-[0-9a-f]{32}@example\.test", email):
        raise SmokeTestError("Use the confirmed synthetic local smoke-test account.")
    try:
        user_id = str(
            UUID(read_hidden("Approved synthetic account Auth UUID: ").strip())
        )
    except ValueError:
        raise SmokeTestError(
            "Enter the Auth UUID from the local account lookup."
        ) from None
    replacement = read_password("New synthetic account password")
    recover_and_verify_login(key, email, user_id, replacement, transport)


def fixture_signup_status(email: str = FIXTURE_SIGNUP_EMAIL) -> tuple[str, str | None]:
    if not re.fullmatch(r"artisan-[0-9a-f]{32}@example\.test", email):
        raise SmokeTestError("Use an approved synthetic fixture email.")
    result = read_local_database_json(
        f"""
        SELECT json_build_object('matches', count(*), 'eligible', count(*) FILTER (
            WHERE email = '{email}' AND NOT is_anonymous
              AND NOT is_sso_user AND deleted_at IS NULL
        ), 'id', min(id::text), 'confirmed', bool_and(email_confirmed_at IS NOT NULL))
        FROM auth.users WHERE lower(email) = '{email}';
        """,
        "Read-only designated signup lookup",
    )
    if result == {"matches": 0, "eligible": 0, "id": None, "confirmed": None}:
        return "missing", None
    user_id = result.get("id")
    confirmed = result.get("confirmed")
    if (
        result.get("matches") != 1
        or result.get("eligible") != 1
        or not isinstance(user_id, str)
        or not isinstance(confirmed, bool)
    ):
        raise SmokeTestError(
            "The designated fixture email has an unexpected account state."
        )
    try:
        verified_id = UUID(user_id)
    except ValueError:
        raise SmokeTestError(
            "The designated fixture has an invalid Auth UUID."
        ) from None
    return ("confirmed" if confirmed else "pending"), str(verified_id)


def signup_fixture(key: str, transport: httpx.BaseTransport | None) -> None:
    email = FIXTURE_SIGNUP_EMAIL
    state, user_id = fixture_signup_status()
    print(f"Designated local signup email: {email}")
    password = read_password("Fixture B password")
    credentials = {"email": email, "password": password}
    if state != "confirmed":
        with open_auth(API_URL, key, transport) as auth:
            if state == "missing":
                signup = auth.sign_up(credentials)
                if signup.session is not None:
                    with verified_temporary_session(
                        auth, signup, email, signup.session.user.id
                    ):
                        raise SmokeTestError(
                            "Fixture signup did not require email confirmation."
                        )
                state, user_id = fixture_signup_status()
                if (
                    state != "pending"
                    or signup.user is None
                    or signup.user.id != user_id
                    or signup.user.email != email
                    or not signup.user.identities
                ):
                    raise SmokeTestError(
                        "Local signup did not create the expected pending fixture."
                    )
            elif (
                input("Press Enter to use the current signup code, or type RESEND: ")
                == "RESEND"
            ):
                auth.resend({"email": email, "type": "signup"})
            if user_id is None:
                raise SmokeTestError("Local Auth did not identify the fixture account.")
            print(f"Open {MAILPIT_URL} and find the signup confirmation for {email}.")
            verified = auth.verify_otp(
                {"email": email, "token": read_code("Signup OTP"), "type": "signup"}
            )
            with verified_temporary_session(auth, verified, email, user_id):
                print("Fixture B email confirmation verified.")
    if user_id is None or fixture_signup_status() != ("confirmed", user_id):
        raise SmokeTestError("The designated fixture account is not confirmed locally.")
    with open_auth(API_URL, key, transport) as auth:
        result = auth.sign_in_with_password(credentials)
        with verified_temporary_session(auth, result, email, user_id):
            print("Fresh fixture password login verified.")
    print(f"Fixture B confirmed and local sign-out acknowledged. Auth UUID: {user_id}")


def main(*, transport: httpx.BaseTransport | None = None) -> int:
    args = sys.argv[1:]
    use_cli_key = args[-1:] == ["--cli-key"]
    mode = args[:-1] if use_cli_key else args
    reset = mode == ["--reset-existing"]
    fixture = mode == ["--signup-fixture"]
    if fixture and not use_cli_key:
        print("Use --signup-fixture --cli-key for the designated local fixture.")
        return 2
    if reset and not use_cli_key:
        print("Use --reset-existing --cli-key for the approved synthetic account.")
        return 2
    if not reset and not fixture and mode not in (["--check"], ["--live"]):
        print("Use --check or --live, optionally followed by --cli-key.")
        print("For an approved account reset, use --reset-existing --cli-key.")
        print("For the designated fixture signup, use --signup-fixture --cli-key.")
        return 2
    live = mode == ["--live"]
    if (live or reset or fixture or not use_cli_key) and not (
        sys.stdin.isatty() and sys.stdout.isatty()
    ):
        print("Use an interactive terminal for confirmation or hidden input.")
        return 2

    # Provider and transport diagnostics may contain sensitive request data.
    previous_logging_level = logging.root.manager.disable
    logging.disable(logging.CRITICAL)
    try:
        if (
            fixture
            and input(
                "Type FIXTURE to sign up or resume the designated local account: "
            )
            != "FIXTURE"
        ):
            print("Cancelled before sending any requests.")
            return 2
        if (
            reset
            and input("Type RESET to recover the approved existing synthetic account: ")
            != "RESET"
        ):
            print("Cancelled before sending any requests.")
            return 2
        if (
            live
            and input(
                "Type RUN to create a disposable local account and reset its password: "
            )
            != "RUN"
        ):
            print("Cancelled before sending any requests.")
            return 2
        key = (
            read_cli_key()
            if use_cli_key
            else read_hidden("Local Supabase CLI publishable key: ").strip()
        )
        check_apis(API_URL, key, transport)
        if fixture:
            signup_fixture(key, transport)
        elif reset:
            reset_existing_password(key, transport)
        elif live:
            original = read_password("Initial test password")
            replacement = read_password("Replacement test password")
            if original == replacement:
                raise SmokeTestError("Choose a different replacement password.")
            smoke_auth(key, original, replacement, transport)
        return 0
    except SmokeTestError as error:
        print(error)
    except AuthApiError as error:
        if error.status == 429:
            print("Local Auth rate limit reached. Wait for the configured cooldown.")
        elif error.code in {"reauthentication_needed", "reauthentication_not_valid"}:
            print("Local Auth requires reauthentication. Review the runbook.")
        else:
            print("Local Auth rejected the last request. Review the runbook.")
    except httpx.HTTPError:
        print("The local HTTP request failed. Check the local stack.")
    except (KeyboardInterrupt, EOFError, GetPassWarning):
        print("Stopped. A request already sent may have taken effect.")
    except Exception:  # noqa: BLE001 - Never print raw SDK failures or tracebacks.
        print("The smoke test stopped due to an unexpected failure.")
    finally:
        logging.disable(previous_logging_level)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
