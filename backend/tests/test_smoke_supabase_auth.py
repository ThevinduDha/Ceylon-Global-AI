import json
import logging
import sys
from collections import deque
from datetime import datetime, timezone

import httpx
import pytest
from supabase_auth.errors import AuthApiError

from scripts import smoke_supabase_auth as smoke

EMAIL = "artisan@example.invalid"
URL = "https://auth.example.invalid"
PUBLISHABLE = "sb_publishable_fixture"
ORIGINAL = "synthetic initial password"
REPLACEMENT = "synthetic replacement password"


def user(*, confirmed=False, user_id="test-user", identities=True):
    now = datetime.now(timezone.utc).isoformat()
    return {
        "id": user_id,
        "email": EMAIL,
        "created_at": now,
        "email_confirmed_at": now if confirmed else None,
        "app_metadata": {},
        "user_metadata": {},
        "aud": "authenticated",
        "identities": [
            {
                "id": "test-identity",
                "identity_id": "test-identity",
                "user_id": user_id,
                "identity_data": {},
                "provider": "email",
                "created_at": now,
            }
        ]
        if identities
        else [],
    }


def session(label, user_id="test-user"):
    return {
        "access_token": f"{label}-access",
        "refresh_token": f"{label}-refresh",
        "expires_in": 3600,
        "token_type": "bearer",
        "user": user(confirmed=True, user_id=user_id),
    }


def run_with_responses(monkeypatch, steps):
    pending = deque(steps)
    codes = iter(["012345", "654321"])
    monkeypatch.setattr(smoke, "read_hidden", lambda _: next(codes))

    def handler(request):
        method, path, body, bearer, status, response = pending.popleft()
        assert request.method == method
        assert request.url.host == "auth.example.invalid"
        assert request.url.path == f"/auth/v1/{path}"
        assert request.headers["apikey"] == PUBLISHABLE
        assert request.headers["authorization"] == f"Bearer {bearer or PUBLISHABLE}"
        if body:
            payload = json.loads(request.content)
            assert {key: payload[key] for key in body} == body
        if path == "logout":
            assert request.url.params["scope"] == "local"
        return httpx.Response(status, json=response)

    try:
        smoke.smoke_auth(
            URL,
            PUBLISHABLE,
            EMAIL,
            ORIGINAL,
            REPLACEMENT,
            transport=httpx.MockTransport(handler),
        )
    finally:
        assert not pending, "Expected provider calls were not made"


def registration_and_login():
    return [
        ("POST", "signup", {"email": EMAIL, "password": ORIGINAL}, None, 200, user()),
        (
            "POST",
            "token",
            {"password": ORIGINAL},
            None,
            400,
            {"error_code": "email_not_confirmed"},
        ),
        (
            "POST",
            "verify",
            {"token": "012345", "type": "signup"},
            None,
            200,
            session("signup"),
        ),
        ("POST", "logout", {}, "signup-access", 204, None),
        ("POST", "token", {"password": ORIGINAL}, None, 200, session("initial")),
        ("POST", "logout", {}, "initial-access", 204, None),
        ("POST", "recover", {"email": EMAIL}, None, 200, {}),
    ]


def test_full_smoke_flow_uses_provider_types_and_isolated_sessions(monkeypatch, capsys):
    run_with_responses(
        monkeypatch,
        [
            *registration_and_login(),
            (
                "POST",
                "verify",
                {"token": "654321", "type": "recovery"},
                None,
                200,
                session("recovery"),
            ),
            (
                "PUT",
                "user",
                {"password": REPLACEMENT},
                "recovery-access",
                200,
                user(confirmed=True),
            ),
            ("POST", "logout", {}, "recovery-access", 204, None),
            ("POST", "token", {"password": REPLACEMENT}, None, 200, session("fresh")),
            ("POST", "logout", {}, "fresh-access", 204, None),
        ],
    )
    output = capsys.readouterr().out
    assert "Provider smoke test passed" in output
    for value in (
        EMAIL,
        PUBLISHABLE,
        ORIGINAL,
        REPLACEMENT,
        "012345",
        "recovery-access",
    ):
        assert value not in output


@pytest.mark.parametrize(
    "signup, message",
    [
        (session("unexpected"), "did not require email confirmation"),
        (user(identities=False), "did not return a usable test account"),
    ],
)
def test_signup_aborts_before_verification_on_unexpected_response(
    monkeypatch, signup, message
):
    with pytest.raises(smoke.SmokeTestError, match=message):
        run_with_responses(monkeypatch, [("POST", "signup", {}, None, 200, signup)])


def test_recovery_for_a_different_user_never_updates_password(monkeypatch):
    with pytest.raises(smoke.SmokeTestError, match="expected session"):
        run_with_responses(
            monkeypatch,
            [
                *registration_and_login(),
                (
                    "POST",
                    "verify",
                    {"type": "recovery"},
                    None,
                    200,
                    session("recovery", user_id="different-user"),
                ),
            ],
        )


def test_failed_password_update_signs_out_recovery_session(monkeypatch):
    with pytest.raises(AuthApiError):
        run_with_responses(
            monkeypatch,
            [
                *registration_and_login(),
                (
                    "POST",
                    "verify",
                    {"type": "recovery"},
                    None,
                    200,
                    session("recovery"),
                ),
                (
                    "PUT",
                    "user",
                    {},
                    "recovery-access",
                    422,
                    {"error_code": "reauthentication_needed"},
                ),
                ("POST", "logout", {}, "recovery-access", 204, None),
            ],
        )


def test_cli_requires_explicit_live_opt_in(monkeypatch, capsys):
    monkeypatch.setattr(sys, "argv", ["smoke_supabase_auth"])

    def unexpected_settings():
        pytest.fail("The CLI loaded settings without live opt-in")

    monkeypatch.setattr(smoke, "Settings", unexpected_settings)
    assert smoke.main() == 2
    assert "--live" in capsys.readouterr().out


def test_cli_does_not_echo_provider_errors(monkeypatch, capsys):
    monkeypatch.setattr(sys, "argv", ["smoke_supabase_auth", "--live"])
    monkeypatch.setattr(sys.stdin, "isatty", lambda: True)
    monkeypatch.setattr(sys.stdout, "isatty", lambda: True)
    monkeypatch.setattr("builtins.input", lambda _: "RUN")
    monkeypatch.setattr(smoke, "Settings", lambda: None)
    monkeypatch.setattr(smoke, "get_supabase_config", lambda _: (URL, PUBLISHABLE))
    monkeypatch.setattr(smoke, "read_hidden", lambda _: EMAIL)
    passwords = iter([ORIGINAL, REPLACEMENT])
    monkeypatch.setattr(smoke, "read_password", lambda _: next(passwords))
    monkeypatch.setattr(logging, "disable", lambda _: None)

    def rejected(*_args):
        raise AuthApiError("synthetic sensitive response", 429, None)

    monkeypatch.setattr(smoke, "smoke_auth", rejected)
    assert smoke.main() == 1
    out = capsys.readouterr().out
    assert "rate limit" in out
    assert "synthetic sensitive response" not in out
