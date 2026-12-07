import json
import sys
from pathlib import Path
from uuid import UUID, uuid4

import httpx
import pytest
from supabase_auth import SyncMemoryStorage

from scripts import smoke_local_supabase_auth as smoke
from scripts import verify_local_profile_api_denial as verify

KEY = "sb_publishable_fixture"
ACCOUNT_ID = UUID(int=42)
EMAIL = f"artisan-{ACCOUNT_ID.hex}@example.test"
STAMP = "2026-12-06T00:00:00Z"
ACL_DENIAL = {"code": "42501", "message": "permission denied for table profiles"}
SENSITIVE = "synthetic diagnostic omitted"


def unexpected(*_args, **_kwargs):
    pytest.fail("Unexpected live I/O or operator prompt")


@pytest.fixture(autouse=True)
def block_real_io(monkeypatch):
    monkeypatch.setattr(httpx.HTTPTransport, "handle_request", unexpected)
    monkeypatch.setattr(smoke.subprocess, "run", unexpected)


def mode(monkeypatch, *values):
    monkeypatch.setattr(sys, "argv", ["verify_local_profile_api_denial", *values])
    monkeypatch.setattr(sys.stdin, "isatty", lambda: True)
    monkeypatch.setattr(sys.stdout, "isatty", lambda: True)


@pytest.fixture
def local_setup(monkeypatch):
    monkeypatch.setattr(verify, "read_cli_key", lambda: KEY)
    monkeypatch.setattr(verify, "check_apis", lambda url, key, transport: None)


@pytest.mark.parametrize("flag", ["--password", "--recovery"])
def test_live_auth_requires_operator_confirmation(monkeypatch, flag):
    mode(monkeypatch, flag)
    monkeypatch.setattr("builtins.input", lambda _: "cancel")
    monkeypatch.setattr(verify, "read_cli_key", unexpected)
    monkeypatch.setattr(verify, "read_hidden", unexpected)
    assert verify.main(transport=httpx.MockTransport(unexpected)) == 2


@pytest.mark.parametrize(
    "url", [smoke.API_URL, "https://project.supabase.co", "http://localhost:54321"]
)
def test_cli_key_retrieval_checks_project_context_and_exact_endpoint(
    monkeypatch, capsys, url
):
    mode(monkeypatch, "--anonymous")
    monkeypatch.setattr(verify, "read_hidden", unexpected)
    commands = []
    requests = []

    def cli_response(command, root, operation):
        commands.append(command)
        assert root == Path(smoke.__file__).resolve().parents[2]
        if command[0] == "docker":
            return {
                "com.supabase.cli.project": smoke.PROJECT_ID,
                "com.supabase.cli.workdir": str(root),
            }
        assert smoke.CLI_PACKAGE in command and "--offline" in command
        return {"API_URL": url, "PUBLISHABLE_KEY": KEY, "SECRET_KEY": SENSITIVE}

    def preflight(origin, key, _transport):
        assert origin == smoke.API_URL and key == KEY

    def handler(request):
        requests.append(request)
        assert (
            str(request.url.copy_with(query=None))
            == f"{smoke.API_URL}{verify.PROFILES_PATH}"
        )
        assert request.method == "GET"
        assert request.headers["apikey"] == KEY
        assert request.headers["accept-profile"] == "public"
        assert "authorization" not in request.headers
        assert request.url.params["select"] == "id"
        assert request.url.params["limit"] == "1"
        assert UUID(request.url.params["id"].removeprefix("eq.")).version == 4
        return httpx.Response(401, json=ACL_DENIAL)

    monkeypatch.setattr(smoke, "read_command_json", cli_response)
    monkeypatch.setattr(verify, "check_apis", preflight)
    assert verify.main(transport=httpx.MockTransport(handler)) == (
        0 if url == smoke.API_URL else 1
    )
    assert len(commands) == 2
    assert len(requests) == (1 if url == smoke.API_URL else 0)
    captured = capsys.readouterr()
    assert KEY not in captured.out + captured.err
    assert SENSITIVE not in captured.out + captured.err


