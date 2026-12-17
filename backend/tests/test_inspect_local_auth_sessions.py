import json
import subprocess
import sys
import time
from collections.abc import Callable
from datetime import datetime
from unittest.mock import Mock
from uuid import UUID, uuid4

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from jwt.algorithms import ECAlgorithm

from scripts import inspect_local_auth_sessions as inspect
from scripts import smoke_local_supabase_auth as smoke

KEY = "sb_publishable_fixture"
KID = "fixture-key"
PASSWORD = "fixture-password-value"
REPLACEMENT = "fixture-replacement-value"
OTP = "012345"
STAMP = "2026-12-06T00:00:00Z"
AUTH_REQUIRED = (401, "AUTH_REQUIRED")
FORBIDDEN = (403, "FORBIDDEN")
UNAVAILABLE = (503, "SERVICE_UNAVAILABLE")
ADMITTED = (200, "ADMITTED")


def unexpected(*_args, **_kwargs):
    pytest.fail("Unexpected live I/O or prompt")


@pytest.fixture(autouse=True)
def no_real_io(monkeypatch):
    monkeypatch.setattr(subprocess, "run", unexpected)
    monkeypatch.setattr(httpx.HTTPTransport, "handle_request", unexpected)


@pytest.fixture
def signing_key():
    return ec.generate_private_key(ec.SECP256R1())


@pytest.fixture
def jwk(signing_key):
    return {
        **ECAlgorithm.to_jwk(signing_key.public_key(), as_dict=True),
        "kid": KID,
        "alg": "ES256",
        "use": "sig",
        "key_ops": ["verify"],
    }


@pytest.fixture
def token_data(signing_key, jwk):
    now = int(time.time()) - 2
    identity, session_id = uuid4(), uuid4()
    claims = {
        "iss": inspect.ISSUER,
        "aud": "authenticated",
        "sub": str(identity),
        "session_id": str(session_id),
        "role": "authenticated",
        "is_anonymous": False,
        "aal": "aal1",
        "iat": now,
        "exp": now + 3600,
        "amr": [{"method": "password", "timestamp": now}],
    }
    return signing_key, {KID: jwt.PyJWK.from_dict(jwk)}, identity, claims


def signed(signing_key, claims, *, kid=KID):
    return jwt.encode(claims, signing_key, algorithm="ES256", headers={"kid": kid})


@pytest.mark.parametrize("audience", ["authenticated", ["authenticated"]])
def test_verifies_password_origin(token_data, audience):
    key, keys, identity, claims = token_data
    token = signed(key, {**claims, "aud": audience})
    result = inspect.verify_token(token, keys, identity)
    assert result.eligible and result.aal == "aal1" and result.method == "password"


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("iss", "http://127.0.0.1:54321/auth/v1/"),
        ("aud", "anon"),
        ("aud", ["authenticated", "other"]),
        ("exp", 1),
        ("exp", "9999999999"),
        ("exp", None),
        ("iat", True),
        ("iat", 1.5),
        ("iat", 9999999999),
        ("nbf", 9999999999),
        ("nbf", True),
        ("sub", "not-a-uuid"),
        ("session_id", "invalid"),
        ("session_id", "00000000-0000-0000-0000-000000000000"),
        ("role", "service_role"),
        ("is_anonymous", True),
        ("is_anonymous", 0),
    ],
)
def test_rejects_invalid_registered_or_identity_claims(token_data, field, value):
    key, keys, identity, claims = token_data
    with pytest.raises(smoke.SmokeTestError):
        inspect.verify_token(signed(key, {**claims, field: value}), keys, identity)


def test_rejects_unsupported_alg_unknown_kid_wrong_signer_and_subject(token_data):
    key, keys, identity, claims = token_data
    attacks = (
        jwt.encode(claims, "x" * 32, algorithm="HS256", headers={"kid": KID}),
        signed(key, claims, kid="unknown"),
        signed(ec.generate_private_key(ec.SECP256R1()), claims),
        signed(key, {**claims, "sub": str(uuid4())}),
        jwt.encode(
            claims,
            key,
            algorithm="ES256",
            headers={"kid": KID, "jku": "https://example.invalid"},
        ),
        "malformed",
    )
    for token in attacks:
        with pytest.raises(smoke.SmokeTestError):
            inspect.verify_token(token, keys, identity)


