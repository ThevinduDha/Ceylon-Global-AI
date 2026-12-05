"""Opt-in provider smoke test for an approved, fresh development account."""

import logging
import re
import sys
import warnings
from collections.abc import Iterator
from contextlib import contextmanager
from getpass import GetPassWarning, getpass

import httpx
from supabase import ClientOptions, create_client
from supabase_auth import SyncGoTrueClient
from supabase_auth.errors import AuthApiError
from supabase_auth.types import AuthResponse

from app.core.config import Settings
from app.core.supabase import SupabaseConfigurationError, get_supabase_config


class SmokeTestError(RuntimeError):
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


def verify_session(result: AuthResponse, email: str, user_id: str) -> None:
    if (
        result.session is None
        or result.user is None
        or result.user.id != user_id
        or result.session.user.id != user_id
        or not result.user.email
        or result.user.email.casefold() != email.casefold()
        or not result.user.email_confirmed_at
    ):
        raise SmokeTestError("The provider did not establish the expected session.")


@contextmanager
def open_auth(
    url: str, key: str, transport: httpx.BaseTransport | None
) -> Iterator[SyncGoTrueClient]:
    with httpx.Client(
        timeout=15, follow_redirects=False, trust_env=False, transport=transport
    ) as http:
        options = ClientOptions(
            persist_session=False, auto_refresh_token=False, httpx_client=http
        )
        yield create_client(url, key, options=options).auth


def smoke_auth(
    url: str,
    key: str,
    email: str,
    original: str,
    replacement: str,
    *,
    transport: httpx.BaseTransport | None = None,
) -> None:
    with open_auth(url, key, transport) as auth:
        print("Requesting signup and registration verification email.")
        signup = auth.sign_up({"email": email, "password": original})
        user = signup.user
        if signup.session is not None or (user and user.email_confirmed_at):
            raise SmokeTestError("Signup did not require email confirmation.")
        if (
            user is None
            or not user.id
            or not user.email
            or user.email.casefold() != email.casefold()
            or not user.identities
        ):
            raise SmokeTestError("Signup did not return a usable test account.")
        user_id = user.id
        try:
            auth.sign_in_with_password({"email": email, "password": original})
        except AuthApiError as error:
            if error.code != "email_not_confirmed":
                raise
        else:
            raise SmokeTestError("Expected an explicit unconfirmed-email rejection.")
        print("Password login was rejected before email confirmation.")

        verify_session(
            auth.verify_otp(
                {
                    "email": email,
                    "token": read_code("Registration OTP"),
                    "type": "signup",
                }
            ),
            email,
            user_id,
        )
        auth.sign_out({"scope": "local"})
        print("Registration code verified and a confirmed session was issued.")

        verify_session(
            auth.sign_in_with_password({"email": email, "password": original}),
            email,
            user_id,
        )
        auth.sign_out({"scope": "local"})
        print("Original password login succeeded and local sign-out completed.")

    print("Requesting password recovery email.")
    with open_auth(url, key, transport) as auth:
        auth.reset_password_for_email(email)
        verify_session(
            auth.verify_otp(
                {"email": email, "token": read_code("Recovery OTP"), "type": "recovery"}
            ),
            email,
            user_id,
        )
        try:
            updated = auth.update_user({"password": replacement})
            if updated.user is None or updated.user.id != user_id:
                raise SmokeTestError(
                    "Password update did not confirm the test account."
                )
        finally:
            auth.sign_out({"scope": "local"})
    print("Recovery code accepted, password updated, and recovery client discarded.")

    with open_auth(url, key, transport) as auth:
        verify_session(
            auth.sign_in_with_password({"email": email, "password": replacement}),
            email,
            user_id,
        )
        auth.sign_out({"scope": "local"})
    print(
        "Fresh login with the replacement password succeeded and local sign-out completed."
    )
    print(
        "Provider smoke test passed. Application authorization was outside this test."
    )


def main() -> int:
    if sys.argv[1:] != ["--live"] or not (sys.stdin.isatty() and sys.stdout.isatty()):
        print(
            "Use an interactive terminal: python -m scripts.smoke_supabase_auth --live"
        )
        return 2

    # Raw SDK and transport diagnostics may contain sensitive request information.
    logging.disable(logging.CRITICAL)
    try:
        url, key = get_supabase_config(Settings())
        print("Use only a fresh, dedicated mailbox approved by Developer A.")
        print(
            "Check the configured development project and the absence of this account."
        )
        if input("Type RUN to create and reset the dedicated test account: ") != "RUN":
            print("Cancelled before sending any requests.")
            return 2
        email = read_hidden("Approved test email: ").strip()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
            raise SmokeTestError("Enter a valid test email address.")
        original = read_password("Initial test password")
        replacement = read_password("Replacement test password")
        if original == replacement:
            raise SmokeTestError("Choose a different replacement password.")

        smoke_auth(url, key, email, original, replacement)
        return 0
    except (SmokeTestError, SupabaseConfigurationError) as error:
        print(error)
    except AuthApiError as error:
        if error.status == 429:
            print("Provider rate limit reached. Wait for the configured cooldown.")
        elif error.code in {"reauthentication_needed", "reauthentication_not_valid"}:
            print(
                "Provider requires password-change reauthentication. Review the runbook."
            )
        else:
            print("Provider rejected the last Auth operation. Review the runbook.")
    except (KeyboardInterrupt, EOFError, GetPassWarning):
        print("Stopped. A request already sent may have taken effect.")
    except Exception:  # noqa: BLE001 - Never print raw SDK failures or tracebacks.
        print("The smoke test stopped due to an unexpected failure. Details withheld.")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
