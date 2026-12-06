from contextlib import nullcontext
from unittest.mock import Mock
from uuid import uuid4

import pytest
from supabase_auth.errors import AuthApiError

from scripts import verify_local_otp_lifecycle as otp


@pytest.mark.parametrize(
    ("status", "code"),
    [
        (403, "validation_failed"),
        (429, "over_request_rate_limit"),
        (500, "unexpected_failure"),
    ],
)
def test_only_exact_otp_error_counts_as_rejection(monkeypatch, capsys, status, code):
    auth = Mock()
    auth.verify_otp.side_effect = AuthApiError("private test diagnostic", status, code)
    monkeypatch.setattr(otp, "open_auth", lambda *_: nullcontext(auth))
    challenge = otp.Challenge(
        "signup", "disposable@example.test", uuid4(), code="012345"
    )

    with pytest.raises(otp.SmokeTestError, match="unexpected provider response"):
        otp.verify_code("test", challenge, "recovery", rejection="wrong purpose")
    assert "private test diagnostic" not in capsys.readouterr().out


def test_wrong_purpose_probe_uses_explicit_type_and_matches_provider_error(
    monkeypatch, capsys
):
    auth = Mock()
    auth.verify_otp.side_effect = AuthApiError(
        "private test diagnostic", 403, "otp_expired"
    )
    monkeypatch.setattr(otp, "open_auth", lambda *_: nullcontext(auth))
    challenge = otp.Challenge(
        "recovery", "disposable@example.test", uuid4(), code="012345"
    )

    otp.verify_code("test", challenge, "signup", rejection="wrong purpose")

    auth.verify_otp.assert_called_once_with(
        {"email": challenge.email, "token": "012345", "type": "signup"}
    )
    assert (
        capsys.readouterr().out == "wrong purpose rejected (HTTP 403, otp_expired).\n"
    )
    assert "012345" not in repr(challenge)


def test_unexpected_session_triggers_cleanup_before_failure(monkeypatch):
    auth = Mock()
    result = auth.verify_otp.return_value
    events = []

    class Cleanup:
        def __enter__(self):
            events.append("enter")

        def __exit__(self, *_):
            events.append("cleanup")

    session = Mock(return_value=Cleanup())
    monkeypatch.setattr(otp, "open_auth", lambda *_: nullcontext(auth))
    monkeypatch.setattr(otp, "verified_temporary_session", session)
    challenge = otp.Challenge(
        "signup", "disposable@example.test", uuid4(), code="012345"
    )

    with pytest.raises(otp.SmokeTestError, match="unexpectedly issued a session"):
        otp.verify_code("test", challenge, "recovery", rejection="wrong purpose")
    session.assert_called_once_with(
        auth, result, challenge.email, str(challenge.identity)
    )
    assert events == ["enter", "cleanup"]


def test_signup_and_recovery_send_use_distinct_sdk_operations():
    auth = Mock()
    email = "disposable@example.test"
    otp.request_code(auth, otp.Challenge("signup", email, uuid4()))
    otp.request_code(auth, otp.Challenge("recovery", email, uuid4()))
    auth.resend.assert_called_once_with({"email": email, "type": "signup"})
    auth.reset_password_for_email.assert_called_once_with(email)


def test_missed_cooldown_window_sends_no_request(monkeypatch):
    auth = Mock()
    monkeypatch.setattr(otp.time, "monotonic", lambda: 61)
    with pytest.raises(otp.SmokeTestError, match="Missed"):
        otp.check_cooldown(
            auth, otp.Challenge("signup", "disposable@example.test", uuid4())
        )
    assert not auth.mock_calls


def test_provider_throttle_requires_email_rate_limit_code(monkeypatch):
    auth = Mock()
    monkeypatch.setattr(otp.time, "monotonic", lambda: 10)
    challenge = otp.Challenge("recovery", "disposable@example.test", uuid4())
    auth.reset_password_for_email.side_effect = AuthApiError(
        "wrong limiter", 429, "over_request_rate_limit"
    )
    with pytest.raises(otp.SmokeTestError, match="unexpected provider response"):
        otp.check_cooldown(auth, challenge)
    auth.reset_password_for_email.side_effect = AuthApiError(
        "email limiter", 429, "over_email_send_rate_limit"
    )
    otp.check_cooldown(auth, challenge)


def test_declined_operator_confirmation_does_not_touch_local_services(monkeypatch):
    monkeypatch.setattr(otp.sys.stdin, "isatty", lambda: True)
    monkeypatch.setattr(otp.sys.stdout, "isatty", lambda: True)
    monkeypatch.setattr("builtins.input", lambda _: "cancel")
    check = Mock()
    monkeypatch.setattr(otp, "verify_ports", check)
    assert otp.main() == 2
    check.assert_not_called()