@pytest.mark.parametrize(
    "amr",
    [
        None,
        [],
        {},
        "password",
        ["password"],
        [{"method": "password"}],
        [{"method": "password", "timestamp": True}],
        [{"method": "password", "timestamp": 2, "provider": "email"}],
        [{"method": "other", "timestamp": 2}],
        [{"method": "password", "timestamp": 2}, {"method": "otp", "timestamp": 3}],
    ],
)
def test_malformed_or_ambiguous_amr_remains_ineligible(token_data, amr):
    key, keys, identity, claims = token_data
    claims["amr"] = amr
    claims["user_metadata"] = {"amr": [{"method": "password", "timestamp": 1}]}
    result = inspect.verify_token(signed(key, claims), keys, identity)
    assert result.method is None and not result.eligible


def test_missing_amr_and_otp_are_distinct_ineligible_results(token_data):
    key, keys, identity, claims = token_data
    claims["amr"][0]["method"] = "otp"
    result = inspect.verify_token(signed(key, claims), keys, identity)
    assert result.method == "otp" and not result.eligible
    del claims["amr"]
    result = inspect.verify_token(signed(key, claims), keys, identity)
    assert result.method is None and not result.eligible


@pytest.mark.parametrize(
    "problem", ["curve", "private", "duplicate", "redirect", "bad-key"]
)
def test_local_jwks_rejects_invalid_inventory(jwk, problem):
    keys = [dict(jwk)]
    if problem == "curve":
        keys[0]["crv"] = "P-384"
    elif problem == "private":
        keys[0]["d"] = "do-not-print"
    elif problem == "duplicate":
        keys.append(dict(jwk))
    elif problem == "bad-key":
        keys[0]["x"] = "bad-key-data"

    def handler(request):
        assert str(request.url) == f"{smoke.API_URL}{inspect.JWKS_PATH}"
        if problem == "redirect":
            return httpx.Response(
                302, headers={"Location": "https://example.invalid/keys"}
            )
        return httpx.Response(200, json={"keys": keys})

    with (
        smoke.open_local_http(smoke.API_URL, KEY, httpx.MockTransport(handler)) as http,
        pytest.raises(smoke.SmokeTestError),
    ):
        inspect.read_jwks(http)


