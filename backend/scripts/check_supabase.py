import argparse
import re

import httpx

from app.core.config import Settings
from app.core.supabase import SupabaseConfigurationError, get_supabase_config


def check_supabase(
    http: httpx.Client,
    publishable_key: str,
    table: str | None = None,
    column: str | None = None,
) -> int:
    try:
        baseline = http.get("/auth/v1/settings")
    except httpx.HTTPError:
        print("API reachability: failed to receive an HTTPS response.")
        print("Key acceptance and database query: skipped.")
        return 1

    print(f"API reachability: received HTTP {baseline.status_code}.")
    try:
        auth = http.get("/auth/v1/settings", headers={"apikey": publishable_key})
        settings = auth.json() if auth.status_code == 200 else None
    except (httpx.HTTPError, ValueError):
        print("Key acceptance: could not verify the Auth settings response.")
        print("Database query: skipped.")
        return 1

    if (
        baseline.status_code not in (401, 403)
        or not isinstance(settings, dict)
        or not isinstance(settings.get("external"), dict)
    ):
        print(f"Key acceptance: not confirmed (HTTP {auth.status_code} with key).")
        print("Database query: skipped.")
        return 1

    print("Key acceptance: confirmed by the Auth settings endpoint.")
    if table is None:
        print("Database query: skipped. Supply an approved table and column to query.")
        return 0

    try:
        result = http.head(
            f"/rest/v1/{table}",
            headers={"apikey": publishable_key, "Accept-Profile": "public"},
            params={"select": column, "limit": 1},
        )
    except httpx.HTTPError:
        print("Database query: failed to receive an HTTPS response.")
        return 1

    if result.status_code not in (200, 206) or "content-range" not in result.headers:
        print(f"Database query: not verified (HTTP {result.status_code}).")
        return 1

    print("Database query: read-only HEAD SELECT succeeded. No rows were printed.")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Read-only Supabase connectivity checks."
    )
    parser.add_argument("--table", help="Approved existing table in the public schema")
    parser.add_argument("--column", help="Approved non-sensitive column on that table")
    args = parser.parse_args()

    if (args.table is not None or args.column is not None) and not all(
        value and re.fullmatch(r"[a-z_][a-z0-9_]*", value)
        for value in (args.table, args.column)
    ):
        parser.error("--table and --column must both be lowercase SQL identifiers")

    try:
        url, key = get_supabase_config(Settings())
    except SupabaseConfigurationError as error:
        print(error)
        return 1

    with httpx.Client(base_url=url, timeout=10, follow_redirects=False) as http:
        return check_supabase(http, key, args.table, args.column)


if __name__ == "__main__":
    raise SystemExit(main())
