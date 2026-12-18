"""First managed migration of the approved empty Singapore staging database."""

import argparse
import getpass
import os
import re
from pathlib import Path

import psycopg

from app.core.staging import StagingDatabaseTarget

ROOT = Path(__file__).resolve().parents[2]
PROJECT = "xxclfpqjyhyocwzxswtt"


def migration_body(path: Path) -> str:
    source = path.read_text(encoding="utf-8").strip()
    lines = source.splitlines()
    first = next(
        index
        for index, line in enumerate(lines)
        if line.strip() and not line.lstrip().startswith("--")
    )
    if lines[first].strip() == "BEGIN;":
        if lines[-1].strip() != "COMMIT;":
            raise RuntimeError(f"Unexpected transaction wrapper: {path.name}")
        source = "\n".join(lines[:first] + lines[first + 1 : -1])
    return source


def require(connection, query: str, message: str) -> None:
    if connection.execute(query).fetchone() != (True,):
        raise RuntimeError(message)


def preflight(connection) -> None:
    if not connection.pgconn.ssl_in_use:
        raise RuntimeError("Client TLS is required")
    require(
        connection,
        "SELECT current_database() = 'postgres' AND current_user = 'postgres' "
        "AND session_user = 'postgres' AND current_setting('server_version_num')::int >= 170000 "
        "AND (SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid())",
        "Unexpected server, role or PostgreSQL backend TLS",
    )
    require(
        connection,
        "SELECT NOT EXISTS (SELECT FROM pg_roles WHERE left(rolname, 5) = 'cgai_') "
        "AND NOT EXISTS (SELECT FROM pg_namespace WHERE nspname IN "
        "('evidence','product_ai','market_evidence','regulatory_evidence','app_access',"
        "'gallery','operations','marketplace')) AND NOT EXISTS "
        "(SELECT FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace "
        "WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','S') "
        "AND NOT EXISTS (SELECT FROM pg_depend d WHERE d.classid='pg_class'::regclass "
        "AND d.objid=c.oid AND d.deptype='e'))",
        "Application roles, schemas or relations already exist; stop and reconcile",
    )
    for relation in (
        "auth.users",
        "auth.identities",
        "auth.sessions",
        "storage.buckets",
        "storage.objects",
    ):
        require(
            connection,
            f"SELECT NOT EXISTS (SELECT FROM {relation})",
            f"{relation} is not empty",
        )
    ledger = connection.execute(
        "SELECT to_regclass('supabase_migrations.schema_migrations') IS NOT NULL"
    ).fetchone()
    if ledger == (True,):
        require(
            connection,
            "SELECT NOT EXISTS (SELECT FROM supabase_migrations.schema_migrations)",
            "Migration ledger is not empty",
        )
    require(
        connection,
        "SELECT has_schema_privilege(current_user,'auth','USAGE') "
        "AND has_column_privilege(current_user,'auth.users','id','REFERENCES') "
        "AND has_table_privilege(current_user,'auth.users','TRIGGER') "
        "AND (SELECT rolcreaterole AND (rolbypassrls OR rolsuper) FROM pg_roles WHERE rolname=current_user) "
        "AND (SELECT bool_and(has_column_privilege(current_user,'auth.users',column_name,'SELECT')) "
        "FROM unnest(ARRAY['id','email','email_confirmed_at','deleted_at','banned_until',"
        "'is_anonymous','is_sso_user','encrypted_password']) AS c(column_name))",
        "Managed postgres lacks an essential migration privilege",
    )
    require(
        connection,
        "SELECT EXISTS (SELECT FROM pg_available_extensions WHERE name='vector')",
        "pgvector is unavailable",
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--host", required=True, help="Dashboard-verified Singapore endpoint"
    )
    parser.add_argument("--ca", required=True, type=Path, help="Verified endpoint CA")
    parser.add_argument(
        "--apply", action="store_true", help="Apply after the empty-target preflight"
    )
    args = parser.parse_args()
    stage = "configuration"
    try:
        if any(name.upper().startswith("PG") for name in os.environ):
            raise RuntimeError("Clear libpq environment overrides")
        if args.host != f"db.{PROJECT}.supabase.co" and not re.fullmatch(
            r"aws-[0-9]+-ap-southeast-1\.pooler\.supabase\.com", args.host
        ):
            raise RuntimeError("Use the verified Singapore database endpoint")
        target = StagingDatabaseTarget(PROJECT, args.host, args.ca.resolve(strict=True))
        migrations = sorted((ROOT / "supabase/migrations").glob("*.sql"))
        if len(migrations) != 24:
            raise RuntimeError("Expected exactly 24 migrations")
        sources = [(path, migration_body(path)) for path in migrations]
        password = os.environ.pop(
            "CGAI_SINGAPORE_ADMIN_PASSWORD", ""
        ) or getpass.getpass("Singapore database password: ")
        with psycopg.connect(
            host=target.host,
            port=5432,
            dbname="postgres",
            user=target.connection_user("postgres"),
            password=password,
            sslmode="verify-full",
            sslrootcert=str(target.ca),
            sslcertmode="disable",
            gssencmode="disable",
            passfile=os.devnull,
            connect_timeout=10,
            autocommit=True,
            prepare_threshold=None,
        ) as connection:
            stage = "read-only preflight"
            with connection.transaction():
                connection.execute("SET TRANSACTION READ ONLY")
                connection.execute("SET LOCAL statement_timeout='20s'")
                preflight(connection)
            print(
                f"PASS empty Singapore target {PROJECT}, PostgreSQL identity and both TLS legs",
                flush=True,
            )
            for path, _ in sources:
                print(path.name, flush=True)
            if not args.apply:
                return 0
            stage = "pgvector and reviewed default ACLs"
            with connection.transaction():
                connection.execute(
                    "CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions"
                )
                require(
                    connection,
                    "SELECT EXISTS (SELECT FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace WHERE e.extname='vector' AND n.nspname='extensions')",
                    "pgvector is outside extensions",
                )
                connection.execute(
                    migration_body(
                        ROOT
                        / "supabase/verification/harden_staging_postgres_defaults.sql"
                    )
                )
                connection.execute("CREATE SCHEMA IF NOT EXISTS supabase_migrations")
                connection.execute(
                    "CREATE TABLE IF NOT EXISTS supabase_migrations.schema_migrations (version text PRIMARY KEY, statements text[], name text)"
                )
            for index, (path, source) in enumerate(sources, 1):
                stage = path.name
                version, name = path.stem.split("_", 1)
                with connection.transaction():
                    connection.execute("SET LOCAL lock_timeout='5s'")
                    connection.execute("SET LOCAL statement_timeout='120s'")
                    connection.execute(source)
                    connection.execute(
                        "INSERT INTO supabase_migrations.schema_migrations (version) VALUES (%s)",
                        (version,),
                    )
                print(f"PASS migration {index:02} {version} {name}", flush=True)
            stage = "post-migration ledger"
            recorded = connection.execute(
                "SELECT version FROM supabase_migrations.schema_migrations ORDER BY version"
            ).fetchall()
            if recorded != [(path.stem.split("_", 1)[0],) for path, _ in sources]:
                raise RuntimeError("Unexpected committed migration ledger")
            print("PASS all 24 migration versions committed", flush=True)
            stage = "essential application catalog"
            with connection.transaction():
                connection.execute("SET TRANSACTION READ ONLY")
                connection.execute(
                    (
                        ROOT / "backend/tests/sql/staging_rehearsal_catalog.sql"
                    ).read_text(encoding="utf-8")
                )
            print(
                "PASS essential RLS, runtime grants, actor triggers and payment isolation",
                flush=True,
            )
    except (RuntimeError, OSError, ValueError, psycopg.Error) as exc:
        detail = (
            exc.diag.message_primary if isinstance(exc, psycopg.Error) else str(exc)
        )
        # Connection errors can contain connection details; do not print them.
        if stage == "configuration" and isinstance(exc, psycopg.Error):
            detail = "Database connection failed"
        print(
            f"STOP at {stage}: {detail}. Inspect the ledger before any new attempt.",
            flush=True,
        )
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