class Provider:
    def __init__(self, signing_key, jwk, fixture):
        self.key = signing_key
        self.jwk = jwk
        self.identity = inspect.FIXTURE_IDS[fixture] if fixture != "C" else uuid4()
        self.email = inspect.FIXTURE_EMAILS[fixture]
        self.now = int(time.time()) - 2
        self.calls = []
        self.logouts = []
        self.token_owner = {}
        self.refresh_owner = {}
        self.session_methods = {}
        self.live_ids = set()
        self.refresh_fault = None
        self.lookup_fault = None
        self.logout_fault = None
        self.revocation_fault = None
        self.signup_state = "missing"

    def user(self, *, confirmed=True):
        return {
            "id": str(self.identity),
            "email": self.email,
            "created_at": STAMP,
            "email_confirmed_at": STAMP if confirmed else None,
            "app_metadata": {},
            "user_metadata": {},
            "aud": "authenticated",
        }

    def issue(self, method, session_id=None, *, same_refresh=None):
        if session_id is None:
            session_id = uuid4()
            self.live_ids.add(session_id)
            self.session_methods[session_id] = method
        access = signed(
            self.key,
            {
                "iss": inspect.ISSUER,
                "aud": inspect.AUDIENCE,
                "sub": str(self.identity),
                "session_id": str(session_id),
                "role": "authenticated",
                "is_anonymous": False,
                "aal": "aal1",
                "iat": self.now,
                "exp": self.now + 3600,
                "amr": [{"method": method, "timestamp": self.now}],
            },
        )
        refresh = same_refresh or f"synthetic-refresh-{uuid4()}"
        self.token_owner[access] = session_id
        self.refresh_owner[refresh] = session_id
        return httpx.Response(
            200,
            json={
                "access_token": access,
                "refresh_token": refresh,
                "expires_in": 3600,
                "token_type": "bearer",
                "user": self.user(),
            },
        )

    def handle(self, request):
        smoke.require_local_request(request)
        path, method = request.url.path, request.method
        body = json.loads(request.content) if request.content else {}
        bearer = request.headers.get("authorization", "").removeprefix("Bearer ")
        if path == inspect.JWKS_PATH:
            return httpx.Response(200, json={"keys": [self.jwk]})
        if path.endswith("/health"):
            return httpx.Response(200, json={"name": "GoTrue", "version": "v2.199.0"})
        if path.endswith("/openid-configuration"):
            return httpx.Response(
                200,
                json={
                    "issuer": inspect.ISSUER,
                    "jwks_uri": f"{smoke.API_URL}{inspect.JWKS_PATH}",
                },
            )
        self.calls.append((method, path, request.url.params.get("grant_type")))
        assert request.headers["apikey"] == KEY
        if path.endswith("/token"):
            if request.url.params["grant_type"] == "password":
                assert body["email"] == self.email and body["password"] in (
                    PASSWORD,
                    REPLACEMENT,
                )
                return self.issue("password")
            old = body["refresh_token"]
            session_id = self.refresh_owner[old]
            if session_id not in self.live_ids:
                status, code = self.revocation_fault or (400, "refresh_token_not_found")
                return httpx.Response(
                    status, json={"error_code": code, "msg": PASSWORD}
                )
            if self.refresh_fault == "method":
                return self.issue("otp", session_id)
            if self.refresh_fault == "session":
                return self.issue("password")
            return self.issue(
                self.session_methods[session_id],
                session_id,
                same_refresh=old if self.refresh_fault == "rotation" else None,
            )
        if path.endswith("/signup"):
            assert self.signup_state == "missing" and body["email"] == self.email
            self.signup_state = "pending"
            return httpx.Response(200, json=self.user(confirmed=False))
        if path.endswith(("/recover", "/resend")):
            assert body["email"] == self.email
            return httpx.Response(200, json={})
        if path.endswith("/verify"):
            assert body["token"] == OTP and body["email"] == self.email
            if body["type"] == "signup":
                self.signup_state = "confirmed"
            else:
                assert body["type"] == "recovery"
            return self.issue("otp")
        session_id = self.token_owner[bearer]
        if path.endswith("/logout"):
            assert request.url.params["scope"] == "local"
            if self.logout_fault:
                return httpx.Response(self.logout_fault, json={"msg": bearer})
            self.live_ids.remove(session_id)
            self.logouts.append(session_id)
            return httpx.Response(204)
        assert path.endswith("/user")
        if method == "PUT":
            assert body == {"password": REPLACEMENT}
            assert self.session_methods[session_id] == "otp"
            self.live_ids.intersection_update({session_id})
        if self.lookup_fault == "network":
            raise httpx.ConnectError(bearer, request=request)
        if self.lookup_fault == "outage":
            return httpx.Response(503, json={"msg": bearer})
        if session_id not in self.live_ids:
            return httpx.Response(
                403, json={"error_code": "session_not_found", "msg": bearer}
            )
        return httpx.Response(200, json=self.user())


@pytest.fixture
def run(monkeypatch, signing_key, jwk):
    monkeypatch.setattr(inspect, "read_cli_key", lambda: KEY)
    monkeypatch.setattr(inspect, "check_auth_configuration", lambda: None)
    monkeypatch.setattr(inspect, "check_apis", lambda *_: None)
    monkeypatch.setattr(
        inspect, "read_local_database_json", lambda *_: {"version": "17.12"}
    )
    monkeypatch.setattr(inspect, "read_hidden", lambda _: PASSWORD)
    monkeypatch.setattr(inspect, "read_password", lambda _: REPLACEMENT)
    monkeypatch.setattr(inspect, "read_code", lambda _: OTP)

    def setup(mode, fixture="A", *, signup_state=None):
        monkeypatch.setattr(sys.stdin, "isatty", lambda: True)
        monkeypatch.setattr(sys.stdout, "isatty", lambda: True)
        provider = Provider(signing_key, jwk, fixture)
        provider.signup_state = signup_state or "missing"

        def status(email):
            assert email == provider.email
            state = provider.signup_state if mode == "signup" else "confirmed"
            return state, None if state == "missing" else str(provider.identity)

        monkeypatch.setattr(inspect, "fixture_signup_status", status)
        answers = iter([f"RUN {mode} {fixture}", "RESEND"])
        monkeypatch.setattr("builtins.input", lambda _: next(answers))
        args = [mode] if mode == "check" else [mode, "--fixture", fixture]
        return provider, lambda: inspect.main(
            args, transport=httpx.MockTransport(provider.handle)
        )

    return setup


