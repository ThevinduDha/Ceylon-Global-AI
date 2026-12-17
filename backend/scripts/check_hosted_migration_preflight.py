"""Operator-only, read-only checks for the approved direct Supabase endpoint."""

import argparse
import getpass
import hashlib
import os
import re
import ssl
import sys
import warnings
from pathlib import Path

import psycopg
from psycopg import sql

ROOT = Path(__file__).resolve().parents[2]
RUNBOOK = ROOT / "docs/deployment/hosted-supabase-migration-readiness.md"
CA_FINGERPRINT = "807025ad50d4ed219d2c9c7d299c004f824eb00cf7f65afef607d07b72e6cafa"


class PreflightError(Exception):
    """A fixed diagnostic safe to report."""


def connection_parameters(ref: str, certificate: Path, root: Path) -> dict:
    if not re.fullmatch(r"[a-z0-9]{20}", ref):
        raise PreflightError("Unexpected Dashboard project reference.")
    origin = f"https://{ref}.supabase.co"
    for path, variable in (
        ("backend/.env", "SUPABASE_URL"),
        ("frontend/.env.local", "NEXT_PUBLIC_SUPABASE_URL"),
    ):
        matches = re.findall(
            rf"(?m)^[ \t]*{variable}[ \t]*=([^\r\n]*)",
            (root / path).read_text(encoding="utf-8"),
        )
        if len(matches) != 1 or matches[0].strip().strip('"').strip("'") != origin:
            raise PreflightError(
                "Dashboard reference differs from a configured origin."
            )
    if any(name.upper().startswith("PG") for name in os.environ):
        raise PreflightError("Use a terminal free of PostgreSQL PG* overrides.")
    certificate = certificate.resolve(strict=True)
    if certificate.is_relative_to(root.resolve()):
        raise PreflightError("Use a CA file outside the repository.")
    pem = certificate.read_text(encoding="ascii")
    if not re.fullmatch(
        r"\s*-----BEGIN CERTIFICATE-----\s+[A-Za-z0-9+/=\s]+-----END CERTIFICATE-----\s*",
        pem,
    ):
        raise PreflightError("Expected one project CA certificate.")
    if (
        hashlib.sha256(ssl.PEM_cert_to_DER_cert(pem.strip())).hexdigest()
        != CA_FINGERPRINT
    ):
        raise PreflightError("Project CA fingerprint mismatch.")
    return {
        "host": f"db.{ref}.supabase.co",
        "port": 5432,
        "dbname": "postgres",
        "user": "postgres",
        "sslmode": "verify-full",
        "sslrootcert": str(certificate),
        "sslcertmode": "disable",
        "gssencmode": "disable",
        "passfile": os.devnull,
        "connect_timeout": 10,
        "options": "-c default_transaction_read_only=on",
    }


def classify_connection_error(exc: psycopg.Error) -> str:
    """Return only a fixed category, even when libpq gives no SQLSTATE."""
    if exc.sqlstate == "28P01":
        return "Database credentials were rejected."
    if exc.sqlstate in {"28000", "3D000", "42501"}:
        return "The database or role was rejected."
    if isinstance(exc, psycopg.errors.ConnectionTimeout):
        return "The direct connection timed out."
    if exc.sqlstate is None:
        # libpq startup failures often lose SQLSTATE. Match only known diagnostic
        # phrases, and use an indeterminate result when evidence conflicts.
        detail = str(exc).casefold()
        signatures = (
            (
                "TLS hostname verification failed.",
                (
                    "does not match host name",
                    "hostname mismatch",
                    "ip address mismatch",
                ),
            ),
            (
                "TLS certificate-chain or trust verification failed.",
                (
                    "certificate verify failed",
                    "unable to get local issuer certificate",
                    "self-signed certificate",
                    "certificate has expired",
                ),
            ),
            (
                "Database credentials were rejected.",
                ("password authentication failed for user",),
            ),
            (
                "The database or role was rejected.",
                (
                    'fatal:  database "postgres" does not exist',
                    'fatal:  role "postgres" does not exist',
                    'fatal:  role "postgres" is not permitted to log in',
                    'permission denied for database "postgres"',
                    "no pg_hba.conf entry",
                ),
            ),
            (
                "The direct connection timed out.",
                ("timeout expired", "connection timed out"),
            ),
        )
        matches = [
            category
            for category, phrases in signatures
            if any(phrase in detail for phrase in phrases)
        ]
        if len(matches) == 1:
            return matches[0]
    return "The direct connection failed for an indeterminate reason."


def catalog_queries() -> list[str]:
    fence = chr(96) * 3
    blocks = re.findall(
        rf"(?ms)^{fence}sql\n(.*?)^{fence}", RUNBOOK.read_text(encoding="utf-8")
    )
    if len(blocks) != 2:
        raise PreflightError("Unexpected runbook catalog block count.")
    queries = []
    for block in blocks:
        lines = block.strip().splitlines()
        if lines[0] != "BEGIN READ ONLY;" or lines[-1] != "ROLLBACK;":
            raise PreflightError("Expected read-only catalog samples.")
        queries.append("\n".join(lines[1:-1]))
    return queries


def run_catalog(connection, query: str) -> None:
    with connection.cursor() as cursor:
        cursor.execute(query, prepare=False)
        while True:
            if cursor.description is not None:
                print(" | ".join(column.name for column in cursor.description))
                for row in cursor:
                    print(" | ".join(repr(value) for value in row))
            if not cursor.nextset():
                break


