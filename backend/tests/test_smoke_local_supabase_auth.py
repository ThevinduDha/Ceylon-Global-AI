import json
import logging
import subprocess
import sys
from collections import deque
from pathlib import Path
from uuid import UUID

import httpx
import pytest
from supabase_auth import SyncMemoryStorage

from scripts import smoke_local_supabase_auth as smoke

PUBLISHABLE = "sb_publishable_fixture"
ORIGINAL = "synthetic initial password"
REPLACEMENT = "synthetic replacement password"
TEST_UUID = UUID(int=42)
EMAIL = f"artisan-{TEST_UUID.hex}@example.test"
USER_ID = str(TEST_UUID)
STAMP = "2026-12-06T00:00:00Z"
SETTINGS = {
    "external": {"email": True},
    "disable_signup": False,
    "mailer_autoconfirm": False,
}


@pytest.fixture(autouse=True)
def block_real_io(monkeypatch):
    def unexpected(*_args, **_kwargs):
        pytest.fail("Unit tests must mock HTTP requests and subprocesses")

    monkeypatch.setattr(httpx.HTTPTransport, "handle_request", unexpected)
    monkeypatch.setattr(subprocess, "run", unexpected)


def terminal(monkeypatch, *args):
    monkeypatch.setattr(sys, "argv", ["smoke_local_supabase_auth", *args])
    monkeypatch.setattr(sys.stdin, "isatty", lambda: True)
    monkeypatch.setattr(sys.stdout, "isatty", lambda: True)


def unexpected(*_args, **_kwargs):
    pytest.fail("Unexpected prompt or request")


@pytest.mark.parametrize(
    "url",
    [
        "https://project.supabase.co",
        "http://192.0.2.10:54321",
        "http://localhost:54321",
        "http://[::1]:54321",
        "http://127.0.0.1:54322",
        "http://127.0.0.1:54321@project.example",
        "http://user@127.0.0.1:54321",
        "http://127.0.0.1:54321/auth/v1",
    ],
)
def test_other_origins_and_paths_are_rejected(url):
    with (
        pytest.raises(smoke.SmokeTestError, match="approved local"),
        smoke.open_local_http(url, PUBLISHABLE, httpx.MockTransport(unexpected)),
    ):
        pytest.fail("Unexpected HTTP client")


@pytest.mark.parametrize("key", ["", "sb_secret_fixture", "legacy.role.jwt"])
def test_requires_modern_publishable_input(key):
    with (
        pytest.raises(smoke.SmokeTestError, match="publishable key"),
        smoke.open_local_http(smoke.API_URL, key, httpx.MockTransport(unexpected)),
    ):
        pytest.fail("Unexpected HTTP client")


def test_request_cannot_leave_the_approved_gateway():
    with (
        smoke.open_local_http(
            smoke.API_URL, PUBLISHABLE, httpx.MockTransport(unexpected)
        ) as client,
        pytest.raises(smoke.SmokeTestError, match="outside the approved"),
    ):
        client.get("https://project.supabase.co/auth/v1/settings")


def test_sdk_does_not_follow_redirects():
    requests = []

    def redirected(request):
        requests.append(str(request.url))
        return httpx.Response(
            307, headers={"location": "https://project.supabase.co/auth/v1/signup"}
        )

    with (
        smoke.open_auth(
            smoke.API_URL, PUBLISHABLE, httpx.MockTransport(redirected)
        ) as auth,
        pytest.raises(smoke.SmokeTestError, match="unexpected redirect"),
    ):
        auth.sign_up({"email": EMAIL, "password": ORIGINAL})
    assert requests == [f"{smoke.API_URL}/auth/v1/signup"]


@pytest.mark.parametrize("args", [(), ("--check", "--live"), ("--live",)])
def test_cli_requires_a_single_mode_and_interactive_terminal(monkeypatch, args):
    terminal(monkeypatch, *args)
    if args == ("--live",):
        monkeypatch.setattr(sys.stdin, "isatty", lambda: False)
    monkeypatch.setattr("builtins.input", unexpected)
    monkeypatch.setattr(smoke, "read_hidden", unexpected)
    assert smoke.main(transport=httpx.MockTransport(unexpected)) == 2


