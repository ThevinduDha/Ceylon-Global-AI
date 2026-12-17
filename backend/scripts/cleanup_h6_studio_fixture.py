"""Audit or remove one exact H6 Studio verification fixture from local Supabase."""

import argparse
import json
from uuid import UUID

from scripts.smoke_local_supabase_auth import (
    read_command_json,
    read_local_database_json,
)
from scripts.verify_local_profile_runtime_access import PSQL, ROOT, require


def audit(owner: UUID, business: UUID, product: UUID, image: UUID) -> dict:
    return read_local_database_json(
        f"""
        SELECT json_build_object(
            'auth', (SELECT count(*) FROM auth.users WHERE id = '{owner}'),
            'profiles', (SELECT count(*) FROM public.profiles WHERE id = '{owner}'),
            'businesses', (SELECT count(*) FROM public.business_profiles
                           WHERE id = '{business}' OR owner_profile_id = '{owner}'),
            'products', (SELECT count(*) FROM public.products
                         WHERE id = '{product}' OR business_id = '{business}'),
            'images', (SELECT count(*) FROM public.product_images
                       WHERE id = '{image}' OR business_id = '{business}'),
            'analyses', (SELECT count(*) FROM product_ai.analyses WHERE business_id = '{business}'),
            'embeddings', (SELECT count(*) FROM product_ai.embeddings WHERE business_id = '{business}'),
            'storage', (SELECT count(*) FROM storage.objects
                        WHERE bucket_id = 'product-images' AND name LIKE '{business}/%')
        );
        """,
        "Exact Studio fixture audit",
    )


def cleanup(owner: UUID, business: UUID, product: UUID, image: UUID) -> dict:
    before = audit(owner, business, product, image)
    if not any(before.values()):
        return before
    require(
        all(
            before[key] == 1
            for key in ("auth", "profiles", "businesses", "products", "images")
        )
        and before["storage"] == 0,
        "Unexpected Studio fixture inventory or Storage still present",
    )
    result = read_command_json(
        [
            *PSQL,
            "-c",
            f"""
            BEGIN;
            SET LOCAL lock_timeout = '2s';
            DO $cleanup$
            BEGIN
                PERFORM 1
                FROM auth.users u
                JOIN public.profiles pr ON pr.id = u.id
                JOIN public.business_profiles b ON b.owner_profile_id = pr.id
                JOIN public.products p ON p.business_id = b.id
                JOIN public.product_images i ON (i.business_id, i.product_id) = (b.id, p.id)
                WHERE (u.id, b.id, p.id, i.id) = ('{owner}', '{business}', '{product}', '{image}')
                  AND u.email ~ '^business-verify-[a-f0-9]{{32}}@example[.]test$'
                  AND pr.full_name = 'Fictional H6 Resume Artisan'
                  AND b.name ~ '^H6 Resume Artisan [a-f0-9]{{8}}$'
                  AND p.name = 'Indigo Tide Batik Scarf'
                  AND i.alt_text = 'Synthetic indigo batik scarf study'
                  AND i.state = 'retired'
                FOR UPDATE OF u, pr, b, p, i;
                IF NOT FOUND
                    OR EXISTS (SELECT FROM public.products WHERE business_id = '{business}' AND id <> '{product}')
                    OR EXISTS (SELECT FROM public.product_images WHERE business_id = '{business}' AND id <> '{image}')
                    OR EXISTS (SELECT FROM public.portfolios WHERE business_id = '{business}')
                    OR EXISTS (SELECT FROM storage.objects
                               WHERE bucket_id = 'product-images' AND name LIKE '{business}/%')
                THEN
                    RAISE EXCEPTION 'Studio fixture identity or dependencies differ';
                END IF;
                DELETE FROM product_ai.embeddings
                WHERE (business_id, product_id, image_id) = ('{business}', '{product}', '{image}');
                DELETE FROM product_ai.analyses
                WHERE (business_id, product_id, image_id) = ('{business}', '{product}', '{image}');
                DELETE FROM auth.users WHERE id = '{owner}';
                IF NOT FOUND THEN
                    RAISE EXCEPTION 'Studio fixture owner disappeared';
                END IF;
            END
            $cleanup$;
            COMMIT;
            SELECT json_build_object('deleted', 1);
            """,
        ],
        ROOT,
        "Guarded Studio fixture cleanup",
    )
    require(
        result == {"deleted": 1}, "Studio fixture account deletion was not confirmed"
    )
    after = audit(owner, business, product, image)
    require(not any(after.values()), "Studio fixture rows remain")
    return after


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("owner", "business", "product", "image"):
        parser.add_argument(name, type=UUID)
    parser.add_argument(
        "--apply", action="store_true", help="Remove the verified fixture"
    )
    args = parser.parse_args()
    operation = cleanup if args.apply else audit
    print(json.dumps(operation(args.owner, args.business, args.product, args.image)))


if __name__ == "__main__":
    main()
