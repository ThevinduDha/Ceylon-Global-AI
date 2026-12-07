"""Opt-in live browser verification with disposable local signups."""

import os
import secrets
import shutil
import socket
import subprocess
import sys
import time
from contextlib import contextmanager
from uuid import UUID, uuid4

import httpx

from app.core.config import Settings
from scripts.smoke_local_supabase_auth import (
    API_URL,
    MAILPIT_URL,
    SmokeTestError,
    read_cli_key,
    read_local_database_json,
)
from scripts.verify_local_business_onboarding import (
    cleanup_accounts,
    mail_ids,
    snapshot,
)
from scripts.verify_local_otp_lifecycle import check_mailpit_configuration
from scripts.verify_local_profile_runtime_access import ROOT, require, verify_ports

FRONTEND = ROOT / "frontend"


@contextmanager
def server(command, directory, environment, url):
    process = subprocess.Popen(
        command,
        cwd=directory,
        env=environment,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        creationflags=subprocess.CREATE_NEW_PROCESS_GROUP | subprocess.CREATE_NO_WINDOW,
    )
    try:
        deadline = time.monotonic() + 45
        with httpx.Client(trust_env=False, follow_redirects=False, timeout=3) as http:
            while time.monotonic() < deadline and process.poll() is None:
                try:
                    if http.get(url).status_code == 200:
                        break
                except httpx.HTTPError:
                    pass
                time.sleep(0.3)
            else:
                raise SmokeTestError(
                    "A local browser verification service did not start"
                )
        yield
    finally:
        if process.poll() is None:
            subprocess.run(
                ["taskkill", "/PID", str(process.pid), "/T", "/F"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                check=False,
                timeout=10,
            )
            process.wait(timeout=10)


def check_ports():
    for port in (3000, 8000):
        with socket.socket() as listener:
            try:
                listener.bind(("127.0.0.1", port))
            except OSError:
                raise SmokeTestError(
                    f"Local port {port} is in use; preserve the existing service"
                ) from None


def find_fixtures(emails):
    # Addresses come only from uuid4 hex values generated in this run.
    targets = ", ".join(f"'{email}'" for email in emails)
    return read_local_database_json(
        f"""SELECT coalesce(json_object_agg(email, id), '{{}}'::json)
        FROM auth.users WHERE email IN ({targets});""",
        "Exact synthetic browser fixture lookup",
    )


def main():
    if sys.argv[1:] != ["--local-disposable"]:
        print(
            "Use --local-disposable to run browser verification and exact fixture cleanup."
        )
        return 2
    os.environ["DOCKER_HOST"] = "npipe:////./pipe/docker_engine"
    os.environ.pop("DOCKER_CONTEXT", None)
    try:
        check_ports()
        verify_ports()
        check_mailpit_configuration()
        key = read_cli_key()
        settings = Settings()
        require(
            settings.environment == "development"
            and bool(settings.profile_db_password.get_secret_value()),
            "Use the existing ignored development SCRAM configuration",
        )
        node = shutil.which("node")
        require(node is not None, "Node is unavailable")
        emails = [f"business-verify-{uuid4().hex}@example.test" for _ in range(2)]
        baseline = snapshot()
        require(not find_fixtures(emails), "Synthetic Auth fixtures already exist")

        backend_env = dict(
            os.environ,
            CEYLON_LOCAL_AUTH="true",
            CEYLON_LOCAL_SUPABASE_URL=API_URL,
            CEYLON_LOCAL_SUPABASE_PUBLISHABLE_KEY=key,
        )
        frontend_env = dict(
            os.environ,
            NEXT_TELEMETRY_DISABLED="1",
            NEXT_PUBLIC_CEYLON_LOCAL_AUTH="1",
            NEXT_PUBLIC_LOCAL_SUPABASE_URL=API_URL,
            NEXT_PUBLIC_LOCAL_SUPABASE_PUBLISHABLE_KEY=key,
            CEYLON_API_ORIGIN="http://127.0.0.1:8000",
        )
        test_env = dict(
            frontend_env,
            CEYLON_ONBOARDING_BROWSER="1",
            CEYLON_BROWSER_EMAIL_A=emails[0],
            CEYLON_BROWSER_EMAIL_B=emails[1],
            CEYLON_BROWSER_PASSWORD=secrets.token_urlsafe(28),
        )
        with httpx.Client(
            base_url=MAILPIT_URL, trust_env=False, follow_redirects=False, timeout=5
        ) as mail:
            require(
                not any(mail_ids(mail, email) for email in emails),
                "Synthetic Mailpit messages already exist",
            )
            try:
                with (
                    server(
                        [sys.executable, "-m", "scripts.run_local_api"],
                        ROOT / "backend",
                        backend_env,
                        "http://127.0.0.1:8000/health",
                    ),
                    server(
                        [
                            node,
                            "node_modules/next/dist/bin/next",
                            "dev",
                            "--hostname",
                            "127.0.0.1",
                        ],
                        FRONTEND,
                        frontend_env,
                        "http://localhost:3000/login",
                    ),
                ):
                    result = subprocess.run(
                        [
                            node,
                            "node_modules/@playwright/test/cli.js",
                            "test",
                            "--config",
                            "playwright.onboarding.config.ts",
                        ],
                        cwd=FRONTEND,
                        env=test_env,
                        check=False,
                        timeout=210,
                    )
            finally:
                created = find_fixtures(emails)
                require(set(created).issubset(emails), "Unexpected Auth fixture owner")
                cleanup_accounts(
                    {email: UUID(identity) for email, identity in created.items()}
                )
                ids = sorted(set().union(*(mail_ids(mail, email) for email in emails)))
                if ids:
                    deletion = mail.request(
                        "DELETE", "/api/v1/messages", json={"IDs": ids}
                    )
                    require(
                        deletion.is_success
                        and not any(mail_ids(mail, email) for email in emails),
                        "Exact Mailpit cleanup could not be confirmed",
                    )
                require(
                    snapshot() == baseline,
                    "Existing Auth, profile or business rows changed",
                )
                print(
                    f"Cleaned {len(created)} exact Auth accounts and {len(ids)} Mailpit messages. Existing rows preserved."
                )
        return result.returncode
    except SmokeTestError as exc:
        print(exc)
    except Exception as exc:  # noqa: BLE001 - avoid printing provider or subprocess details
        print(f"Browser verification stopped ({type(exc).__name__}).")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
