"""Opt-in local OTP lifecycle checks on two disposable Mailpit identities."""

import logging
import sys
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal
from uuid import UUID, uuid4

from supabase_auth import SyncGoTrueClient
from supabase_auth.errors import AuthApiError

from scripts.inspect_local_auth_sessions import check_auth_configuration, required_uuid
from scripts.smoke_local_supabase_auth import (
    API_URL,
    DOCKER,
    MAILPIT_URL,
    PROJECT_ID,
    SmokeTestError,
    check_apis,
    open_auth,
    read_cli_key,
    read_code,
    read_command_json,
    read_local_database_json,
    read_password,
    verified_temporary_session,
)
from scripts.verify_local_profile_runtime_access import (
    verify_empty_baseline,
    verify_ports,
)

ROOT = Path(__file__).resolve().parents[2]
Purpose = Literal["signup", "recovery"]
EXPIRY = 600
COOLDOWN = 60


@dataclass
class Challenge:
    purpose: Purpose
    email: str
    identity: UUID
    sent_before: float = 0
    sent_after: float = 0
    code: str = field(default="", repr=False)


def check_mailpit_configuration() -> None:
    check_auth_configuration()
    mailpit = f"supabase_inbucket_{PROJECT_ID}"
    labels = read_command_json(
        [*DOCKER, "inspect", "--format", "{{json .Config.Labels}}", mailpit],
        ROOT,
        "Local Mailpit inspection",
    )
    if (
        labels.get("com.supabase.cli.project") != PROJECT_ID
        or not isinstance(labels.get("com.supabase.cli.workdir"), str)
        or Path(labels["com.supabase.cli.workdir"]) != ROOT
    ):
        raise SmokeTestError("Mailpit does not belong to this checkout.")
    ports = read_command_json(
        [*DOCKER, "inspect", "--format", "{{json .NetworkSettings.Ports}}", mailpit],
        ROOT,
        "Local Mailpit binding inspection",
    )
    bindings = ports.get("8025/tcp")
    expected_bindings = [
        {"HostIp": host, "HostPort": "54324"} for host in ("127.0.0.1", "::1")
    ]
    if (
        not isinstance(bindings, list)
        or len(bindings) != 2
        or any(binding not in bindings for binding in expected_bindings)
    ):
        raise SmokeTestError("Unexpected local Mailpit bindings.")
    image = read_command_json(
        [
            *DOCKER,
            "inspect",
            "--format",
            '{"image":{{json .Config.Image}}}',
            f"supabase_auth_{PROJECT_ID}",
        ],
        ROOT,
        "Local Auth image inspection",
    )
    if image != {"image": "public.ecr.aws/supabase/gotrue:v2.199.0"}:
        raise SmokeTestError(
            "The running Auth image differs from the reviewed version."
        )
    expected = {
        "GOTRUE_MAILER_OTP_EXP": str(EXPIRY),
        "GOTRUE_MAILER_OTP_LENGTH": "6",
        "GOTRUE_SMTP_MAX_FREQUENCY": "1m0s",
        "GOTRUE_SMTP_HOST": mailpit,
        "GOTRUE_SMTP_PORT": "1025",
        "GOTRUE_EXPERIMENTAL_ENABLE_OTT_AS_SOURCE_OF_TRUTH": "false",
    }
    keys = ",".join(f'"{name}":"%s"' for name in expected)
    values = " ".join(
        f'"${{{name}:-false}}"'
        if name.startswith("GOTRUE_EXPERIMENTAL_")
        else f'"${{{name}}}"'
        for name in expected
    )
    result = read_command_json(
        [
            *DOCKER,
            "exec",
            f"supabase_auth_{PROJECT_ID}",
            "sh",
            "-c",
            f"printf '{{{keys}}}' {values}",
        ],
        ROOT,
        "Local OTP and SMTP settings",
    )
    if result != expected:
        raise SmokeTestError(
            "Local OTP settings or SMTP sink differ from the approved values."
        )