@pytest.mark.parametrize(("status", "authenticated"), [(401, False), (403, True)])
def test_accepts_only_expected_profile_acl_denial(status, authenticated):
    verify.require_profile_denial(
        httpx.Response(status, json=ACL_DENIAL), authenticated=authenticated
    )


@pytest.mark.parametrize(
    ("status", "body", "message"),
    [
        (200, [], "Unexpected successful"),
        (204, None, "Unexpected successful"),
        (404, {"code": "PGRST205"}, "schema cache"),
        (401, {"code": "PGRST301"}, "failed authentication"),
        (401, {"code": "PGRST302"}, "failed authentication"),
        (401, {"message": "No API key found in request"}, "requires an API key"),
        (
            401,
            {"code": "42501", "message": "permission denied for schema public"},
            "Unexpected profile denial",
        ),
        (403, ACL_DENIAL, "Unexpected profile denial"),
        (400, {"code": "PGRST100"}, "malformed"),
        (409, {"code": "23503"}, "fixture constraint"),
        (409, {"code": "23505"}, "fixture constraint"),
        (503, {"code": "PGRST000"}, "server error"),
    ],
)
def test_non_denial_responses_fail(status, body, message):
    with pytest.raises(smoke.SmokeTestError, match=message):
        verify.require_profile_denial(
            httpx.Response(status, json=body), authenticated=False
        )


@pytest.mark.parametrize("failure", ["redirect", "network"])
def test_transport_failures_are_redacted_and_never_count_as_denial(
    monkeypatch, capsys, local_setup, failure
):
    mode(monkeypatch, "--anonymous")
    requests = []

    def handler(request):
        requests.append(request)
        if failure == "network":
            raise httpx.ConnectError(SENSITIVE, request=request)
        return httpx.Response(
            302, headers={"location": f"https://example.invalid/{SENSITIVE}"}
        )

    assert verify.main(transport=httpx.MockTransport(handler)) == 1
    assert len(requests) == 1
    output = capsys.readouterr()
    assert (
        "unexpected redirect" if failure == "redirect" else "HTTP request failed"
    ) in output.out
    assert "denied by PostgreSQL" not in output.out
    assert SENSITIVE not in output.out + output.err


def test_mutation_probes_prepare_only_exact_synthetic_targets():
    insert_id, existing_id = uuid4(), uuid4()
    insert, update, delete = verify.prepare_mutation_probes(insert_id, existing_id)
    assert [req.method for req in (insert, update, delete)] == [
        "POST",
        "PATCH",
        "DELETE",
    ]
    for request in (insert, update, delete):
        assert (
            str(request.url.copy_with(query=None))
            == f"{smoke.API_URL}{verify.PROFILES_PATH}"
        )
        assert request.headers["content-profile"] == "public"
        assert request.headers["prefer"] == "return=minimal"
        assert (
            "authorization" not in request.headers and "apikey" not in request.headers
        )
    assert json.loads(insert.content) == {
        "id": str(insert_id),
        "full_name": "Synthetic verification profile",
    }
    assert json.loads(update.content) == {"full_name": "Synthetic verification update"}
    assert not insert.url.query and not delete.content
    assert (
        dict(update.url.params)
        == dict(delete.url.params)
        == {"id": f"eq.{existing_id}"}
    )
    with pytest.raises(smoke.SmokeTestError, match="distinct UUIDv4"):
        verify.prepare_mutation_probes(insert_id, insert_id)


def user(account_id=ACCOUNT_ID, email=EMAIL):
    return {
        "id": str(account_id),
        "email": email,
        "created_at": STAMP,
        "email_confirmed_at": STAMP,
        "app_metadata": {},
        "user_metadata": {},
        "aud": "authenticated",
    }


