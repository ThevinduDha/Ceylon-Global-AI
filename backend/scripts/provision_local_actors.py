"""Trusted loopback-only actor provisioning. Never run during a shared schema review."""

import argparse
import re
from uuid import UUID

import httpx

from app.core.config import Settings
from scripts.smoke_local_supabase_auth import (
    API_URL,
    SmokeTestError,
    read_cli_key,
    read_command_json,
    read_hidden,
    read_local_database_json,
)
from scripts.verify_local_profile_runtime_access import PSQL, ROOT

DEMO = ("artisan", "buyer", "operator")
FIXTURE = "cgai-h7-demo-v1"
# The ordinary local DBA login cannot execute the closed actor grant or set
# the restricted profile role. Keep the checkout-local socket target.
ACTOR_PSQL = PSQL.copy()
ACTOR_PSQL[ACTOR_PSQL.index("-U") + 1] = "supabase_admin"


def ensure_local(settings: Settings, demo: bool) -> None:
    if (
        settings.environment != "development"
        or not settings.local_auth
        or not settings.local_actor_access
        or settings.local_supabase_url != API_URL
        or (demo and not settings.local_demo_accounts)
    ):
        raise SmokeTestError("Local actor provisioning is disabled")
    read_cli_key()
    schema = read_local_database_json(
        "SELECT json_build_object('ready', to_regclass('app_access.actor_accounts') IS NOT NULL);",
        "Actor provisioning target",
    )
    if schema != {"ready": True}:
        raise SmokeTestError("The approved actor migration is required")


def assign(subject: UUID, role: str, reason: str) -> None:
    if role not in DEMO or reason not in ("trusted_provision", "demo_provision"):
        raise ValueError()
    result = read_command_json(
        [
            *ACTOR_PSQL,
            "-c",
            f"SELECT json_build_object('assigned', app_access.assign_reviewed_actor('{subject}', '{role}', '{reason}'));",
        ],
        ROOT,
        "Trusted actor assignment",
    )
    if result != {"assigned": True}:
        raise SmokeTestError(
            "The verified identity is unavailable or has a conflicting role"
        )


def demo_subject(client: httpx.Client, key: str, role: str) -> UUID:
    email = f"{role}@demo.example"
    existing = read_local_database_json(
        f"""SELECT COALESCE((SELECT json_build_object('id', id, 'owned',
                 raw_app_meta_data @> '{{"cgai_fixture":"{FIXTURE}"}}'::jsonb)
             FROM auth.users WHERE lower(email) = '{email}'), '{{}}'::json);""",
        "Locate exact demo identity",
    )
    if existing:
        if existing["owned"] is not True:
            raise SmokeTestError(
                "A demo address already belongs to an unmarked identity"
            )
        return UUID(existing["id"])
    password = read_hidden(f"New private {role} demo password")
    if not 12 <= len(password.encode()) <= 72:
        raise SmokeTestError("Use a password of 12 to 72 UTF-8 bytes")
    response = client.post(
        API_URL + "/auth/v1/admin/users",
        headers={"apikey": key},
        json={
            "email": email,
            "password": password,
            "email_confirm": True,
            "app_metadata": {"cgai_fixture": FIXTURE},
        },
    )
    if not response.is_success:
        raise SmokeTestError("The local Auth administrator rejected fixture creation")
    data = response.json()
    if (
        data.get("email") != email
        or data.get("app_metadata", {}).get("cgai_fixture") != FIXTURE
    ):
        raise SmokeTestError("Local Auth returned an unexpected demo identity")
    return UUID(data["id"])


def seed_artisan(subject: UUID) -> None:
    result = read_command_json(
        [
            *ACTOR_PSQL,
            "-c",
            f"""
            BEGIN;
            SET LOCAL ROLE cgai_profile_login;
            DO $fixture$
            BEGIN
                PERFORM set_config('cgai.profile_user_id', '{subject}', true);
                IF NOT app_access.require_active_artisan(true) THEN
                    RAISE EXCEPTION 'Demo artisan is unavailable';
                END IF;
                INSERT INTO public.profiles (id, full_name)
                VALUES ('{subject}', 'Demo Artisan') ON CONFLICT (id) DO NOTHING;
                INSERT INTO public.business_profiles
                    (owner_profile_id, name, business_type, district_code, business_stage, primary_craft)
                VALUES ('{subject}', 'Indigo Loom Studio (fictional demo)', 'small_business', 'galle', 'selling', 'batik')
                ON CONFLICT (owner_profile_id) DO NOTHING;
            END
            $fixture$;
            COMMIT;
            SELECT json_build_object('ready', true);
        """,
        ],
        ROOT,
        "Seed only the marked demo artisan",
    )
    if result != {"ready": True}:
        raise SmokeTestError("The demo business could not be prepared")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=("operator", "demo"))
    parser.add_argument("--apply", action="store_true", required=True)
    args = parser.parse_args()
    try:
        ensure_local(Settings(), args.mode == "demo")
        if args.mode == "operator":
            subject = UUID(read_hidden("Approved verified operator Auth UUID"))
            assign(subject, "operator", "trusted_provision")
            print("Verified operator role is active.")
        else:
            key = read_hidden("Approved checkout-local Supabase administrative key")
            if not re.fullmatch(r"sb_secret_[A-Za-z0-9_-]{16,}", key):
                raise SmokeTestError("Use the approved modern local administrative key")
            with httpx.Client(
                timeout=8, trust_env=False, follow_redirects=False
            ) as client:
                for role in DEMO:
                    subject = demo_subject(client, key, role)
                    assign(subject, role, "demo_provision")
                    if role == "artisan":
                        seed_artisan(subject)
                    print(f"{role.capitalize()} demo fixture is ready.")
        return 0
    except SmokeTestError as exc:
        print(str(exc))
        return 1
    except (ValueError, KeyError, TypeError, httpx.HTTPError):
        print("Local actor provisioning stopped.")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
