import hashlib
from types import SimpleNamespace
from unittest.mock import Mock

import psycopg
import pytest

from scripts import check_hosted_migration_preflight as preflight


@pytest.fixture
def target(tmp_path, monkeypatch):
    ref = "a" * 20
    root = tmp_path / "repo"
    (root / "backend").mkdir(parents=True)
    (root / "frontend").mkdir()
    origin = f"https://{ref}.supabase.co"
    (root / "backend/.env").write_text(f"SUPABASE_URL={origin}\n", encoding="utf-8")
    (root / "frontend/.env.local").write_text(
        f"NEXT_PUBLIC_SUPABASE_URL={origin}\n", encoding="utf-8"
    )
    certificate = tmp_path / "root.crt"
    certificate.write_text(
        "-----BEGIN CERTIFICATE-----\nYWJj\n-----END CERTIFICATE-----\n",
        encoding="ascii",
    )
    monkeypatch.setattr(preflight, "CA_FINGERPRINT", hashlib.sha256(b"abc").hexdigest())
    monkeypatch.setattr(preflight.os, "environ", {})
    return ref, certificate, root


def test_connection_parameters_pin_verified_direct_route(target):
    parameters = preflight.connection_parameters(*target)
    assert parameters["host"] == f"db.{target[0]}.supabase.co"
    assert parameters["port"] == 5432
    assert parameters["dbname"] == parameters["user"] == "postgres"
    assert parameters["sslmode"] == "verify-full"
    assert parameters["sslrootcert"] == str(target[1])
    assert parameters["sslcertmode"] == "disable"
    assert parameters["gssencmode"] == "disable"
    assert parameters["options"] == "-c default_transaction_read_only=on"
    assert "password" not in parameters


@pytest.mark.parametrize(
    ("drift", "message"),
    [
        ("origin", "reference differs"),
        ("override", "PG\\* overrides"),
        ("certificate", "fingerprint mismatch"),
        ("bundle", "one project CA"),
    ],
)
def test_target_and_tls_guards_reject_drift(target, monkeypatch, drift, message):
    _, certificate, root = target
    if drift == "origin":
        (root / "frontend/.env.local").write_text(
            "NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321", encoding="utf-8"
        )
    elif drift == "override":
        monkeypatch.setattr(preflight.os, "environ", {"PGSSLMODE": "disable"})
    elif drift == "certificate":
        monkeypatch.setattr(preflight, "CA_FINGERPRINT", "invalid")
    else:
        certificate.write_text(
            certificate.read_text(encoding="ascii") * 2, encoding="ascii"
        )
    with pytest.raises(preflight.PreflightError, match=message):
        preflight.connection_parameters(*target)


def test_catalog_samples_are_validated_and_transaction_wrapper_is_removed():
    catalog, history = preflight.catalog_queries()
    assert catalog.startswith("SET LOCAL statement_timeout")
    assert history.startswith("SELECT version, name FROM supabase_migrations.")
    assert all("ROLLBACK" not in query for query in (catalog, history))


@pytest.mark.parametrize(
    ("error", "expected"),
    [
        (
            psycopg.errors.InvalidPassword("private"),
            "Database credentials were rejected.",
        ),
        (
            psycopg.errors.InvalidCatalogName("private"),
            "The database or role was rejected.",
        ),
        (
            psycopg.errors.ConnectionTimeout("private"),
            "The direct connection timed out.",
        ),
        (
            psycopg.OperationalError("SSL error: certificate verify failed"),
            "TLS certificate-chain or trust verification failed.",
        ),
        (
            psycopg.OperationalError(
                'server certificate does not match host name "private"'
            ),
            "TLS hostname verification failed.",
        ),
        (
            psycopg.OperationalError(
                'FATAL:  password authentication failed for user "private"'
            ),
            "Database credentials were rejected.",
        ),
        (
            psycopg.OperationalError(
                'FATAL:  role "postgres" is not permitted to log in'
            ),
            "The database or role was rejected.",
        ),
        (
            psycopg.OperationalError("timeout expired"),
            "The direct connection timed out.",
        ),
        (
            psycopg.OperationalError("no password supplied"),
            "The direct connection failed for an indeterminate reason.",
        ),
        (
            psycopg.OperationalError(
                "timeout expired\nSSL error: certificate verify failed"
            ),
            "The direct connection failed for an indeterminate reason.",
        ),
    ],
)
def test_connection_error_categories(error, expected):
    assert preflight.classify_connection_error(error) == expected


def test_connect_failure_prints_category_without_driver_diagnostic(monkeypatch, capsys):
    monkeypatch.setattr(preflight.sys, "argv", ["check_hosted_migration_preflight"])
    terminal = SimpleNamespace(isatty=lambda: True)
    monkeypatch.setattr(preflight.sys, "stdin", terminal)
    monkeypatch.setattr(preflight.sys.stdout, "isatty", lambda: True)
    prompts = iter(["a" * 20, "ca.crt", "ceylon-global-ai"])
    monkeypatch.setattr("builtins.input", lambda _: next(prompts))
    monkeypatch.setattr(preflight, "connection_parameters", lambda *_: {})
    monkeypatch.setattr(preflight.getpass, "getpass", lambda _: "test-only")
    connect = Mock(side_effect=psycopg.errors.InvalidPassword("private diagnostic"))
    monkeypatch.setattr(preflight.psycopg, "connect", connect)
    assert preflight.main() == 1
    output = capsys.readouterr().out
    assert "Database credentials were rejected." in output
    assert "private diagnostic" not in output
    assert "test-only" not in output