def test_password_and_recovery_use_separate_clients_and_clean_up(
    monkeypatch, capsys, local_setup
):
    real_create_client = smoke.create_client
    clients = []
    monkeypatch.setattr("builtins.input", lambda _: "RUN")

    def create_client(url, key, *, options):
        assert url == smoke.API_URL and key == KEY
        assert isinstance(options.storage, SyncMemoryStorage)
        assert options.auto_refresh_token is False and options.persist_session is False
        assert all(client.httpx_client.is_closed for client in clients)
        clients.append(options)
        return real_create_client(url, key, options=options)

    monkeypatch.setattr(smoke, "create_client", create_client)

    def run_mode(flag):
        mode(monkeypatch, flag)
        token = f"{flag}-synthetic-access"
        refresh = f"{flag}-synthetic-refresh"
        requests = []
        values = iter([EMAIL, "synthetic-password"])
        monkeypatch.setattr(verify, "read_hidden", lambda _: next(values))
        monkeypatch.setattr(verify, "read_code", lambda _: "012345")

        def handler(request):
            path = request.url.path
            requests.append((request.method, path))
            if path in ("/auth/v1/token", "/auth/v1/recover", "/auth/v1/verify"):
                assert request.headers.get("authorization") == f"Bearer {KEY}"
                body = json.loads(request.content)
                assert body["email"] == EMAIL
                if path.endswith("/recover"):
                    return httpx.Response(200, json={})
                if path.endswith("/verify"):
                    assert body["type"] == "recovery" and body["token"] == "012345"
                else:
                    assert body["password"] == "synthetic-password"
                return httpx.Response(
                    200,
                    json={
                        "access_token": token,
                        "refresh_token": refresh,
                        "expires_in": 3600,
                        "token_type": "bearer",
                        "user": user(),
                    },
                )
            assert request.headers["authorization"] == f"Bearer {token}"
            if path == "/auth/v1/user":
                return httpx.Response(200, json=user())
            if path == verify.PROFILES_PATH:
                return httpx.Response(403, json=ACL_DENIAL)
            assert path == "/auth/v1/logout" and request.url.params["scope"] == "local"
            return httpx.Response(204)

        assert verify.main(transport=httpx.MockTransport(handler)) == 0
        assert requests == (
            [("POST", "/auth/v1/token")]
            if flag == "--password"
            else [("POST", "/auth/v1/recover"), ("POST", "/auth/v1/verify")]
        ) + [
            ("GET", "/auth/v1/user"),
            ("GET", verify.PROFILES_PATH),
            ("POST", "/auth/v1/logout"),
        ]
        output = capsys.readouterr()
        for value in (token, refresh, EMAIL, KEY, "012345", "synthetic-password"):
            assert value not in output.out + output.err
        assert "acknowledged session sign-out" in output.out

    run_mode("--password")
    run_mode("--recovery")
    assert len(clients) == len({id(client.storage) for client in clients}) == 2
    assert all(client.httpx_client.is_closed for client in clients)


@pytest.mark.parametrize(("valid_user", "logout_status"), [(False, 204), (True, 500)])
def test_session_or_denial_failure_still_attempts_cleanup(
    monkeypatch, capsys, local_setup, valid_user, logout_status
):
    mode(monkeypatch, "--password")
    monkeypatch.setattr("builtins.input", lambda _: "RUN")
    values = iter([EMAIL, "synthetic-password"])
    monkeypatch.setattr(verify, "read_hidden", lambda _: next(values))
    paths = []

    def handler(request):
        paths.append(request.url.path)
        if request.url.path == "/auth/v1/token":
            return httpx.Response(
                200,
                json={
                    "access_token": "synthetic-access",
                    "refresh_token": "synthetic-refresh",
                    "expires_in": 3600,
                    "token_type": "bearer",
                    "user": user(),
                },
            )
        if request.url.path == "/auth/v1/user":
            if not valid_user:
                return httpx.Response(
                    401, json={"error_code": "bad_jwt", "message": SENSITIVE}
                )
            return httpx.Response(200, json=user())
        if request.url.path == verify.PROFILES_PATH:
            return httpx.Response(200, json=[])
        assert (
            request.url.path == "/auth/v1/logout"
            and request.url.params["scope"] == "local"
        )
        return httpx.Response(logout_status)

    assert verify.main(transport=httpx.MockTransport(handler)) == 1
    assert paths == ["/auth/v1/token", "/auth/v1/user"] + (
        [verify.PROFILES_PATH] if valid_user else []
    ) + ["/auth/v1/logout"]
    output = capsys.readouterr()
    assert SENSITIVE not in output.out + output.err
    assert "denied by PostgreSQL" not in output.out
    assert (
        "cleanup could not be confirmed"
        if valid_user
        else "could not verify the test session"
    ) in output.out
    if valid_user:
        assert "Unexpected successful profile response" in output.out