@pytest.mark.parametrize("key_mode", [(), ("--cli-key",)])
def test_live_confirmation_precedes_key_retrieval_and_requests(monkeypatch, key_mode):
    terminal(monkeypatch, "--live", *key_mode)
    monkeypatch.setattr("builtins.input", lambda _: "run")
    monkeypatch.setattr(smoke, "read_hidden", unexpected)
    assert smoke.main(transport=httpx.MockTransport(unexpected)) == 2


def test_no_hosted_credential_fallback(monkeypatch, capsys):
    terminal(monkeypatch, "--check")
    monkeypatch.setenv("SUPABASE_URL", "https://project.supabase.co")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_hosted_fixture")
    monkeypatch.setattr(smoke, "read_hidden", lambda _: "")
    assert smoke.main(transport=httpx.MockTransport(unexpected)) == 1
    assert "local Supabase CLI" in capsys.readouterr().out


@pytest.fixture
def cli_responses(monkeypatch):
    root = Path(smoke.__file__).resolve().parents[2]
    labels = {
        "com.supabase.cli.project": "Ceylon-Global-AI",
        "com.supabase.cli.workdir": str(root),
    }
    status = {
        "API_URL": smoke.API_URL,
        "PUBLISHABLE_KEY": PUBLISHABLE,
        "SECRET_KEY": "synthetic private status field",
        "SERVICE_ROLE_KEY": "synthetic privileged status field",
    }
    commands = []

    def run(command, **kwargs):
        assert kwargs["cwd"] == root
        assert kwargs["capture_output"] is True
        assert kwargs["stdin"] == subprocess.DEVNULL
        assert not any(name.upper().startswith("SUPABASE_") for name in kwargs["env"])
        commands.append(command)
        if command[0] == "docker":
            assert command[1:3] == ["container", "inspect"]
            assert command[-1] == "supabase_kong_Ceylon-Global-AI"
            body = labels
        else:
            assert command == [
                "npx.cmd" if sys.platform == "win32" else "npx",
                "--offline",
                "--no-install",
                "supabase@3.5.0",
                "status",
                "--workdir",
                ".",
                "-o",
                "json",
            ]
            body = status
        return subprocess.CompletedProcess(command, 0, json.dumps(body).encode(), b"")

    monkeypatch.setattr(subprocess, "run", run)
    return labels, status, commands


def test_cli_key_source_runs_complete_read_only_check(
    monkeypatch, capsys, cli_responses
):
    terminal(monkeypatch, "--check", "--cli-key")
    monkeypatch.setattr(sys.stdin, "isatty", lambda: False)
    monkeypatch.setattr(smoke, "read_hidden", unexpected)
    monkeypatch.setenv("SUPABASE_WORKDIR", "elsewhere")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "unused hosted fixture")
    _, status, commands = cli_responses
    transport, pending = mocked_requests(probe_steps())
    assert smoke.main(transport=transport) == 0
    assert not pending
    assert len(commands) == 2
    captured = capsys.readouterr()
    assert "REST reached PostgREST" in captured.out
    for field in ("PUBLISHABLE_KEY", "SECRET_KEY", "SERVICE_ROLE_KEY"):
        assert status[field] not in captured.out + captured.err


def test_cli_key_that_does_not_match_gateway_stops_live_preflight(
    monkeypatch, capsys, cli_responses
):
    terminal(monkeypatch, "--live", "--cli-key")
    monkeypatch.setattr("builtins.input", lambda _: "RUN")
    monkeypatch.setattr(smoke, "read_hidden", unexpected)
    _, status, _ = cli_responses
    key = PUBLISHABLE + "_different"
    status["PUBLISHABLE_KEY"] = key
    steps = probe_steps()[:5]
    steps[2] = ("GET", "/auth/v1/settings", key, None, 200, SETTINGS)
    steps[4] = (
        "GET",
        "/auth/v1/user",
        key,
        None,
        401,
        {"error_code": "no_authorization"},
    )
    transport, pending = mocked_requests(steps)
    assert smoke.main(transport=transport) == 1
    assert not pending
    output = capsys.readouterr().out
    assert "HTTP 401 (no_authorization)" in output
    assert key not in output


