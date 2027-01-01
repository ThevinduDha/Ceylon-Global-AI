"""Provision a separate, fresh Docker demo; never alter an existing database.

Stop the original local services first, without deleting their containers or volumes.
The new project uses the application's existing approved loopback ports. No cloud
commands, record deletion, resets, or changes to the original configuration occur.
"""

import argparse
import json
import re
import secrets
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PROJECT = "Ceylon-Password-Demo"
DATABASE = "supabase_db_" + PROJECT
STACK = ROOT / "backend/test-results/password-demo-supabase"


def command(args, data=None, *, timeout=60):
    result = subprocess.run(
        args,
        input=data,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
        check=False,
    )
    if result.returncode:
        # CLI status/start and database failures may contain credentials.
        raise RuntimeError("Local demo command failed; raw output withheld.")
    return result.stdout


def database(statement, *, admin=False):
    return command(
        [
            "docker",
            "exec",
            "-i",
            DATABASE,
            "psql",
            "-XwqAt",
            "-v",
            "ON_ERROR_STOP=1",
            "-h",
            "/var/run/postgresql",
            "-U",
            "supabase_admin" if admin else "postgres",
            "-d",
            "postgres",
        ],
        statement,
    )


def update_environment(path, values):
    lines = path.read_text(encoding="utf-8-sig").splitlines() if path.exists() else []
    lines = [line for line in lines if line.split("=", 1)[0].strip() not in values]
    lines.extend(f"{key}={value}" for key, value in values.items())
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--supabase-cli", required=True, type=Path)
    parser.add_argument(
        "--resume-empty",
        action="store_true",
        help="Resume only if the owned demo database still has no application migrations.",
    )
    parser.add_argument(
        "--finish-config",
        action="store_true",
        help="Finish credentials only for this owned demo after all migrations, before any user signup.",
    )
    args = parser.parse_args()
    args.resume_empty = args.resume_empty or args.finish_config
    if STACK.exists() and not args.resume_empty:
        raise RuntimeError("Demo directory already exists; refusing to replace it.")
    names = command(["docker", "ps", "-a", "--format", "{{.Names}}"])
    if DATABASE in names.splitlines() and not args.resume_empty:
        raise RuntimeError("Demo database already exists; refusing to initialize it.")
    config = (ROOT / "supabase/config.jsonc").read_text(encoding="utf-8")
    config = config.replace(
        '"project_id": "Ceylon-Global-AI"', f'"project_id": "{PROJECT}"'
    )
    config = config.replace(
        '"enable_confirmations": true', '"enable_confirmations": false', 1
    )
    config = re.sub(
        r'("migrations":\s*\{\s*//[^\n]*\n\s*"enabled": )true',
        r"\g<1>false",
        config,
        count=1,
    )
    if f'"project_id": "{PROJECT}"' not in config or not re.search(
        r'"migrations":\s*\{\s*//[^\n]*\n\s*"enabled": false', config
    ):
        raise RuntimeError("Unexpected local configuration; no containers started.")
    if not args.resume_empty:
        (STACK / "supabase").mkdir(parents=True)
        (STACK / "supabase/config.jsonc").write_text(config, encoding="utf-8")
        shutil.copytree(ROOT / "supabase/templates", STACK / "supabase/templates")
    cli = str(args.supabase_cli.resolve())
    command(
        [
            cli,
            "start",
            "--workdir",
            str(STACK),
            "--exclude",
            "realtime,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor",
        ],
        timeout=600,
    )
    labels = json.loads(
        command(["docker", "inspect", "--format", "{{json .Config.Labels}}", DATABASE])
    )
    if (
        labels.get("com.supabase.cli.project") != PROJECT
        or Path(labels["com.supabase.cli.workdir"]).resolve() != STACK.resolve()
    ):
        raise RuntimeError("Unexpected database ownership; no migrations applied.")
    if args.finish_config:
        versions = [
            path.name.split("_", 1)[0]
            for path in sorted((ROOT / "supabase/migrations").glob("*.sql"))
        ]
        actual = database(
            "SELECT version FROM supabase_migrations.schema_migrations ORDER BY version;"
        ).splitlines()
        if (
            actual != versions
            or database("SELECT count(*) FROM auth.users;").strip() != "0"
        ):
            raise RuntimeError(
                "Only the fully migrated demo with no users may finish configuration."
            )
        migrations = versions
    else:
        if not database(
            "SELECT to_regclass('supabase_migrations.schema_migrations');"
        ).strip():
            if (
                database("SELECT to_regnamespace('app_access');").strip()
                or database("SELECT to_regclass('public.profiles');").strip()
            ):
                raise RuntimeError(
                    "Application objects already exist; refusing initialization."
                )
            database(
                "CREATE SCHEMA IF NOT EXISTS supabase_migrations; CREATE TABLE supabase_migrations.schema_migrations(version text PRIMARY KEY);"
            )
        if (
            database(
                "SELECT count(*) FROM supabase_migrations.schema_migrations;"
            ).strip()
            != "0"
        ):
            raise RuntimeError("Database is not fresh; refusing to change it.")
        database(
            (
                ROOT / "supabase/verification/harden_staging_postgres_defaults.sql"
            ).read_text(encoding="utf-8")
        )
        migrations = sorted((ROOT / "supabase/migrations").glob("*.sql"))
        for path in migrations:
            version = path.name.split("_", 1)[0]
            if not version.isdigit():
                raise RuntimeError("Unexpected migration version.")
            source = path.read_text(encoding="utf-8").strip()
            if source.startswith("BEGIN;"):
                source = source.removeprefix("BEGIN;").removesuffix("COMMIT;")
            database(
                f"BEGIN;\n{source}\nINSERT INTO supabase_migrations.schema_migrations(version) VALUES ('{version}');\nCOMMIT;"
            )
            print("PASS fresh demo migration " + version, flush=True)
    for login, reader in [
        ("cgai_regulatory_login", "cgai_regulatory_reader"),
        ("cgai_retrieval_login", "cgai_evidence_reader"),
    ]:
        if (
            database(f"SELECT count(*) FROM pg_roles WHERE rolname='{login}';").strip()
            == "0"
        ):
            database(
                f"CREATE ROLE {login} NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS INHERIT;"
            )
        database(
            f"GRANT {reader} TO {login} WITH ADMIN FALSE, INHERIT TRUE, SET FALSE; GRANT CONNECT ON DATABASE postgres TO {login};"
        )
    roles = {
        "PROFILE": "cgai_profile_login",
        "PUBLICATION": "cgai_publication_login",
        "MARKET": "cgai_market_reader",
        "RETRIEVAL": "cgai_retrieval_login",
        "REGULATORY": "cgai_regulatory_login",
        "ACTOR_LOOKUP": "cgai_actor_lookup_login",
        "ACTOR_ENROL": "cgai_actor_enrol_login",
        "BUYER": "cgai_buyer_login",
        "OPERATOR": "cgai_operator_login",
        "PAYMENT": "cgai_payment_login",
    }
    credentials = {}
    for key, role in roles.items():
        password = secrets.token_hex(32)
        # Fixed role names and hex-only passwords; never emit SQL or secrets.
        database(
            f"BEGIN; SET LOCAL password_encryption='scram-sha-256'; SET LOCAL log_statement='none'; SET LOCAL log_duration=off; SET LOCAL log_min_duration_statement=-1; SET LOCAL log_min_duration_sample=-1; SET LOCAL log_transaction_sample_rate=0; SET LOCAL log_min_error_statement='panic'; SET LOCAL pgaudit.log='none'; SET LOCAL pg_stat_statements.track_utility=off; SET LOCAL track_activities=off; ALTER ROLE {role} LOGIN PASSWORD '{password}'; COMMIT;",
            admin=True,
        )
        credentials[f"CEYLON_{key}_DB_PASSWORD"] = password
    status = json.loads(command([cli, "status", "--workdir", str(STACK), "-o", "json"]))
    key = status.get("PUBLISHABLE_KEY", "")
    if status.get("API_URL") != "http://127.0.0.1:54321" or not re.fullmatch(
        r"sb_publishable_[A-Za-z0-9_-]+", key
    ):
        raise RuntimeError("Unexpected demo gateway configuration.")
    coordinator = secrets.token_hex(32)
    common = {
        "CEYLON_HOSTED_STAGING": "false",
        "CEYLON_STAGING_PASSWORD_SIGNUP": "false",
        "CEYLON_LOCAL_PASSWORD_SIGNUP": "true",
        "CEYLON_LOCAL_ACTOR_ACCESS": "true",
        "CEYLON_ACTOR_ENROLMENT_KEY": coordinator,
    }
    update_environment(
        ROOT / "backend/.env",
        {
            **common,
            **credentials,
            "CEYLON_ENVIRONMENT": "development",
            "CEYLON_LOCAL_AUTH": "true",
            "CEYLON_LOCAL_SUPABASE_URL": "http://127.0.0.1:54321",
            "CEYLON_LOCAL_SUPABASE_PUBLISHABLE_KEY": key,
            "CEYLON_LOCAL_PRODUCT_STORAGE_SECRET": status["SECRET_KEY"],
            "CEYLON_PUBLICATION_SIGNING_KEY": secrets.token_hex(32),
            "CEYLON_PAYMENT_SIMULATION_ENABLED": "true",
            "CEYLON_PAYHERE_SANDBOX_ENABLED": "false",
        },
    )
    update_environment(
        ROOT / "frontend/.env.local",
        {
            **common,
            "NEXT_PUBLIC_CEYLON_LOCAL_AUTH": "1",
            "NEXT_PUBLIC_LOCAL_SUPABASE_URL": "http://127.0.0.1:54321",
            "NEXT_PUBLIC_LOCAL_SUPABASE_PUBLISHABLE_KEY": key,
            "NEXT_PUBLIC_API_BASE_URL": "http://127.0.0.1:8000",
            "CEYLON_API_ORIGIN": "http://127.0.0.1:8000",
        },
    )
    print(
        f"PASS {len(migrations)} migrations in {PROJECT}; server-only environment files configured."
    )


if __name__ == "__main__":
    main()