@pytest.fixture
def mutation_fixtures(monkeypatch, local_setup):
    ids = (uuid4(), uuid4())
    emails = tuple(f"artisan-{account_id.hex}@example.test" for account_id in ids)
    profile = {
        "id": str(ids[1]),
        "full_name": verify.BASELINE_NAME,
        "created_at": STAMP,
        "updated_at": STAMP,
    }
    snapshot = {
        "migration_applied": True,
        "accounts": {
            str(ids[0]): {"email": emails[0], "profile": None},
            str(ids[1]): {"email": emails[1], "profile": profile},
        },
    }
    snapshots = []

    def read_command(command, root, operation):
        assert command[:3] == smoke.DOCKER
        assert root == Path(verify.__file__).resolve().parents[2]
        if operation == "Local fixture database inspection":
            return {
                "com.supabase.cli.project": smoke.PROJECT_ID,
                "com.supabase.cli.workdir": str(root),
            }
        assert (
            "supabase_db_Ceylon-Global-AI" in command and "ON_ERROR_STOP=1" in command
        )
        assert operation == "Read-only fixture snapshot"
        sql = command[-1]
        assert "BEGIN READ ONLY" in sql and "ROLLBACK" in sql
        assert "20261206075129" in sql
        assert f"WHERE u.id IN ('{ids[0]}'::uuid, '{ids[1]}'::uuid)" in sql
        snapshots.append(sql)
        return snapshot

    monkeypatch.setattr(smoke, "read_command_json", read_command)
    monkeypatch.setattr("builtins.input", lambda _: "MUTATE")
    credentials = iter([*(str(account_id) for account_id in ids), SENSITIVE, SENSITIVE])
    monkeypatch.setattr(verify, "read_hidden", lambda _: next(credentials))
    monkeypatch.setattr(verify, "read_code", lambda _: "012345")
    return ids, emails, snapshot, profile, snapshots


@pytest.mark.parametrize("flag", verify.MODES)
def test_mutations_verify_exact_fixture_targets_and_owner_sessions(
    monkeypatch, capsys, mutation_fixtures, flag
):
    mode(monkeypatch, flag, "--mutations")
    ids, emails, _, _, snapshots = mutation_fixtures
    auth_requests = []
    probes = []
    anonymous = flag == "--anonymous"

    def handler(request):
        path = request.url.path
        bearer = request.headers.get("authorization")
        assert request.headers["apikey"] == KEY
        if path == verify.PROFILES_PATH:
            assert len(snapshots) == 2 + 2 * len(probes)
            method = request.method
            i = 0 if method == "POST" else 1
            assert bearer == (None if anonymous else f"Bearer synthetic-access-{i}")
            assert request.headers["content-profile"] == "public"
            assert request.headers["prefer"] == "return=minimal"
            assert dict(request.url.params) == (
                {} if i == 0 else {"id": f"eq.{ids[1]}"}
            )
            probes.append(method)
            if method == "POST":
                assert json.loads(request.content)["id"] == str(ids[0])
            if method == "PATCH":
                assert json.loads(request.content) == {
                    "full_name": "Synthetic verification update"
                }
            return httpx.Response(401 if anonymous else 403, json=ACL_DENIAL)

        auth_requests.append(path)
        if path in {"/auth/v1/token", "/auth/v1/recover", "/auth/v1/verify"}:
            body = json.loads(request.content)
            i = emails.index(body["email"])
            if path.endswith("/recover"):
                return httpx.Response(200, json={})
            if path.endswith("/verify"):
                assert body["type"] == "recovery" and body["token"] == "012345"
            else:
                assert body["password"] == SENSITIVE
            return httpx.Response(
                200,
                json={
                    "access_token": f"synthetic-access-{i}",
                    "refresh_token": f"synthetic-refresh-{i}",
                    "expires_in": 3600,
                    "token_type": "bearer",
                    "user": user(ids[i], emails[i]),
                },
            )
        i = int(bearer[-1])
        if path == "/auth/v1/user":
            return httpx.Response(200, json=user(ids[i], emails[i]))
        assert path == "/auth/v1/logout" and request.url.params["scope"] == "local"
        return httpx.Response(204)

    assert verify.main(transport=httpx.MockTransport(handler)) == 0
    assert probes == ["POST", "PATCH", "DELETE"] and len(snapshots) == 7
    expected_auth = {
        "--anonymous": [],
        "--password": ["/auth/v1/token", "/auth/v1/user", "/auth/v1/logout"] * 2,
        "--recovery": [
            "/auth/v1/recover",
            "/auth/v1/verify",
            "/auth/v1/user",
            "/auth/v1/logout",
        ]
        * 2,
    }
    assert auth_requests == expected_auth[flag]
    output = capsys.readouterr()
    assert output.out.count("Fixture state verified") == 3
    assert output.out.count("acknowledged session sign-out") == (0 if anonymous else 2)
    for value in (
        KEY,
        *emails,
        SENSITIVE,
        "012345",
        "synthetic-access",
        "synthetic-refresh",
    ):
        assert value not in output.out + output.err


