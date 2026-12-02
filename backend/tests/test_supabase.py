from unittest.mock import Mock

import httpx
import pytest

from app.core import supabase
from app.core.config import Settings
from scripts.check_supabase import check_supabase

PROJECT_URL = "https://project.example.invalid"
PUBLISHABLE_KEY = "sb_publishable_" + "synthetic-test-value"


@pytest.fixture
def configured(monkeypatch: pytest.MonkeyPatch) -> Settings:
    monkeypatch.setenv("SUPABASE_URL", PROJECT_URL + "/")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", PUBLISHABLE_KEY)
    return Settings(_env_file=None)


def test_settings_read_env_file_and_preserve_existing_settings(
    tmp_path, monkeypatch: pytest.MonkeyPatch
) -> None:
    for variable in ("SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "CEYLON_APP_VERSION"):
        monkeypatch.delenv(variable, raising=False)
    env_file = tmp_path / "settings.env"
    env_file.write_text(
        f"SUPABASE_URL={PROJECT_URL}\nSUPABASE_PUBLISHABLE_KEY={PUBLISHABLE_KEY}\n"
        "CEYLON_APP_VERSION=0.3.0\n",
        encoding="utf-8",
    )

    settings = Settings(_env_file=env_file)

    assert settings.supabase_url == PROJECT_URL
    assert settings.supabase_publishable_key.get_secret_value() == PUBLISHABLE_KEY
    assert PUBLISHABLE_KEY not in repr(settings)
    assert settings.app_version == "0.3.0"


def test_missing_config_is_allowed_until_the_factory_is_called(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_PUBLISHABLE_KEY", raising=False)
    create_client = Mock()
    monkeypatch.setattr(supabase, "create_client", create_client)

    with pytest.raises(supabase.SupabaseConfigurationError, match="Set SUPABASE_URL"):
        supabase.create_supabase_client(Settings(_env_file=None))

    create_client.assert_not_called()


@pytest.mark.parametrize(
    ("variable", "value", "message"),
    [
        ("SUPABASE_URL", "http://project.example.invalid", "HTTPS project origin"),
        ("SUPABASE_URL", PROJECT_URL + "/rest/v1", "HTTPS project origin"),
        (
            "SUPABASE_PUBLISHABLE_KEY",
            "sb_secret_" + "example",
            "modern publishable key",
        ),
        ("SUPABASE_PUBLISHABLE_KEY", "legacy-format", "modern publishable key"),
    ],
)
def test_invalid_configuration_is_rejected_without_echoing_input(
    configured: Settings, monkeypatch: pytest.MonkeyPatch, variable, value, message
) -> None:
    monkeypatch.setenv(variable, value)
    with pytest.raises(supabase.SupabaseConfigurationError, match=message) as error:
        supabase.get_supabase_config(Settings(_env_file=None))

    assert value not in str(error.value)


def test_factory_creates_a_fresh_client_without_persistent_sessions(
    configured: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    first, second = object(), object()
    create_client = Mock(side_effect=[first, second])
    monkeypatch.setattr(supabase, "create_client", create_client)

    assert supabase.create_supabase_client(configured) is first
    assert supabase.create_supabase_client(configured) is second

    for invocation in create_client.call_args_list:
        assert invocation.args == (PROJECT_URL, PUBLISHABLE_KEY)
        assert invocation.kwargs["options"].persist_session is False
        assert invocation.kwargs["options"].auto_refresh_token is False


def test_official_sdk_constructs_a_client_without_network(
    configured: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    send = Mock(side_effect=AssertionError("Unexpected HTTP request"))
    monkeypatch.setattr(httpx.Client, "send", send)

    client = supabase.create_supabase_client(configured)

    assert isinstance(client, supabase.Client)
    send.assert_not_called()


def test_sdk_initialization_errors_are_sanitized(
    configured: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    create_client = Mock(side_effect=ValueError(PUBLISHABLE_KEY))
    monkeypatch.setattr(supabase, "create_client", create_client)

    with pytest.raises(
        RuntimeError, match="Supabase client initialization failed"
    ) as error:
        supabase.create_supabase_client(configured)

    assert PUBLISHABLE_KEY not in str(error.value)
    assert error.value.__suppress_context__


@pytest.mark.parametrize(
    ("key_status", "table", "query_status", "expected_exit", "expected_output"),
    [
        (401, None, None, 1, "Key acceptance: not confirmed"),
        (200, None, None, 0, "Database query: skipped"),
        (200, "approved_table", 403, 1, "Database query: not verified"),
        (
            200,
            "approved_table",
            200,
            0,
            "Database query: read-only HEAD SELECT succeeded",
        ),
    ],
)
def test_connectivity_reports_independent_stages(
    key_status, table, query_status, expected_exit, expected_output, capsys
) -> None:
    methods = []

    def respond(request: httpx.Request) -> httpx.Response:
        methods.append(request.method)
        if request.url.path == "/auth/v1/settings":
            assert request.method == "GET"
            if "apikey" not in request.headers:
                return httpx.Response(401)
            assert request.headers["apikey"] == PUBLISHABLE_KEY
            return httpx.Response(key_status, json={"external": {}})

        assert request.method == "HEAD"
        assert request.url.path == "/rest/v1/approved_table"
        assert request.url.params["select"] == "id"
        assert request.url.params["limit"] == "1"
        assert request.headers["apikey"] == PUBLISHABLE_KEY
        headers = {"Content-Range": "0-0/*"} if query_status == 200 else {}
        return httpx.Response(query_status, headers=headers)

    with httpx.Client(
        base_url=PROJECT_URL, transport=httpx.MockTransport(respond)
    ) as http:
        result = check_supabase(http, PUBLISHABLE_KEY, table, "id" if table else None)

    output = capsys.readouterr().out
    assert result == expected_exit
    assert expected_output in output
    assert PUBLISHABLE_KEY not in output
    assert methods == (["GET", "GET", "HEAD"] if table else ["GET", "GET"])