@pytest.mark.parametrize(
    ("mode", "fixture", "session_count", "logout_count"),
    [
        ("check", "A", 0, 0),
        ("password", "A", 1, 1),
        ("recovery", "B", 1, 1),
        ("signup", "C", 1, 1),
        ("signout", "A", 1, 1),
        ("parallel", "A", 2, 2),
        ("recovery-update", "C", 3, 2),
    ],
)
def test_lifecycle_scenarios(run, capsys, mode, fixture, session_count, logout_count):
    provider, execute = run(mode, fixture)
    assert execute() == 0
    assert len(provider.session_methods) == session_count
    assert len(provider.logouts) == logout_count and not provider.live_ids
    operations = [path for _, path, _ in provider.calls]
    if mode == "recovery-update":
        assert ("PUT", "/auth/v1/user", None) in provider.calls
    if mode in ("signout", "parallel", "recovery-update"):
        assert "rejected the revoked session" in capsys.readouterr().out
    elif mode in ("signup", "password", "recovery"):
        assert "same session and AMR, credential rotated" in capsys.readouterr().out
    else:
        assert not operations


@pytest.mark.parametrize("fault", ["rotation", "session", "method"])
def test_refresh_fails_closed_and_cleans_up(run, capsys, fault):
    provider, execute = run("password")
    provider.refresh_fault = fault
    assert execute() == 1
    assert not provider.live_ids
    output = capsys.readouterr()
    assert (
        "did not rotate" if fault == "rotation" else "Refresh changed"
    ) in output.out
    assert all(token not in output.out + output.err for token in provider.token_owner)
    assert all(token not in output.out + output.err for token in provider.refresh_owner)


@pytest.mark.parametrize(
    ("fault", "message"),
    [("network", "transport failure"), ("outage", "Provider outage")],
)
def test_provider_failure_does_not_count_as_revocation(run, capsys, fault, message):
    provider, execute = run("password")
    provider.lookup_fault = fault
    assert execute() == 1 and not provider.live_ids
    output = capsys.readouterr()
    assert message in output.out and "rejected the revoked session" not in output.out
    assert all(token not in output.out + output.err for token in provider.token_owner)


def test_logout_requires_provider_acknowledgment(run, capsys):
    provider, execute = run("signout")
    provider.logout_fault = 503
    assert execute() == 1
    output = capsys.readouterr()
    assert "cleanup was not confirmed" in output.out
    assert "acknowledged local-scope sign-out" not in output.out
    assert all(token not in output.out + output.err for token in provider.token_owner)


@pytest.mark.parametrize(
    ("status", "code", "message"),
    [
        (400, "validation_failed", "did not confirm session revocation"),
        (503, None, "Provider outage"),
    ],
)
def test_logout_acknowledgment_alone_does_not_prove_revocation(
    run, capsys, status, code, message
):
    provider, execute = run("signout")
    provider.revocation_fault = (status, code)
    assert execute() == 1 and not provider.live_ids
    output = capsys.readouterr()
    assert "acknowledged local-scope sign-out" in output.out
    assert message in output.out and "rejected the revoked session" not in output.out
    assert PASSWORD not in output.out + output.err


@pytest.mark.parametrize("state", ["pending", "confirmed"])
def test_signup_retry_never_creates_a_duplicate(run, state):
    provider, execute = run("signup", "C", signup_state=state)
    assert execute() == (0 if state == "pending" else 1)
    paths = [path for _, path, _ in provider.calls]
    assert "/auth/v1/signup" not in paths
    assert ("/auth/v1/resend" in paths) == (state == "pending")