@pytest.mark.parametrize(
    ("failure", "message"),
    [
        ("success", "Unexpected successful"),
        ("network", "HTTP request failed"),
        ("timestamp changed", "Fixture state changed"),
        ("row deleted", "Fixture state is uncertain"),
        ("precondition failed", "designated baseline profile"),
    ],
)
def test_mutations_stop_on_first_failure(
    monkeypatch, capsys, mutation_fixtures, failure, message
):
    mode(monkeypatch, "--anonymous", "--mutations")
    ids, _, snapshot, profile, snapshots = mutation_fixtures
    calls = []
    if failure == "precondition failed":
        snapshot["accounts"][str(ids[0])]["profile"] = profile

    def handler(request):
        calls.append(request.method)
        if failure == "network":
            raise httpx.ReadTimeout(SENSITIVE, request=request)
        if failure == "success":
            return httpx.Response(204)
        if failure == "timestamp changed":
            profile["updated_at"] = "2026-12-07T00:00:00Z"
        if failure == "row deleted":
            snapshot["accounts"][str(ids[1])]["profile"] = None
        return httpx.Response(401, json=ACL_DENIAL)

    assert verify.main(transport=httpx.MockTransport(handler)) == 1
    assert (calls, len(snapshots)) == (
        ([], 1) if failure == "precondition failed" else (["POST"], 3)
    )
    output = capsys.readouterr()
    assert message in output.out
    assert "Fixture state verified" not in output.out
    assert SENSITIVE not in output.out + output.err


def test_mutations_require_explicit_confirmation_before_any_io(monkeypatch):
    mode(monkeypatch, "--anonymous", "--mutations")
    monkeypatch.setattr("builtins.input", lambda _: "RUN")
    monkeypatch.setattr(verify, "read_cli_key", unexpected)
    monkeypatch.setattr(verify, "read_hidden", unexpected)
    assert verify.main(transport=httpx.MockTransport(unexpected)) == 2


def test_mutation_rejects_wrong_user_and_still_signs_out(
    monkeypatch, capsys, mutation_fixtures
):
    mode(monkeypatch, "--password", "--mutations")
    _, emails, _, _, snapshots = mutation_fixtures
    token = "wrong-user-access"
    requests = []

    def handler(request):
        path = request.url.path
        requests.append(path)
        wrong_user = user(uuid4(), emails[0])
        if path.endswith("/token"):
            return httpx.Response(
                200,
                json={
                    "access_token": token,
                    "refresh_token": "synthetic-refresh",
                    "expires_in": 3600,
                    "token_type": "bearer",
                    "user": wrong_user,
                },
            )
        assert request.headers["authorization"] == f"Bearer {token}"
        if path.endswith("/user"):
            return httpx.Response(200, json=wrong_user)
        assert path.endswith("/logout") and request.url.params["scope"] == "local"
        return httpx.Response(204)

    assert verify.main(transport=httpx.MockTransport(handler)) == 1
    assert requests == ["/auth/v1/token", "/auth/v1/user", "/auth/v1/logout"]
    assert len(snapshots) == 1
    output = capsys.readouterr()
    assert "did not verify the expected synthetic user" in output.out
    assert "acknowledged session sign-out" in output.out
    assert token not in output.out + output.err