def report_inventory(connection) -> None:
    # Report counts only, without fetching Auth records, application values or secrets.
    for schema in ("auth", "storage"):
        tables = ("users", "identities") if schema == "auth" else ("objects",)
        for table in tables:
            exists = connection.execute(
                "SELECT to_regclass(%s) IS NOT NULL", (f"{schema}.{table}",)
            ).fetchone()
            if exists == (True,):
                statement = sql.SQL("SELECT count(*) FROM {}").format(
                    sql.Identifier(schema, table)
                )
                count = connection.execute(statement).fetchone()
                print(f"{schema}.{table} rows: {count[0]}")
    relations = connection.execute(
        "SELECT relname FROM pg_class WHERE relnamespace = 'public'::regnamespace "
        "AND relkind IN ('r', 'p') ORDER BY relname"
    ).fetchall()
    for (table,) in relations:
        statement = sql.SQL("SELECT count(*) FROM {}").format(
            sql.Identifier("public", table)
        )
        count = connection.execute(statement).fetchone()
        print(f"Public relation {table!r} rows: {count[0]}")


def main() -> int:
    stage = "target and certificate validation"
    try:
        if not (sys.stdin.isatty() and sys.stdout.isatty()):
            raise PreflightError(
                "Use an interactive terminal for the hidden password prompt."
            )
        parser = argparse.ArgumentParser(description=__doc__)
        parser.add_argument(
            "--checks",
            choices=("baseline", "dependencies", "nologin", "provisioned"),
            default="baseline",
        )
        mode = parser.parse_args().checks
        ref = input("Verified Dashboard project reference: ").strip()
        certificate = Path(input("Project CA absolute path: ").strip().strip('"'))
        parameters = connection_parameters(ref, certificate, ROOT)
        verification = ROOT / "supabase/verification"
        if mode == "baseline":
            queries = catalog_queries()
        elif mode == "dependencies":
            queries = [
                (verification / "review_hosted_profile_dependencies.sql").read_text(
                    encoding="utf-8"
                )
            ]
        else:
            checks = (
                verification / "verify_hosted_profile_runtime_access.sql"
            ).read_text(encoding="utf-8")
            _, start, body = checks.partition("BEGIN READ ONLY;")
            body, end, trailing = body.rpartition("ROLLBACK;")
            if not start or not end or trailing.strip():
                raise PreflightError(
                    "Unexpected hosted verifier transaction boundaries."
                )
            if mode == "provisioned":
                body = body.replace(
                    "SET LOCAL cgai.verify_allow_login = 'off';",
                    "SET LOCAL cgai.verify_allow_login = 'on';",
                    1,
                )
            queries = [body]
        if (
            input("Type ceylon-global-ai after matching the Dashboard direct host: ")
            != "ceylon-global-ai"
        ):
            raise PreflightError("Hosted project identity was not confirmed.")
        print("Configured origins and CA fingerprint matched.")
        with warnings.catch_warnings():
            warnings.simplefilter("error", getpass.GetPassWarning)
            password = getpass.getpass("Hosted postgres password: ")
        if not password:
            raise PreflightError("Expected a database password.")
        stage = "direct database connection"
        try:
            connection = psycopg.connect(
                password=password, **parameters, autocommit=True
            )
        except psycopg.Error as exc:
            raise PreflightError(classify_connection_error(exc)) from None
        finally:
            del password
        with connection:
            stage = "read-only session checks"
            connection.execute("BEGIN READ ONLY")
            try:
                identity = connection.execute(
                    "SELECT current_database(), current_user, session_user, "
                    "current_setting('server_version'), current_setting('transaction_read_only'), "
                    "(SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()), "
                    "(SELECT version FROM pg_stat_ssl WHERE pid = pg_backend_pid())"
                ).fetchone()
                if (
                    identity is None
                    or identity[:3] != ("postgres", "postgres", "postgres")
                    or identity[4:6] != ("on", True)
                ):
                    raise PreflightError(
                        "Hosted SQL identity, read-only transaction or TLS check failed."
                    )
                print(
                    f"Verified direct PostgreSQL {identity[3]} over {identity[6]} with verify-full."
                )
                stage = "read-only hosted catalog checks"
                run_catalog(connection, queries[0])
                if mode == "baseline":
                    history = connection.execute(
                        "SELECT to_regclass('supabase_migrations.schema_migrations') IS NOT NULL"
                    ).fetchone()
                    if history == (True,):
                        run_catalog(connection, queries[1])
                    else:
                        print("Migration history relation is absent.")
                    report_inventory(connection)
            finally:
                connection.execute("ROLLBACK")
        print(
            "Hosted read-only preflight queries completed. Review findings before preview."
        )
        return 0
    except PreflightError as exc:
        print(exc)
    except psycopg.Error as exc:
        suffix = f" (SQLSTATE {exc.sqlstate})" if exc.sqlstate else ""
        print(f"Preflight failed during {stage}{suffix}. Raw diagnostics withheld.")
    except (OSError, ValueError, EOFError, KeyboardInterrupt, getpass.GetPassWarning):
        print(f"Preflight stopped during {stage}. Raw diagnostics withheld.")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
