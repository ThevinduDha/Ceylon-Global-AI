"""Verify the taxonomy migration using fresh, disconnected Docker resources."""

import sys
from itertools import product
from typing import get_args
from uuid import UUID

from app.schemas.product import Category, Craft, TextileCategory, TextileCraft
from scripts.rehearse_staging import ROOT, Rehearsal

MIGRATION = (
    ROOT / "supabase/migrations/20261230100000_expand_product_craft_taxonomy.sql"
)
OWNER = "91000000-0000-4000-8000-000000000001"
OTHER = "91000000-0000-4000-8000-000000000002"
BUSINESS = "91000000-0000-4000-8000-000000000010"
OTHER_BUSINESS = "91000000-0000-4000-8000-000000000011"
SNAPSHOT = """
SELECT jsonb_build_object(
    'rows', (SELECT jsonb_agg(to_jsonb(p) ORDER BY p.id) FROM public.products p),
    'security', (SELECT jsonb_build_object('owner', relowner, 'rls', relrowsecurity,
        'force_rls', relforcerowsecurity, 'acl', relacl)
        FROM pg_class WHERE oid='public.products'::regclass),
    'columns', (SELECT jsonb_agg(jsonb_build_array(attname, attacl) ORDER BY attnum)
        FROM pg_attribute WHERE attrelid='public.products'::regclass AND attnum>0),
    'policies', (SELECT jsonb_agg(to_jsonb(p) ORDER BY polname) FROM pg_policy p
        WHERE polrelid='public.products'::regclass),
    'triggers', (SELECT jsonb_agg(to_jsonb(t) ORDER BY tgname) FROM pg_trigger t
        WHERE tgrelid='public.products'::regclass)
);
"""


def identifier(index: int) -> str:
    return str(UUID(f"91000000-0000-4000-8000-{index:012d}"))


def row(category: str, craft: str, index: int, business: str = BUSINESS) -> str:
    assert category.replace("_", "").isascii() and category.replace("_", "").isalpha()
    assert craft.replace("_", "").isascii() and craft.replace("_", "").isalpha()
    return f"""INSERT INTO public.products
        (id, business_id, create_key, create_fingerprint, name, category, craft_type, materials, colours)
        VALUES ('{identifier(index)}', '{business}', '{identifier(index + 2000)}',
        decode(repeat('ab',32),'hex'), 'Fictional taxonomy fixture {index}',
        '{category}', '{craft}', '{{}}', '{{}}');\n"""


def count_for(rehearsal: Rehearsal, identity: str) -> int:
    result = rehearsal.sql(
        "BEGIN; SELECT set_config('cgai.profile_user_id', '"
        + identity
        + "', true); SET LOCAL ROLE cgai_profile_runtime; "
        "SELECT count(*) FROM public.products; ROLLBACK;"
    )
    return int(result.splitlines()[-1])


def main() -> None:
    if sys.argv[1:] != ["--disposable"] or not __debug__:
        raise SystemExit(
            "Use --disposable with assertions enabled for isolated resources only."
        )
    rehearsal = Rehearsal()
    try:
        rehearsal.start_database()
        rehearsal.bootstrap_database()
        rehearsal.start_auth()
        # Rehearse the exact catalogue foundation affected by this migration.
        hardening = ROOT / "supabase/verification/harden_staging_postgres_defaults.sql"
        rehearsal.sql(hardening.read_text(encoding="utf-8"), role="postgres")
        baseline = sorted(
            path
            for path in (ROOT / "supabase/migrations").glob("*.sql")
            if path.name <= "20261208100000_create_products.sql"
        )
        assert len(baseline) == 5
        for path in baseline:
            rehearsal.sql(
                "BEGIN;\n" + path.read_text(encoding="utf-8") + "\nCOMMIT;",
                role="postgres",
            )
        rehearsal.sql(
            f"INSERT INTO auth.users(id,email) VALUES ('{OWNER}','taxonomy-a@example.test'),"
            f"('{OTHER}','taxonomy-b@example.test');"
        )
        seed = f"""
        INSERT INTO public.profiles(id,full_name) VALUES
            ('{OWNER}','Fictional maker A'), ('{OTHER}','Fictional maker B');
        INSERT INTO public.business_profiles(id,owner_profile_id,name,business_type,district_code,business_stage,primary_craft)
        VALUES ('{BUSINESS}','{OWNER}','Fictional workshop A','individual_maker','galle','selling','other_craft'),
               ('{OTHER_BUSINESS}','{OTHER}','Fictional workshop B','individual_maker','galle','selling','batik');
        """
        legacy = tuple(product(get_args(TextileCategory), get_args(TextileCraft)))
        seed += "".join(
            row(category, craft, index + 100)
            for index, (category, craft) in enumerate(legacy)
        )
        seed += row("apparel", "batik", 200, OTHER_BUSINESS)
        rehearsal.sql(seed, role="postgres")
        before = rehearsal.sql(SNAPSHOT, role="postgres")
        rehearsal.sql(
            row("woodcraft", "wood_carving", 500),
            role="postgres",
            expected_error="products_category_check",
        )
        additional = [
            (category, "other_handmade")
            for category in get_args(Category)
            if category not in get_args(TextileCategory)
        ]
        additional += [
            ("other_handmade", craft)
            for craft in get_args(Craft)
            if craft not in get_args(TextileCraft)
        ]
        inserts = "".join(
            row(category, craft, index + 600)
            for index, (category, craft) in enumerate(additional)
        )
        forward = MIGRATION.read_text(encoding="utf-8")
        rehearsal.sql(
            "BEGIN;\n" + forward + "\n" + inserts + "\nROLLBACK;", role="postgres"
        )
        assert rehearsal.sql(SNAPSHOT, role="postgres") == before
        rehearsal.sql(
            row("woodcraft", "wood_carving", 500),
            role="postgres",
            expected_error="products_category_check",
        )
        print(
            "PASS migration rollback restores the original checks, rows and security catalog",
            flush=True,
        )
        rehearsal.sql("BEGIN;\n" + forward + "\nCOMMIT;", role="postgres")
        assert rehearsal.sql(SNAPSHOT, role="postgres") == before
        rehearsal.sql(inserts, role="postgres")
        rehearsal.sql(
            row("unreviewed", "wood_carving", 900),
            role="postgres",
            expected_error="products_category_check",
        )
        rehearsal.sql(
            row("woodcraft", "unreviewed", 901),
            role="postgres",
            expected_error="products_craft_type_check",
        )
        assert count_for(rehearsal, OWNER) == len(legacy) + len(additional)
        assert count_for(rehearsal, OTHER) == 1
        assert count_for(rehearsal, "") == 0
        print(
            "PASS all legacy combinations and every new category/craft; unknown codes denied",
            flush=True,
        )
        print("PASS two-owner RLS isolation and no-identity denial", flush=True)
    finally:
        rehearsal.cleanup()
        print(
            "Removed only this rehearsal's disposable containers and private network",
            flush=True,
        )


if __name__ == "__main__":
    main()
