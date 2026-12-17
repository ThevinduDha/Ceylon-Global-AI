import asyncio
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock
from uuid import uuid4

import psycopg
import pytest

from scripts import verify_local_profile_runtime_access as runtime


def test_cleanup_checks_run_identity_and_all_four_columns(monkeypatch):
    run_id = uuid4()
    timestamp = datetime.now(timezone.utc)
    name = f"Synthetic runtime {run_id.hex} W"
    executor = Mock(return_value={"removed": 1})
    monkeypatch.setattr(runtime, "read_command_json", executor)

    assert runtime.cleanup(run_id, [(runtime.FIRST, name, timestamp, timestamp)]) == 1
    command = executor.call_args.args[0][-1]
    assert f"id = '{runtime.FIRST}'" in command
    assert f"full_name COLLATE \"C\" = '{name}'" in command
    for column in ("created_at", "updated_at"):
        assert f"{column} = '{timestamp.isoformat()}'" in command
    assert (
        command.index("LOCK TABLE")
        < command.index("DO $guard$")
        < command.index("DELETE")
    )


@pytest.mark.parametrize(
    "invalid", ["different_run", "unapproved_id", "naive_timestamp"]
)
def test_cleanup_rejects_unapproved_evidence_before_docker(monkeypatch, invalid):
    run_id = uuid4()
    user = runtime.SECOND
    timestamp = datetime.now(timezone.utc)
    name = f"Synthetic runtime {run_id.hex} B"
    if invalid == "different_run":
        name = f"Synthetic runtime {uuid4().hex} B"
    elif invalid == "unapproved_id":
        user = uuid4()
    else:
        timestamp = timestamp.replace(tzinfo=None)
    executor = Mock()
    monkeypatch.setattr(runtime, "read_command_json", executor)

    with pytest.raises(runtime.SmokeTestError, match="Cleanup evidence"):
        runtime.cleanup(run_id, [(user, name, timestamp, timestamp)])
    executor.assert_not_called()


@pytest.mark.parametrize(
    ("error_type", "message", "passes"),
    [
        (psycopg.errors.InsufficientPrivilege, "row-level security policy", True),
        (
            psycopg.errors.InsufficientPrivilege,
            "permission denied for table profiles",
            False,
        ),
        (psycopg.errors.ForeignKeyViolation, "row-level security policy", False),
        (None, "", False),
    ],
)
def test_denial_requires_sqlstate_and_expected_category(
    monkeypatch, error_type, message, passes
):
    if error_type:
        monkeypatch.setattr(
            error_type,
            "diag",
            property(lambda _: SimpleNamespace(message_primary=message)),
        )
    execute = AsyncMock(side_effect=error_type() if error_type else None)

    @asynccontextmanager
    async def transaction(*, force_rollback):
        assert force_rollback
        yield

    connection = SimpleNamespace(execute=execute, transaction=transaction)

    def probe():
        asyncio.run(
            runtime.expect_denial(
                connection,
                "SELECT id FROM public.profiles",
                None,
                "42501",
                "row-level security policy",
            )
        )

    if passes:
        probe()
    else:
        with pytest.raises(
            runtime.SmokeTestError, match="Expected row-level security policy"
        ):
            probe()


def test_declining_live_run_prevents_checks_and_prompts(monkeypatch):
    monkeypatch.setattr(runtime.sys, "stdin", SimpleNamespace(isatty=lambda: True))
    monkeypatch.setattr(runtime.sys, "stdout", SimpleNamespace(isatty=lambda: True))
    monkeypatch.setattr("builtins.input", lambda _: "cancel")
    checks = Mock()
    hidden = Mock()
    monkeypatch.setattr(runtime, "verify_ports", checks)
    monkeypatch.setattr(runtime, "read_hidden", hidden)

    assert runtime.main() == 2
    checks.assert_not_called()
    hidden.assert_not_called()


def test_unexpected_error_is_sanitized_before_password_prompt(monkeypatch, capsys):
    monkeypatch.setattr(runtime.sys.stdin, "isatty", lambda: True)
    monkeypatch.setattr(runtime.sys.stdout, "isatty", lambda: True)
    monkeypatch.setattr("builtins.input", lambda _: "RUNTIME")
    monkeypatch.setattr(
        runtime, "verify_ports", Mock(side_effect=RuntimeError("private test detail"))
    )
    hidden = Mock()
    monkeypatch.setattr(runtime, "read_hidden", hidden)

    assert runtime.main() == 1
    hidden.assert_not_called()
    assert "private test detail" not in capsys.readouterr().out


@pytest.mark.parametrize("cleanup_fails", [False, True])
def test_main_reports_final_cleanup_outcome(monkeypatch, capsys, cleanup_fails):
    monkeypatch.setattr(runtime.sys.stdin, "isatty", lambda: True)
    monkeypatch.setattr(runtime.sys.stdout, "isatty", lambda: True)
    monkeypatch.setattr("builtins.input", lambda _: "RUNTIME")
    for name in (
        "verify_ports",
        "verify_empty_baseline",
        "verify_catalog",
        "check_apis",
    ):
        monkeypatch.setattr(runtime, name, Mock())
    monkeypatch.setattr(runtime, "read_cli_key", lambda: "fixture-key")
    monkeypatch.setattr(runtime, "read_hidden", lambda _: "fixture-password")
    monkeypatch.setattr(runtime, "verify_database", AsyncMock())
    monkeypatch.setattr(runtime, "verify_api", Mock())
    final_cleanup = RuntimeError("private cleanup detail") if cleanup_fails else 0
    cleanup = Mock(side_effect=[1, 1, final_cleanup])
    monkeypatch.setattr(runtime, "cleanup", cleanup)
    original_logging = runtime.logging.root.manager.disable

    assert runtime.main() == int(cleanup_fails)

    assert cleanup.call_count == 3
    assert runtime.logging.root.manager.disable == original_logging
    output = capsys.readouterr().out
    assert "private cleanup detail" not in output
    assert ("Final cleanup verified" in output) is (not cleanup_fails)
    assert ("Fixture cleanup could not be verified" in output) is cleanup_fails