@pytest.mark.parametrize(
    "field", ["com.supabase.cli.project", "com.supabase.cli.workdir"]
)
def test_cli_rejects_incorrect_project_context(cli_responses, field):
    labels, _, commands = cli_responses
    labels[field] = "other-project"
    with pytest.raises(smoke.SmokeTestError, match="does not belong"):
        smoke.read_cli_key()
    assert len(commands) == 1


@pytest.mark.parametrize(
    ("field", "value", "message"),
    [
        ("API_URL", "https://hosted.example", "approved API URL"),
        ("API_URL", "http://192.0.2.10:54321", "approved API URL"),
        ("API_URL", "http://localhost:54321", "approved API URL"),
        ("PUBLISHABLE_KEY", None, "valid publishable key"),
        ("PUBLISHABLE_KEY", "sb_secret_fixture", "valid publishable key"),
        ("PUBLISHABLE_KEY", "sb_publishable_fixture extra", "valid publishable key"),
    ],
)
def test_cli_rejects_invalid_status_fields(cli_responses, field, value, message):
    _, status, _ = cli_responses
    if value is None:
        status.pop(field)
    else:
        status[field] = value
    with pytest.raises(smoke.SmokeTestError, match=message):
        smoke.read_cli_key()


@pytest.mark.parametrize(
    ("outcome", "message"),
    [
        ("nonzero", "status failed"),
        ("timeout", "status failed"),
        ("missing executable", "status failed"),
        ("malformed JSON", "status returned unexpected output"),
        ("JSON array", "status returned unexpected output"),
    ],
)
def test_cli_failure_is_sanitized_without_fallback(
    monkeypatch, capsys, cli_responses, outcome, message
):
    terminal(monkeypatch, "--check", "--cli-key")
    monkeypatch.setattr(smoke, "read_hidden", unexpected)
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "unused hosted fixture")
    mocked_run = subprocess.run
    sensitive = b"synthetic sensitive CLI diagnostic"

    def run(command, **kwargs):
        if command[0] == "docker":
            return mocked_run(command, **kwargs)
        if outcome == "missing executable":
            raise FileNotFoundError(sensitive)
        if outcome == "timeout":
            raise subprocess.TimeoutExpired(command, 30, output=sensitive)
        if outcome == "nonzero":
            return subprocess.CompletedProcess(command, 1, sensitive, sensitive)
        output = b'["' + sensitive + b'"]' if outcome == "JSON array" else sensitive
        return subprocess.CompletedProcess(command, 0, output, sensitive)

    monkeypatch.setattr(subprocess, "run", run)
    assert smoke.main(transport=httpx.MockTransport(unexpected)) == 1
    captured = capsys.readouterr()
    assert message in captured.out
    assert sensitive.decode() not in captured.out + captured.err


def probe_steps():
    return [
        ("GET", "/auth/v1/health", None, None, 200, {"name": "GoTrue"}),
        ("GET", "/auth/v1/settings", None, None, 200, SETTINGS),
        ("GET", "/auth/v1/settings", PUBLISHABLE, None, 200, SETTINGS),
        ("GET", "/auth/v1/user", None, None, 401, {"error_code": "no_authorization"}),
        ("GET", "/auth/v1/user", PUBLISHABLE, None, 403, {"error_code": "bad_jwt"}),
        ("GET", smoke.REST_PROBE, None, None, 404, {"code": "PGRST205"}),
        ("GET", smoke.REST_PROBE, PUBLISHABLE, None, 404, {"code": "PGRST205"}),
    ]


