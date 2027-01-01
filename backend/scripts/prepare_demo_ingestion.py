"""Provision the existing restricted ingestion capability in the isolated demo only."""

import argparse
import json
import os
import secrets
import subprocess
from pathlib import Path

import psycopg
from dotenv import dotenv_values

from app.modules.ingestion import IngestionError, LocalRuns
from scripts.prepare_password_demo import (
    DATABASE,
    PROJECT,
    ROOT,
    command,
    database,
    update_environment,
)


def require_local_demo() -> None:
    """Verify the isolated target before provisioning or read-only acceptance."""
    docker = Path(os.environ["LOCALAPPDATA"]) / "Programs/DockerDesktop/resources/bin"
    os.environ["PATH"] = str(docker) + os.pathsep + os.environ["PATH"]
    env = dotenv_values(ROOT / "backend/.env", interpolate=False)
    if (
        env.get("CEYLON_LOCAL_AUTH") != "true"
        or env.get("CEYLON_LOCAL_SUPABASE_URL") != "http://127.0.0.1:54321"
        or env.get("CEYLON_HOSTED_STAGING") != "false"
    ):
        raise RuntimeError("The isolated local demo configuration is required.")
    inspect = json.loads(command(["docker", "inspect", DATABASE]))[0]
    if (
        inspect["Config"]["Labels"].get("com.supabase.cli.project") != PROJECT
        or not inspect["State"]["Running"]
        or not any(
            binding["HostPort"] == "54322"
            for binding in inspect["NetworkSettings"]["Ports"].get("5432/tcp", [])
        )
    ):
        raise RuntimeError("Unexpected database target; no change made.")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--local-demo", action="store_true", required=True)
    parser.parse_args()
    require_local_demo()
    file = ROOT / "backend/.env.ingestion"
    if file.exists():
        raise RuntimeError("An ingestion environment already exists; preserve it.")
    existing = database(
        "SELECT EXISTS(SELECT FROM pg_roles WHERE rolname='cgai_ingestion_login');"
    ).strip()
    if existing != "f":
        raise RuntimeError("An ingestion role already exists; review it separately.")
    password = secrets.token_hex(32)
    database(
        "BEGIN; SET LOCAL password_encryption='scram-sha-256'; "
        "SET LOCAL log_statement='none'; SET LOCAL log_duration=off; "
        "SET LOCAL log_min_duration_statement=-1; SET LOCAL log_min_duration_sample=-1; "
        "SET LOCAL log_transaction_sample_rate=0; SET LOCAL log_min_error_statement='panic'; "
        "SET LOCAL pgaudit.log='none'; SET LOCAL pg_stat_statements.track_utility=off; "
        "SET LOCAL track_activities=off; "
        "CREATE ROLE cgai_ingestion_login LOGIN INHERIT NOSUPERUSER NOCREATEDB "
        f"NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '{password}'; "
        "GRANT cgai_evidence_writer TO cgai_ingestion_login "
        "WITH ADMIN FALSE, INHERIT TRUE, SET FALSE; "
        "GRANT CONNECT ON DATABASE postgres TO cgai_ingestion_login; COMMIT;",
        admin=True,
    )
    update_environment(file, {"CEYLON_EVIDENCE_DB_PASSWORD": password})
    runs = LocalRuns.connect()
    try:
        source = runs.source("world-bank-wdi")
        if source.authorization_status != "verified":
            raise RuntimeError("Reviewed source permission unavailable.")
    finally:
        runs.connection.close()
    print(
        "PASS isolated demo ingestion login; existing writer capability only; secret saved locally."
    )


if __name__ == "__main__":
    try:
        main()
    except (
        OSError,
        RuntimeError,
        ValueError,
        KeyError,
        IndexError,
        IngestionError,
        psycopg.Error,
        subprocess.SubprocessError,
    ):
        raise SystemExit(
            "Demo ingestion preparation did not complete; credentials and raw diagnostics withheld."
        ) from None