def test_live_confirmation_precedes_all_io(monkeypatch):
    monkeypatch.setattr(sys.stdin, "isatty", lambda: True)
    monkeypatch.setattr(sys.stdout, "isatty", lambda: True)
    monkeypatch.setattr("builtins.input", lambda _: "RUN")
    monkeypatch.setattr(inspect, "read_cli_key", unexpected)
    assert inspect.main(["password", "--fixture", "A"]) == 2
    with pytest.raises(SystemExit, match="2"):
        inspect.main(["recovery-update", "--fixture", "A"])


def evaluate_test_request(
    authorization: list[str],
    http: httpx.Client,
    keys: dict[str, jwt.PyJWK],
    subject: UUID,
    authorize_operation: Callable[[UUID], bool],
    acquire_profiles: Callable[[UUID], object],
) -> tuple[int, str]:
    """Exercise the ADR ordering in tests only, without an application route."""
    if len(authorization) != 1:
        return AUTH_REQUIRED
    parts = authorization[0].split()
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return AUTH_REQUIRED
    bearer = parts[1]
    try:
        evidence = inspect.verify_token(bearer, keys, subject)
    except smoke.SmokeTestError:
        return AUTH_REQUIRED
    if not evidence.eligible:
        return FORBIDDEN

    try:
        response = http.get(
            "/auth/v1/user",
            headers={"apikey": KEY, "Authorization": f"Bearer {bearer}"},
        )
        if response.status_code not in (200, 403):
            return UNAVAILABLE
        body = smoke.response_object(response)
        if response.status_code == 403:
            if body.get("error_code") in (
                "session_not_found",
                "user_not_found",
                "bad_jwt",
            ):
                return AUTH_REQUIRED
            return UNAVAILABLE
    except (httpx.HTTPError, smoke.SmokeTestError):
        return UNAVAILABLE

    try:
        user_id = inspect.required_uuid(body.get("id"))
        session_id = (
            inspect.required_uuid(body["session_id"])
            if "session_id" in body
            else evidence.session_id
        )
    except smoke.SmokeTestError:
        return UNAVAILABLE
    if user_id != subject or session_id != evidence.session_id:
        return AUTH_REQUIRED

    if "email_confirmed_at" not in body:
        return UNAVAILABLE
    confirmed = body["email_confirmed_at"]
    if confirmed is None:
        return FORBIDDEN
    if (
        not isinstance(confirmed, str)
        or not isinstance(body.get("email"), str)
        or not body["email"]
    ):
        return UNAVAILABLE
    try:
        if datetime.fromisoformat(confirmed.replace("Z", "+00:00")).utcoffset() is None:
            return UNAVAILABLE
    except ValueError:
        return UNAVAILABLE

    if not authorize_operation(subject):
        return FORBIDDEN
    acquire_profiles(subject)
    return ADMITTED


@pytest.fixture
def admission_request(token_data):
    key, keys, subject, claims = token_data
    token = signed(key, claims)
    current_user = {
        "id": str(subject),
        "email": "artisan@example.test",
        "email_confirmed_at": STAMP,
    }
    provider = Mock(name="provider")
    provider.return_value = httpx.Response(200, json=current_user)
    authorize = Mock(name="authorize_operation", return_value=True)
    acquire = Mock(name="acquire_profile_connection")
    events = Mock()
    events.attach_mock(provider, "provider")
    events.attach_mock(authorize, "authorize")
    events.attach_mock(acquire, "acquire")

    def handler(request):
        assert request.method == "GET"
        assert str(request.url) == f"{inspect.ISSUER}/user"
        assert request.headers["apikey"] == KEY and not request.content
        return provider(request.headers["authorization"])

    def request(bearer=token, *, headers=None):
        authorization = [f"Bearer {bearer}"] if headers is None else headers
        with smoke.open_local_http(
            smoke.API_URL, KEY, httpx.MockTransport(handler)
        ) as http:
            return evaluate_test_request(
                authorization, http, keys, subject, authorize, acquire
            )

    return request, token, current_user, events


@pytest.mark.parametrize(
    "headers", [[], ["Bearer"], ["Basic value"], ["Bearer one", "Bearer two"]]
)
def test_admission_requires_one_bearer(admission_request, headers):
    request, _, _, events = admission_request
    assert request(headers=headers) == AUTH_REQUIRED
    assert events.mock_calls == []