def mocked_requests(steps):
    pending = deque(steps)

    def handler(request):
        method, route, key, authorization, status, body = pending.popleft()
        assert request.method == method
        assert request.url.scheme == "http"
        assert request.url.host == "127.0.0.1"
        assert request.url.port == 54321
        assert request.url.path == route
        assert request.headers.get("apikey") == key
        assert request.headers.get("authorization") == authorization
        if route == smoke.REST_PROBE:
            assert request.url.params["limit"] == "0"
        if route.endswith("/logout"):
            assert request.url.params["scope"] == "local"
        if isinstance(body, tuple):
            expected_payload, body = body
            sent = json.loads(request.content)
            assert {
                field: sent[field] for field in expected_payload
            } == expected_payload
        return httpx.Response(status, json=body)

    return httpx.MockTransport(handler), pending


def test_check_mode_only_runs_read_only_probes(monkeypatch, capsys):
    terminal(monkeypatch, "--check")
    monkeypatch.setattr("builtins.input", unexpected)
    inputs = iter([f"\t{PUBLISHABLE} \r\n"])
    monkeypatch.setattr(smoke, "read_hidden", lambda _: next(inputs))
    transport, pending = mocked_requests(probe_steps())
    assert smoke.main(transport=transport) == 0
    assert not pending
    output = capsys.readouterr().out
    assert "REST reached PostgREST" in output
    assert PUBLISHABLE not in output


@pytest.mark.parametrize(
    ("index", "status", "body", "message"),
    [
        (0, 502, {}, "Auth health returned HTTP 502"),
        (1, 200, {**SETTINGS, "external": {"email": False}}, "email signup"),
        (
            4,
            401,
            {"error_code": "no_authorization"},
            "publishable key from this local CLI stack",
        ),
        (
            4,
            401,
            {"message": "gateway denied request"},
            "API key only returned HTTP 401",
        ),
        (4, 403, {"error_code": "other_denial"}, "reject the anonymous bearer"),
        (4, 200, {"id": "unexpected-user"}, "API key only returned HTTP 200"),
        (5, 404, {"message": "generic gateway 404"}, "missing-relation response"),
    ],
)
def test_probes_fail_closed(index, status, body, message):
    steps = probe_steps()[: index + 1]
    steps[-1] = (*steps[-1][:4], status, body)
    transport, pending = mocked_requests(steps)
    with pytest.raises(smoke.SmokeTestError, match=message):
        smoke.check_apis(smoke.API_URL, PUBLISHABLE, transport)
    assert not pending


def user(*, confirmed=False, user_id=USER_ID, email=EMAIL):
    return {
        "id": user_id,
        "email": email,
        "created_at": STAMP,
        "email_confirmed_at": STAMP if confirmed else None,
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
                "created_at": STAMP,
            }
        ],
    }


def session(label, *, user_id=USER_ID, email=EMAIL):
    return {
        "access_token": f"{label}-access",
        "refresh_token": f"{label}-refresh",
        "expires_in": 3600,
        "token_type": "bearer",
        "user": user(confirmed=True, user_id=user_id, email=email),
    }


def auth_step(method, route, status, body, *, token=PUBLISHABLE):
    return method, f"/auth/v1/{route}", PUBLISHABLE, f"Bearer {token}", status, body


def logout(label):
    return auth_step("POST", "logout", 204, None, token=f"{label}-access")


def signup_steps():
    original = {"email": EMAIL, "password": ORIGINAL}
    return [
        auth_step("POST", "signup", 200, (original, user())),
        auth_step(
            "POST", "token", 400, (original, {"error_code": "email_not_confirmed"})
        ),
        auth_step(
            "POST",
            "verify",
            200,
            ({"email": EMAIL, "token": "012345", "type": "signup"}, session("signup")),
        ),
        logout("signup"),
        auth_step("POST", "token", 200, (original, session("initial"))),
        logout("initial"),
    ]