def expect_rejection(
    action: Callable[[], object], status: int, code: str, label: str
) -> None:
    try:
        action()
    except AuthApiError as exc:
        if (exc.status, exc.code) == (status, code):
            print(f"{label} rejected (HTTP {status}, {code}).")
            return
        raise SmokeTestError(
            f"{label} returned an unexpected provider response."
        ) from None
    raise SmokeTestError(f"{label} unexpectedly succeeded.")


def verify_code(
    key: str, challenge: Challenge, purpose: Purpose, *, rejection: str = ""
) -> None:
    with open_auth(API_URL, key, None) as auth:
        try:
            result = auth.verify_otp(
                {"email": challenge.email, "token": challenge.code, "type": purpose}
            )
        except AuthApiError as exc:
            if rejection and (exc.status, exc.code) == (403, "otp_expired"):
                print(f"{rejection} rejected (HTTP 403, otp_expired).")
                return
            raise SmokeTestError(
                "OTP verification returned an unexpected provider response."
            ) from None
        with verified_temporary_session(
            auth, result, challenge.email, str(challenge.identity)
        ):
            if rejection:
                raise SmokeTestError(
                    f"{rejection} unexpectedly issued a session. Stop for review."
                )
        print(
            f"{purpose} OTP verified for the disposable identity. Local sign-out acknowledged."
        )


def signup(auth: SyncGoTrueClient, email: str, password: str) -> Challenge:
    started = time.monotonic()
    result = auth.sign_up({"email": email, "password": password})
    completed = time.monotonic()
    if result.session is not None or result.user is None or result.user.email != email:
        raise SmokeTestError("Expected a pending disposable signup without a session.")
    print(f"Disposable signup recipient: {email}")
    return Challenge("signup", email, required_uuid(result.user.id), started, completed)


def request_code(auth: SyncGoTrueClient, challenge: Challenge) -> object:
    if challenge.purpose == "signup":
        return auth.resend({"email": challenge.email, "type": "signup"})
    return auth.reset_password_for_email(challenge.email)


def send(auth: SyncGoTrueClient, challenge: Challenge) -> None:
    challenge.sent_before = time.monotonic()
    request_code(auth, challenge)
    challenge.sent_after = time.monotonic()


def check_cooldown(auth: SyncGoTrueClient, challenge: Challenge) -> None:
    if time.monotonic() >= challenge.sent_before + COOLDOWN:
        raise SmokeTestError("Missed the immediate resend cooldown window.")
    expect_rejection(
        lambda: request_code(auth, challenge),
        429,
        "over_email_send_rate_limit",
        f"{challenge.purpose} immediate resend",
    )


def read_mail(challenge: Challenge, label: str) -> str:
    print(
        f"Open {MAILPIT_URL}. Use the {label} {challenge.purpose} message for {challenge.email}."
    )
    return read_code("Email OTP")


def wait_through(deadline: float, reason: str) -> None:
    remaining = deadline - time.monotonic()
    if remaining > 0:
        print(
            f"Waiting {int(remaining) + 1} seconds for {reason}. Ctrl+C stops the run.",
            flush=True,
        )
        time.sleep(remaining)


def verify_fixture_state(
    signup_challenge: Challenge, recovery_challenge: Challenge
) -> None:
    # IDs were parsed as canonical UUIDs. Only counts are returned from this read-only query.
    first, second = signup_challenge.identity, recovery_challenge.identity
    result = read_local_database_json(
        f"""
        SELECT json_build_object(
            'confirmed', (SELECT count(*) FROM auth.users
                          WHERE id IN ('{first}', '{second}') AND email_confirmed_at IS NOT NULL
                            AND NOT is_anonymous AND NOT is_sso_user AND deleted_at IS NULL),
            'profiles', (SELECT count(*) FROM public.profiles
                         WHERE id IN ('{first}', '{second}'))
        );
        """,
        "Disposable OTP fixture final state",
    )
    if first == second or result != {"confirmed": 2, "profiles": 0}:
        raise SmokeTestError("Unexpected final disposable fixture state.")


