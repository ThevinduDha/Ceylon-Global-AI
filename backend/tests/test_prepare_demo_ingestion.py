import json
import os
import sys
from types import SimpleNamespace
from unittest.mock import Mock

import pytest

from app.modules.ingestion import LocalRuns
from scripts import prepare_demo_ingestion as preparation


@pytest.fixture
def local_target(tmp_path, monkeypatch):
    # The command targets Windows Docker Desktop; its mocks must not depend on
    # the runner OS or leak a modified PATH into other tests (CI uses Ubuntu).
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path))
    monkeypatch.setenv("PATH", os.environ["PATH"])
    backend = tmp_path / "backend"
    backend.mkdir()
    (backend / ".env").write_text(
        "CEYLON_LOCAL_AUTH=true\nCEYLON_LOCAL_SUPABASE_URL=http://127.0.0.1:54321\nCEYLON_HOSTED_STAGING=false\n",
        encoding="utf-8",
    )
    monkeypatch.setattr(preparation, "ROOT", tmp_path)
    monkeypatch.setattr(sys, "argv", ["prepare_demo_ingestion", "--local-demo"])
    target = {
        "Config": {"Labels": {"com.supabase.cli.project": preparation.PROJECT}},
        "State": {"Running": True},
        "NetworkSettings": {"Ports": {"5432/tcp": [{"HostPort": "54322"}]}},
    }
    command = Mock(side_effect=lambda _: json.dumps([target]))
    database = Mock(return_value="f")
    monkeypatch.setattr(preparation, "command", command)
    monkeypatch.setattr(preparation, "database", database)
    return backend, target, command, database


@pytest.mark.parametrize("value", ["true", "TRUE", "", "unexpected"])
def test_rejects_hosted_or_ambiguous_environment_before_commands(local_target, value):
    backend, _, command, database = local_target
    file = backend / ".env"
    file.write_text(
        file.read_text(encoding="utf-8").replace("STAGING=false", "STAGING=" + value),
        encoding="utf-8",
    )
    with pytest.raises(RuntimeError, match="isolated local demo"):
        preparation.main()
    command.assert_not_called()
    database.assert_not_called()


@pytest.mark.parametrize("change", ["project", "port", "stopped"])
def test_rejects_unexpected_container_before_sql(local_target, change):
    _, target, _, database = local_target
    if change == "project":
        target["Config"]["Labels"]["com.supabase.cli.project"] = "original-project"
    elif change == "port":
        target["NetworkSettings"]["Ports"]["5432/tcp"][0]["HostPort"] = "54323"
    else:
        target["State"]["Running"] = False
    with pytest.raises(RuntimeError, match="Unexpected database target"):
        preparation.main()
    database.assert_not_called()


def test_preserves_existing_secret_file(local_target):
    backend, _, _, database = local_target
    file = backend / ".env.ingestion"
    file.write_text("synthetic-existing", encoding="utf-8")
    with pytest.raises(RuntimeError, match="already exists"):
        preparation.main()
    assert file.read_text(encoding="utf-8") == "synthetic-existing"
    database.assert_not_called()


def test_refuses_existing_role_instead_of_changing_its_permissions(local_target):
    _, _, _, database = local_target
    database.return_value = "t"
    with pytest.raises(RuntimeError, match="role already exists"):
        preparation.main()
    assert database.call_count == 1


def test_provisions_only_documented_writer_capability_and_private_file(
    local_target, monkeypatch
):
    backend, _, _, database = local_target
    monkeypatch.setattr(
        preparation.secrets, "token_hex", lambda _: "synthetic-test-password"
    )
    closed = Mock()
    monkeypatch.setattr(
        LocalRuns,
        "connect",
        lambda: SimpleNamespace(
            connection=SimpleNamespace(close=closed),
            source=lambda _: SimpleNamespace(authorization_status="verified"),
        ),
    )
    preparation.main()
    statement = database.call_args.args[0]
    assert "NOBYPASSRLS" in statement and "NOSUPERUSER" in statement
    assert (
        "GRANT cgai_evidence_writer TO cgai_ingestion_login WITH ADMIN FALSE, INHERIT TRUE, SET FALSE"
        in statement
    )
    assert "DROP" not in statement and "DELETE" not in statement
    assert (backend / ".env.ingestion").read_text(
        encoding="utf-8"
    ) == "CEYLON_EVIDENCE_DB_PASSWORD=synthetic-test-password\n"
    closed.assert_called_once()