def recovery_steps(*, user_id=USER_ID):
    return [
        auth_step("POST", "recover", 200, ({"email": EMAIL}, {})),
        auth_step(
            "POST",
            "verify",
            200,
            (
                {"email": EMAIL, "token": "654321", "type": "recovery"},
                session("recovery", user_id=user_id),
            ),
        ),
    ]


def live_terminal(monkeypatch):
    terminal(monkeypatch, "--live")
    monkeypatch.setattr("builtins.input", lambda _: "RUN")
    monkeypatch.setattr(smoke, "uuid4", lambda: TEST_UUID)
    inputs = iter(
        [PUBLISHABLE, ORIGINAL, ORIGINAL, REPLACEMENT, REPLACEMENT, "012345", "654321"]
    )
    monkeypatch.setattr(smoke, "read_hidden", lambda _: next(inputs))


def test_live_uses_three_separate_in_memory_sdk_clients(monkeypatch, capsys):
    live_terminal(monkeypatch)
    real_create_client = smoke.create_client
    clients = []

    def capture_client(url, key, *, options):
        assert url == smoke.API_URL
        assert key == PUBLISHABLE
        assert options.persist_session is False
        assert options.auto_refresh_token is False
        assert type(options.storage) is SyncMemoryStorage
        assert options.httpx_client.follow_redirects is False
        assert options.httpx_client.trust_env is False
        assert all(existing.httpx_client.is_closed for existing in clients)
        clients.append(options)
        return real_create_client(url, key, options=options)

    monkeypatch.setattr(smoke, "create_client", capture_client)
    transport, pending = mocked_requests(
        [
            *probe_steps(),
            *signup_steps(),
            *recovery_steps(),
            auth_step(
                "PUT",
                "user",
                200,
                ({"password": REPLACEMENT}, user(confirmed=True)),
                token="recovery-access",
            ),
            logout("recovery"),
            auth_step(
                "POST",
                "token",
                200,
                ({"email": EMAIL, "password": REPLACEMENT}, session("fresh")),
            ),
            logout("fresh"),
        ]
    )
    assert smoke.main(transport=transport) == 0
    assert not pending
    assert len(clients) == len({id(options.storage) for options in clients}) == 3
    assert all(options.httpx_client.is_closed for options in clients)
    output = capsys.readouterr().out
    assert "fresh replacement-password login" in output
    for value in (
        EMAIL,
        PUBLISHABLE,
        ORIGINAL,
        REPLACEMENT,
        "012345",
        "654321",
        "recovery-access",
        "recovery-refresh",
    ):
        assert value not in output


def test_recovery_session_must_match_the_signup_user(monkeypatch, capsys):
    live_terminal(monkeypatch)
    transport, pending = mocked_requests(
        [
            *probe_steps(),
            *signup_steps(),
            *recovery_steps(user_id="unexpected-user"),
            logout("recovery"),
        ]
    )
    assert smoke.main(transport=transport) == 1
    assert not pending
    assert "expected session" in capsys.readouterr().out


def test_failed_password_update_signs_out_and_sanitizes_errors(
    monkeypatch, capsys, caplog
):
    live_terminal(monkeypatch)
    sensitive = f"{PUBLISHABLE} {ORIGINAL} 654321 recovery-access recovery-refresh"
    transport, pending = mocked_requests(
        [
            *probe_steps(),
            *signup_steps(),
            *recovery_steps(),
            auth_step(
                "PUT",
                "user",
                422,
                {"error_code": "reauthentication_needed", "msg": sensitive},
                token="recovery-access",
            ),
            logout("recovery"),
        ]
    )
    logging_level = logging.root.manager.disable
    assert smoke.main(transport=transport) == 1
    assert not pending
    captured = capsys.readouterr()
    assert "requires reauthentication" in captured.out
    assert sensitive not in captured.out + captured.err + caplog.text
    assert logging.root.manager.disable == logging_level