def run_lifecycle(key: str, password: str) -> None:
    label = uuid4().hex
    recovery_email = f"otp-{label}-recovery@example.test"
    signup_email = f"otp-{label}-signup@example.test"
    print(f"Disposable recipients for this run: {signup_email}, {recovery_email}")
    with open_auth(API_URL, key, None) as auth:
        setup = signup(auth, recovery_email, password)
        setup.code = read_mail(setup, "initial")
        verify_code(key, setup, "signup")
        setup.code = ""
        recovery = Challenge("recovery", setup.email, setup.identity)

        registration = signup(auth, signup_email, password)
        check_cooldown(auth, registration)
        send(auth, recovery)
        check_cooldown(auth, recovery)
        challenges = (registration, recovery)

        for challenge in challenges:
            challenge.code = read_mail(challenge, "original")
        wait_through(
            max(challenge.sent_after for challenge in challenges) + COOLDOWN + 2,
            "both resend cooldowns",
        )
        for challenge in challenges:
            original_deadline = challenge.sent_before + EXPIRY
            send(auth, challenge)
            replacement = read_mail(challenge, "replacement")
            if replacement == challenge.code or time.monotonic() >= original_deadline:
                raise SmokeTestError(
                    "Replacement result is ambiguous. Stop for review."
                )
            verify_code(
                key,
                challenge,
                challenge.purpose,
                rejection=f"{challenge.purpose} superseded code",
            )
            challenge.code = replacement

        wait_through(
            max(challenge.sent_after for challenge in challenges) + EXPIRY + 2,
            "both replacement codes to expire",
        )
        for challenge in challenges:
            verify_code(
                key,
                challenge,
                challenge.purpose,
                rejection=f"{challenge.purpose} aged code",
            )
            expired = challenge.code
            send(auth, challenge)
            challenge.code = read_mail(challenge, "fresh")
            if challenge.code == expired:
                raise SmokeTestError("The fresh and aged codes match. Stop for review.")
            if time.monotonic() >= challenge.sent_before + EXPIRY - 15:
                raise SmokeTestError("Missed the fresh-code verification window.")
            wrong: Purpose = "recovery" if challenge.purpose == "signup" else "signup"
            verify_code(
                key,
                challenge,
                wrong,
                rejection=f"{challenge.purpose} cross-purpose code",
            )
            verify_code(key, challenge, challenge.purpose)
            verify_code(
                key,
                challenge,
                challenge.purpose,
                rejection=f"{challenge.purpose} replay",
            )
            challenge.code = ""

        verify_fixture_state(registration, recovery)
        verify_empty_baseline()
        print(
            "OTP lifecycle checks passed. Two disposable Auth fixtures remain for approved cleanup."
        )


def main() -> int:
    old_logging = logging.root.manager.disable
    logging.disable(logging.CRITICAL)
    try:
        if not (sys.stdin.isatty() and sys.stdout.isatty()):
            print("Use an interactive PowerShell terminal.")
            return 2
        if (
            input("Type OTP to approve two new local synthetic Auth fixtures: ")
            != "OTP"
        ):
            return 2
        verify_ports()
        verify_empty_baseline()
        check_mailpit_configuration()
        key = read_cli_key()
        check_apis(API_URL, key, None)
        run_lifecycle(key, read_password("Disposable local password"))
        return 0
    except SmokeTestError as exc:
        print(exc)
    except (Exception, KeyboardInterrupt):  # noqa: BLE001 - Suppress raw provider diagnostics.
        print(
            "OTP verification stopped. No raw credentials or provider diagnostics were printed."
        )
    finally:
        logging.disable(old_logging)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