@pytest.mark.parametrize(
    "case",
    [
        "malformed",
        "expired",
        "signature",
        "unknown-key",
        "issuer",
        "audience",
        "subject",
        "session",
    ],
)
def test_invalid_bearer_never_reaches_provider_or_profiles(
    admission_request, token_data, case
):
    request, _, _, events = admission_request
    key, _, _, claims = token_data
    changes = {
        "expired": {"iat": 1, "exp": 2},
        "issuer": {"iss": "https://example.invalid/auth/v1"},
        "audience": {"aud": ["authenticated", "other"]},
        "subject": {"sub": str(uuid4())},
        "session": {"session_id": "invalid"},
    }
    if case == "signature":
        key = ec.generate_private_key(ec.SECP256R1())
    token = (
        "unparseable"
        if case == "malformed"
        else signed(
            key,
            {**claims, **changes.get(case, {})},
            kid="unknown" if case == "unknown-key" else KID,
        )
    )
    assert request(token) == AUTH_REQUIRED
    assert events.mock_calls == []


@pytest.mark.parametrize(
    "case",
    [
        "missing",
        "empty",
        "otp",
        "malformed",
        "unknown",
        "mixed",
        "duplicate",
        "extra-key",
        "bool-timestamp",
        "future-timestamp",
        "string-timestamp",
    ],
)
def test_ineligible_signed_amr_never_reaches_provider_or_profiles(
    admission_request, token_data, case
):
    request, _, _, events = admission_request
    key, _, _, claims = token_data
    password = claims["amr"][0]
    otp = {**password, "method": "otp"}
    cases = {
        "empty": [],
        "otp": [otp],
        "malformed": {"method": "password"},
        "unknown": [{**password, "method": "passkey"}],
        "mixed": [password, otp],
        "duplicate": [password, password],
        "extra-key": [{**password, "provider": "email"}],
        "bool-timestamp": [{**password, "timestamp": True}],
        "future-timestamp": [{**password, "timestamp": claims["iat"] + 1}],
        "string-timestamp": [{**password, "timestamp": str(claims["iat"])}],
    }
    claims = {
        **claims,
        "user_metadata": {"amr": [password]},
        "app_metadata": {"provider": "email"},
    }
    if case == "missing":
        del claims["amr"]
    else:
        claims["amr"] = cases[case]
    assert request(signed(key, claims)) == FORBIDDEN
    assert events.mock_calls == []


@pytest.mark.parametrize(
    ("case", "expected"),
    [
        ("revoked", AUTH_REQUIRED),
        ("deleted-user", AUTH_REQUIRED),
        ("different-user", AUTH_REQUIRED),
        ("different-session", AUTH_REQUIRED),
        ("unconfirmed", FORBIDDEN),
        ("timeout", UNAVAILABLE),
        ("network", UNAVAILABLE),
        ("outage", UNAVAILABLE),
        ("throttled", UNAVAILABLE),
        ("generic-forbidden", UNAVAILABLE),
        ("redirect", UNAVAILABLE),
        ("invalid-json", UNAVAILABLE),
        ("non-object", UNAVAILABLE),
        ("missing-user", UNAVAILABLE),
        ("invalid-user", UNAVAILABLE),
        ("invalid-session", UNAVAILABLE),
        ("missing-confirmation", UNAVAILABLE),
        ("malformed-confirmation", UNAVAILABLE),
        ("missing-email", UNAVAILABLE),
    ],
)
def test_provider_failure_classification_stops_before_profiles(
    admission_request, case, expected
):
    request, token, user, events = admission_request
    diagnostic = {"message": token}
    responses = {
        "revoked": httpx.Response(
            403, json={**diagnostic, "error_code": "session_not_found"}
        ),
        "deleted-user": httpx.Response(
            403, json={**diagnostic, "error_code": "user_not_found"}
        ),
        "outage": httpx.Response(503, json=diagnostic),
        "throttled": httpx.Response(429, json=diagnostic),
        "generic-forbidden": httpx.Response(403, json=diagnostic),
        "redirect": httpx.Response(
            302, headers={"location": "https://example.invalid"}
        ),
        "invalid-json": httpx.Response(200, text=token),
        "non-object": httpx.Response(200, json=[token]),
    }
    changes = {
        "different-user": {"id": str(uuid4())},
        "different-session": {"session_id": str(uuid4())},
        "unconfirmed": {"email_confirmed_at": None},
        "invalid-user": {"id": token},
        "invalid-session": {"session_id": None},
        "malformed-confirmation": {"email_confirmed_at": token},
    }
    if case in ("timeout", "network"):
        failure = httpx.ReadTimeout if case == "timeout" else httpx.ConnectError
        events.provider.side_effect = failure(token)
    elif case in responses:
        events.provider.return_value = responses[case]
    else:
        payload = {**user, **changes.get(case, {})}
        field = {
            "missing-user": "id",
            "missing-confirmation": "email_confirmed_at",
            "missing-email": "email",
        }.get(case)
        if field:
            del payload[field]
        events.provider.return_value = httpx.Response(200, json=payload)

    result = request()
    assert result == expected and token not in str(result)
    events.provider.assert_called_once_with(f"Bearer {token}")
    events.authorize.assert_not_called()
    events.acquire.assert_not_called()