@pytest.mark.parametrize("reason", ["missing-cli-key", "noninteractive", "cancelled"])
def test_existing_reset_requires_cli_key_and_confirmation(monkeypatch, reason):
    key_arg = [] if reason == "missing-cli-key" else ["--cli-key"]
    terminal(monkeypatch, "--reset-existing", *key_arg)
    if reason == "noninteractive":
        monkeypatch.setattr(sys.stdin, "isatty", lambda: False)
    confirm = (lambda _: "RUN") if reason == "cancelled" else unexpected
    monkeypatch.setattr("builtins.input", confirm)
    monkeypatch.setattr(smoke, "read_cli_key", unexpected)
    monkeypatch.setattr(smoke, "read_hidden", unexpected)
    assert smoke.main(transport=httpx.MockTransport(unexpected)) == 2


def reset_terminal(monkeypatch, inputs):
    terminal(monkeypatch, "--reset-existing", "--cli-key")
    monkeypatch.setattr("builtins.input", lambda _: "RESET")
    monkeypatch.setattr(smoke, "read_cli_key", lambda: PUBLISHABLE)
    hidden_inputs = iter(inputs)
    monkeypatch.setattr(smoke, "read_hidden", lambda _: next(hidden_inputs))


def password_update():
    return auth_step(
        "PUT",
        "user",
        200,
        ({"password": REPLACEMENT}, user(confirmed=True)),
        token="recovery-access",
    )


def test_existing_reset_only_recovers_and_checks_fresh_login(monkeypatch, capsys):
    reset_terminal(monkeypatch, [EMAIL, USER_ID, REPLACEMENT, REPLACEMENT, "654321"])
    create_client = smoke.create_client
    options_used = []

    def capture_client(url, key, *, options):
        assert not options.persist_session
        assert not options.auto_refresh_token
        assert type(options.storage) is SyncMemoryStorage
        assert all(previous.httpx_client.is_closed for previous in options_used)
        options_used.append(options)
        return create_client(url, key, options=options)

    monkeypatch.setattr(smoke, "create_client", capture_client)
    transport, pending = mocked_requests(
        [
            *probe_steps(),
            *recovery_steps(),
            password_update(),
            logout("recovery"),
            auth_step(
                "POST",
                "token",
                200,
                ({"email": EMAIL, "password": REPLACEMENT}, session("fresh")),
            ),
            logout("fresh"),
        ]
    )
    assert smoke.main(transport=transport) == 0
    assert not pending
    assert len(options_used) == 2
    assert options_used[0].storage is not options_used[1].storage
    assert all(options.httpx_client.is_closed for options in options_used)
    captured = capsys.readouterr()
    assert "Recovery, fresh replacement-password login and local sign-out passed." in (
        captured.out
    )
    for value in (
        EMAIL,
        USER_ID,
        REPLACEMENT,
        "654321",
        PUBLISHABLE,
        "recovery-access",
    ):
        assert value not in captured.out + captured.err


@pytest.mark.parametrize(
    ("inputs", "message"),
    [
        (["wrong@example.test"], "confirmed synthetic local smoke-test account"),
        ([EMAIL, "invalid uuid"], "Auth UUID from the local account lookup"),
        ([EMAIL, USER_ID, REPLACEMENT, ORIGINAL], "did not match"),
    ],
)
def test_existing_reset_rejects_invalid_input_before_recovery(
    monkeypatch, capsys, inputs, message
):
    reset_terminal(monkeypatch, inputs)
    transport, pending = mocked_requests(probe_steps())
    assert smoke.main(transport=transport) == 1
    assert not pending
    assert message in capsys.readouterr().out


def test_existing_reset_reports_logout_failure_without_leaking_error(
    monkeypatch, capsys
):
    reset_terminal(monkeypatch, [EMAIL, USER_ID, REPLACEMENT, REPLACEMENT, "654321"])
    transport, pending = mocked_requests(
        [
            *probe_steps(),
            *recovery_steps(),
            password_update(),
            auth_step(
                "POST",
                "logout",
                403,
                {"error_code": "bad_jwt", "msg": "recovery-access private detail"},
                token="recovery-access",
            ),
        ]
    )
    assert smoke.main(transport=transport) == 1
    assert not pending
    captured = capsys.readouterr()
    assert "Local session sign-out could not be confirmed" in captured.out
    assert "recovery-access" not in captured.out + captured.err


