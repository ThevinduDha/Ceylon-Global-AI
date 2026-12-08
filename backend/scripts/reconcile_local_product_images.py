"""Bounded local reconciliation for one exact disposable product namespace."""

import argparse
import asyncio
import os
import re
from uuid import UUID

import httpx

from app.core.config import Settings
from app.core.product_storage import ProductStorage, StorageFailure, object_key
from app.core.profile_database import (
    LocalProfileDatabase,
    open_local_profile_pool,
    profile_transaction,
)
from app.modules.products.service import business
from scripts.product_storage_cli import local_storage_secret
from scripts.smoke_local_supabase_auth import SmokeTestError, read_local_database_json
from scripts.verify_local_profile_runtime_access import verify_ports

MAX_BATCH = 25


def inventory(email: str, business_id: UUID, product_id: UUID):
    if not re.fullmatch(r"product-verify-[0-9a-f]{32}@example\.test", email):
        raise SmokeTestError(
            "Reconciliation requires an exact disposable product fixture email."
        )
    prefix = f"{business_id}/{product_id}/"
    data = read_local_database_json(
        rf"""WITH owner AS (
            SELECT b.owner_profile_id
            FROM public.business_profiles b JOIN auth.users u ON u.id = b.owner_profile_id
            WHERE b.id = '{business_id}'::uuid AND u.email = '{email}'
        )
        SELECT json_build_object(
          'owner', (SELECT owner_profile_id FROM owner),
          'expired_reservations', (
            SELECT count(*) FROM public.product_images i, owner
            WHERE i.business_id = '{business_id}' AND i.product_id = '{product_id}'
              AND i.state = 'pending' AND i.lease_expires_at <= clock_timestamp()
          ),
          'keys', (SELECT COALESCE(json_agg(name), '[]'::json) FROM (
            SELECT o.name FROM storage.objects o CROSS JOIN owner
            LEFT JOIN public.product_images i ON i.object_key = o.name
            WHERE o.bucket_id = 'product-images'
              AND starts_with(o.name, '{prefix}')
              AND o.name ~ '^[0-9a-f-]{{36}}/[0-9a-f-]{{36}}/[0-9a-f-]{{36}}\.webp$'
              AND o.created_at < clock_timestamp() - interval '24 hours'
              AND (i.id IS NULL OR (i.state = 'retired' AND i.retired_at < clock_timestamp() - interval '24 hours'))
            ORDER BY o.created_at, o.name
            LIMIT {MAX_BATCH}
          ) AS candidates)
        );""",
        "Local product Storage inventory",
    )
    if not data.get("owner"):
        raise SmokeTestError(
            "The business does not belong to the exact disposable fixture."
        )
    for key in data["keys"]:
        if not object_key(key).startswith(prefix):
            raise SmokeTestError(
                "The candidate is outside the selected product namespace."
            )
    return data


async def apply(
    email: str,
    business_id: UUID,
    product_id: UUID,
    owner: UUID,
    approved_keys: set[str],
):
    settings = Settings()
    async with (
        open_local_profile_pool(
            LocalProfileDatabase(settings.profile_db_password)
        ) as pool,
        profile_transaction(pool, owner) as connection,
    ):
        if await business(connection, owner, lock=True) != business_id:
            raise SmokeTestError(
                "The disposable fixture no longer owns the selected business."
            )
        await connection.execute(
            "UPDATE public.product_images SET state = 'retired' "
            "WHERE business_id = %s AND product_id = %s AND state = 'pending' "
            "AND lease_expires_at <= clock_timestamp()",
            (business_id, product_id),
        )
    # New keys are never reused. A retired row cannot become ready. Re-read
    # the approved, age-qualified candidate set before attempting deletion.
    current = inventory(email, business_id, product_id)
    removed = failed = 0
    async with httpx.AsyncClient(
        timeout=8, trust_env=False, follow_redirects=False
    ) as http:
        adapter = ProductStorage(http, local_storage_secret())
        for key in current["keys"]:
            if key not in approved_keys:
                continue
            try:
                await adapter.remove(key)
                removed += 1
            except StorageFailure:
                failed += 1
    print(
        f"Storage deletions acknowledged: {removed}; unresolved: {failed}. Repeat inventory after a failure."
    )
    return int(failed > 0)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fixture-email", required=True)
    parser.add_argument("--business-id", type=UUID, required=True)
    parser.add_argument("--product-id", type=UUID, required=True)
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Apply the exact reviewed disposable scope.",
    )
    parser.add_argument(
        "--approved-key",
        action="append",
        default=[],
        help="Repeat for each approved object key.",
    )
    args = parser.parse_args()
    if os.name == "nt":
        os.environ["DOCKER_HOST"] = "npipe:////./pipe/docker_engine"
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    try:
        if not args.business_id.int or not args.product_id.int:
            raise SmokeTestError("Supply exact nonzero fixture identifiers.")
        verify_ports()
        candidates = inventory(args.fixture_email, args.business_id, args.product_id)
        print(f"Expired reservations: {candidates['expired_reservations']}")
        for key in candidates["keys"]:
            print(key)
        if args.apply:
            approved = set(args.approved_key)
            if not approved <= set(candidates["keys"]):
                raise SmokeTestError(
                    "An approved key is outside the current candidate set."
                )
            return asyncio.run(
                apply(
                    args.fixture_email,
                    args.business_id,
                    args.product_id,
                    UUID(candidates["owner"]),
                    approved,
                )
            )
        return 0
    except SmokeTestError as exc:
        print(exc)
        return 1
    except Exception as exc:  # noqa: BLE001 - keep configuration and provider details private
        print(f"Local reconciliation stopped ({type(exc).__name__}).")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