@pytest.mark.parametrize("latest_status", [200, 403, 503])
def test_independent_requests_never_reuse_positive_liveness(
    admission_request, token_data, latest_status
):
    request, token, user, events = admission_request
    _, _, subject, _ = token_data
    assert request() == ADMITTED
    assert [event[0] for event in events.mock_calls] == [
        "provider",
        "authorize",
        "acquire",
    ]
    events.acquire.assert_called_once_with(subject)
    events.provider.return_value = httpx.Response(
        latest_status,
        json=user if latest_status == 200 else {"error_code": "session_not_found"},
    )
    assert (
        request()
        == {200: ADMITTED, 403: AUTH_REQUIRED, 503: UNAVAILABLE}[latest_status]
    )
    assert [call.args for call in events.provider.call_args_list] == [
        (f"Bearer {token}",)
    ] * 2
    assert events.acquire.call_count == (2 if latest_status == 200 else 1)


def test_refreshed_request_checks_the_new_exact_bearer(admission_request, token_data):
    request, initial, user, events = admission_request
    key, _, subject, claims = token_data
    refreshed = signed(
        key, {**claims, "iat": claims["iat"] + 1, "exp": claims["exp"] + 1}
    )
    assert initial != refreshed
    assert request() == ADMITTED
    events.provider.return_value = httpx.Response(
        200, json={**user, "session_id": claims["session_id"]}
    )
    assert request(refreshed) == ADMITTED
    assert [call.args for call in events.provider.call_args_list] == [
        (f"Bearer {initial}",),
        (f"Bearer {refreshed}",),
    ]
    assert [call.args for call in events.acquire.call_args_list] == [
        (subject,),
        (subject,),
    ]


def test_active_session_does_not_admit_a_revoked_peer_for_the_same_user(
    admission_request, token_data
):
    request, active, user, events = admission_request
    key, _, _, claims = token_data
    revoked = signed(key, {**claims, "session_id": str(uuid4())})

    def lookup(authorization):
        if authorization == f"Bearer {active}":
            return httpx.Response(200, json=user)
        assert authorization == f"Bearer {revoked}"
        return httpx.Response(403, json={"error_code": "session_not_found"})

    events.provider.side_effect = lookup
    assert request(active) == ADMITTED
    assert request(revoked) == AUTH_REQUIRED
    assert request(active) == ADMITTED
    assert [call.args for call in events.provider.call_args_list] == [
        (f"Bearer {active}",),
        (f"Bearer {revoked}",),
        (f"Bearer {active}",),
    ]
    assert events.authorize.call_count == events.acquire.call_count == 2


def test_ordinary_session_still_requires_operation_authorization(
    admission_request, token_data
):
    request, token, _, events = admission_request
    _, _, subject, _ = token_data
    events.authorize.return_value = False
    assert request() == FORBIDDEN
    assert [event[0] for event in events.mock_calls] == ["provider", "authorize"]
    events.provider.assert_called_once_with(f"Bearer {token}")
    events.authorize.assert_called_once_with(subject)
    events.acquire.assert_not_called()