@pytest.mark.parametrize(
    "args", [("--signup-fixture",), ("--signup-fixture", "--cli-key")]
)
def test_fixture_signup_requires_cli_key_and_confirmation(monkeypatch, args):
    terminal(monkeypatch, *args)
    monkeypatch.setattr("builtins.input", lambda _: "RUN")
    monkeypatch.setattr(smoke, "read_cli_key", unexpected)
    monkeypatch.setattr(smoke, "read_hidden", unexpected)
    assert smoke.main(transport=httpx.MockTransport(unexpected)) == 2


@pytest.mark.parametrize("state", ["missing", "pending", "resend", "confirmed"])
def test_fixture_signup_reuses_designated_email_and_only_creates_when_missing(
    monkeypatch, capsys, state
):
    terminal(monkeypatch, "--signup-fixture", "--cli-key")
    monkeypatch.setattr(smoke, "read_cli_key", lambda: PUBLISHABLE)
    confirmations = iter(["FIXTURE", "RESEND" if state == "resend" else ""])
    monkeypatch.setattr("builtins.input", lambda _: next(confirmations))
    values = iter([ORIGINAL, ORIGINAL, "012345"])
    monkeypatch.setattr(smoke, "read_hidden", lambda _: next(values))
    email = smoke.FIXTURE_SIGNUP_EMAIL
    credentials = {"email": email, "password": ORIGINAL}
    confirmed = {"matches": 1, "eligible": 1, "id": USER_ID, "confirmed": True}
    pending = {**confirmed, "confirmed": False}
    unseen = {"matches": 0, "eligible": 0, "id": None, "confirmed": None}
    lookups = {
        "missing": [unseen, pending, confirmed],
        "pending": [pending, confirmed],
        "resend": [pending, confirmed],
        "confirmed": [confirmed, confirmed],
    }
    replies = deque(lookups[state])

    def read_database(sql, operation):
        assert f"FROM auth.users WHERE lower(email) = '{email}'" in sql
        assert operation == "Read-only designated signup lookup"
        return replies.popleft()

    monkeypatch.setattr(smoke, "read_local_database_json", read_database)
    steps = probe_steps()
    if state == "missing":
        steps.append(auth_step("POST", "signup", 200, (credentials, user(email=email))))
    if state == "resend":
        steps.append(
            auth_step("POST", "resend", 200, ({"email": email, "type": "signup"}, {}))
        )
    if state != "confirmed":
        steps.extend(
            [
                auth_step(
                    "POST",
                    "verify",
                    200,
                    (
                        {"email": email, "token": "012345", "type": "signup"},
                        session("signup", email=email),
                    ),
                ),
                logout("signup"),
            ]
        )
    steps.extend(
        [
            auth_step(
                "POST", "token", 200, (credentials, session("fresh", email=email))
            ),
            logout("fresh"),
        ]
    )
    transport, pending_requests = mocked_requests(steps)
    assert smoke.main(transport=transport) == 0
    assert not pending_requests and not replies
    output = capsys.readouterr()
    assert USER_ID in output.out
    assert "local sign-out acknowledged" in output.out
    for value in (ORIGINAL, PUBLISHABLE, "012345", "signup-access", "fresh-refresh"):
        assert value not in output.out + output.err


def test_designated_signup_rejects_ambiguous_database_state(monkeypatch):
    monkeypatch.setattr(
        smoke, "read_local_database_json", lambda *_: {"matches": 2, "eligible": 1}
    )
    with pytest.raises(smoke.SmokeTestError, match="unexpected account state"):
        smoke.fixture_signup_status()
