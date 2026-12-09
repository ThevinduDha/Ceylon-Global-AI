"""Verify the local evidence migration with rollback-only fixtures."""

import argparse
import json
import subprocess
from decimal import Decimal
from pathlib import Path

from psycopg import sql
from psycopg.types.json import Jsonb

ROOT = Path(__file__).resolve().parents[2]
MIGRATION = ROOT / "supabase/migrations/20261208160000_create_evidence_foundation.sql"
FIXTURES = ROOT / "backend/tests/fixtures/synthetic_evidence.json"
DOCKER = ["docker", "--host", "npipe:////./pipe/docker_engine"]
DATABASE = "supabase_db_Ceylon-Global-AI"


def insert(table: str, row: dict[str, object]) -> str:
    return (
        sql.SQL("INSERT INTO evidence.{} ({}) VALUES ({});")
        .format(
            sql.Identifier(table),
            sql.SQL(", ").join(map(sql.Identifier, row)),
            sql.SQL(", ").join(
                sql.Literal(Jsonb(value) if isinstance(value, dict) else value)
                for value in row.values()
            ),
        )
        .as_string()
    )


def rejects(statement: str, condition: str) -> str:
    return f"""
DO $verify$
BEGIN
    {statement}
    RAISE EXCEPTION 'Expected {condition}';
EXCEPTION WHEN {condition} THEN NULL;
END
$verify$;
"""


def verify(rehearse: bool) -> None:
    fixtures = json.loads(FIXTURES.read_text(encoding="utf-8"))
    source = fixtures["data_sources"][0]
    market_run = fixtures["ingestion_runs"][0]
    listing = fixtures["market_listings"][0]
    first, second = fixtures["market_observations"]
    active_version = fixtures["knowledge_document_versions"][0]

    commands = ["BEGIN;", "SET LOCAL client_min_messages = warning;"]
    if rehearse:
        commands.extend(
            [
                "SET LOCAL ROLE postgres;",
                MIGRATION.read_text(encoding="utf-8"),
                "RESET ROLE;",
            ]
        )
    commands.append("""
DO $verify$
DECLARE
    role_name text;
    relation_name text;
BEGIN
    IF (SELECT count(*) FROM pg_tables WHERE schemaname = 'evidence') <> 9 THEN
        RAISE EXCEPTION 'Evidence table inventory mismatch';
    END IF;
    IF (SELECT count(*) FROM evidence.data_sources) <> 10 OR EXISTS (
        SELECT FROM evidence.data_sources
        WHERE code IN ('etsy','ebay') AND (active OR can_collect OR can_analyze OR can_embed)
    ) THEN
        RAISE EXCEPTION 'Source inventory or marketplace permission mismatch';
    END IF;
    FOREACH role_name IN ARRAY ARRAY[
        'anon','authenticated','service_role','authenticator','cgai_profile_runtime','cgai_publication_reader'
    ] LOOP
        IF has_schema_privilege(role_name, 'evidence', 'USAGE') THEN
            RAISE EXCEPTION 'Application role has evidence access';
        END IF;
        FOR relation_name IN
            SELECT format('evidence.%I', c.relname) FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'evidence' AND c.relkind IN ('r','v')
        LOOP
            IF has_table_privilege(role_name, relation_name, 'SELECT,INSERT,UPDATE,DELETE') THEN
                RAISE EXCEPTION 'Application role received evidence privileges';
            END IF;
        END LOOP;
    END LOOP;
    FOREACH role_name IN ARRAY ARRAY['cgai_evidence_writer','cgai_evidence_reader'] LOOP
        IF EXISTS (
            SELECT FROM pg_roles WHERE rolname = role_name AND
                (rolcanlogin OR rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)
        ) OR EXISTS (
            SELECT FROM pg_auth_members m JOIN pg_roles r ON r.oid IN (m.roleid, m.member)
            WHERE r.rolname = role_name
                AND NOT (
                    r.oid = m.roleid AND m.member = 'postgres'::regrole
                    AND m.grantor = 'supabase_admin'::regrole AND m.admin_option
                    AND NOT m.inherit_option AND NOT m.set_option
                )
                AND (
                    r.rolname = 'cgai_evidence_writer' AND r.oid = m.roleid
                    AND m.member = to_regrole('cgai_ingestion_login')
                    AND m.grantor = 'supabase_admin'::regrole AND NOT m.admin_option
                    AND m.inherit_option AND NOT m.set_option
                ) IS NOT TRUE
        ) THEN
            RAISE EXCEPTION 'Unexpected evidence role attributes or memberships';
        END IF;
        FOREACH relation_name IN ARRAY ARRAY[
            'auth.users','auth.identities','storage.objects','storage.buckets',
            'public.profiles','public.business_profiles','public.products','public.product_images',
            'public.portfolios','public.portfolio_publications'
        ] LOOP
            IF has_any_column_privilege(role_name, relation_name, 'SELECT,INSERT,UPDATE,REFERENCES')
                OR has_table_privilege(role_name, relation_name, 'DELETE,TRUNCATE,TRIGGER') THEN
                RAISE EXCEPTION 'Evidence role received private application access';
            END IF;
        END LOOP;
    END LOOP;
END
$verify$;
""")
    commands.extend(
        [insert("data_sources", source), "SET LOCAL ROLE cgai_evidence_writer;"]
    )
    for table, rows in fixtures.items():
        if table != "data_sources":
            commands.extend(insert(table, row) for row in rows)

    if not rehearse:
        trade = fixtures["trade_indicator_observations"][1] | {
            "id": source["id"],
            "observation_key": "precision-boundary",
            "observed_value": Decimal("1.123456789012345678"),
        }
        commands.extend(
            [
                insert("trade_indicator_observations", trade),
                rejects(
                    insert(
                        "trade_indicator_observations",
                        trade | {"observed_value": Decimal("1.1234567890123456789")},
                    ),
                    "check_violation",
                ),
                """
DO $verify$
BEGIN
    IF NOT EXISTS (
        SELECT FROM evidence.trade_indicator_observations
        WHERE is_synthetic AND observation_key = 'precision-boundary'
          AND observed_value = 1.123456789012345678 AND scale(observed_value) = 18
    ) THEN
        RAISE EXCEPTION 'Corrected trade precision did not round trip exactly';
    END IF;
END
$verify$;
""",
            ]
        )

    commands.extend(
        [
            rejects(
                insert("market_listings", listing | {"id": first["id"]}),
                "unique_violation",
            ),
            rejects(
                insert(
                    "market_listings",
                    listing | {"id": first["id"], "source_id": first["id"]},
                ),
                "foreign_key_violation",
            ),
            rejects(
                insert(
                    "market_listings",
                    listing
                    | {
                        "is_synthetic": False,
                        "source_url": "https://example.test/listing",
                    },
                ),
                "check_violation",
            ),
            rejects(
                """INSERT INTO evidence.market_listings (source_id, is_synthetic, market, external_id, source_url)
            SELECT id, false, 'fixture-market', 'denied-fixture', 'https://example.test/listing'
            FROM evidence.data_sources WHERE code = 'etsy';""",
                "check_violation",
            ),
            rejects(
                insert(
                    "market_observations",
                    second | {"id": source["id"], "asking_price": "-1"},
                ),
                "check_violation",
            ),
            rejects(
                insert(
                    "market_observations",
                    second
                    | {
                        "id": source["id"],
                        "run_id": source["id"],
                        "observation_key": "bad-run",
                    },
                ),
                "foreign_key_violation",
            ),
            insert("market_observations", first | {"id": source["id"]}).removesuffix(
                ";"
            )
            + " ON CONFLICT (listing_id, observation_key) DO NOTHING;",
            rejects(
                insert(
                    "trade_indicator_observations",
                    fixtures["trade_indicator_observations"][0] | {"id": source["id"]},
                ),
                "unique_violation",
            ),
            rejects(
                insert(
                    "knowledge_document_versions",
                    active_version | {"id": source["id"], "content_sha256": "1" * 64},
                ),
                "unique_violation",
            ),
            rejects(
                insert(
                    "knowledge_document_versions",
                    active_version | {"id": source["id"], "status": "draft"},
                ),
                "unique_violation",
            ),
            rejects(
                "UPDATE evidence.data_sources SET active = false;",
                "insufficient_privilege",
            ),
            rejects(
                "UPDATE evidence.market_observations SET asking_price = 0;",
                "insufficient_privilege",
            ),
            (
                "UPDATE evidence.ingestion_runs SET status = 'failed', completed_at = started_at, "
                f"failure_code = 'validation' WHERE id = '{market_run['id']}';"
            ),
            rejects(
                f"UPDATE evidence.ingestion_runs SET status = 'succeeded', failure_code = NULL WHERE id = '{market_run['id']}';",
                "check_violation",
            ),
            """
DO $verify$
DECLARE
    fixture_source uuid := (SELECT id FROM evidence.data_sources WHERE code = 'synthetic-foundation-spec');
BEGIN
    IF (SELECT count(*) FROM evidence.market_observations WHERE source_id = fixture_source AND is_synthetic) <> 2
        OR NOT EXISTS (SELECT FROM evidence.market_observations
            WHERE source_id = fixture_source AND is_synthetic AND asking_price IS NULL)
        OR NOT EXISTS (SELECT FROM evidence.market_observations
            WHERE source_id = fixture_source AND is_synthetic AND asking_price = 13.98765432 AND shipping_price = 0)
        OR NOT EXISTS (SELECT FROM evidence.trade_indicator_observations
            WHERE source_id = fixture_source AND is_synthetic AND observation_status = 'missing' AND observed_value IS NULL)
        OR NOT EXISTS (SELECT FROM evidence.trade_indicator_observations
            WHERE source_id = fixture_source AND is_synthetic AND observation_status = 'observed' AND observed_value = 0)
        OR (SELECT count(*) FROM evidence.knowledge_document_versions WHERE source_id = fixture_source AND is_synthetic) <> 2
        OR NOT EXISTS (SELECT FROM evidence.knowledge_chunks c
            JOIN evidence.knowledge_document_versions v ON v.id = c.version_id
            WHERE v.is_synthetic AND v.status = 'active' AND c.page_number = 1)
        OR (SELECT count(*) FROM evidence.data_quality_results q
            JOIN evidence.ingestion_runs r ON r.id = q.run_id WHERE r.source_id = fixture_source) <> 4
    THEN
        RAISE EXCEPTION 'Fixture round trip did not preserve history, precision or citation';
    END IF;
END
$verify$;
RESET ROLE;
SET LOCAL ROLE cgai_evidence_reader;
DO $verify$
BEGIN
    IF EXISTS (SELECT FROM evidence.current_market_evidence WHERE source_code IN ('synthetic-foundation-spec','synthetic-development'))
        OR EXISTS (SELECT FROM evidence.current_trade_evidence WHERE source_code IN ('synthetic-foundation-spec','synthetic-development'))
        OR EXISTS (SELECT FROM evidence.current_knowledge_evidence WHERE official_url IS NULL)
    THEN
        RAISE EXCEPTION 'Synthetic evidence reached an observed-only view';
    END IF;
END
$verify$;
""",
            rejects(
                "SELECT id FROM evidence.ingestion_runs;", "insufficient_privilege"
            ),
            rejects(
                "SELECT id FROM evidence.market_observations;", "insufficient_privilege"
            ),
            rejects(
                "DELETE FROM evidence.trade_indicator_observations;",
                "insufficient_privilege",
            ),
            "ROLLBACK;",
        ]
    )

    result = subprocess.run(
        [
            *DOCKER,
            "exec",
            "-i",
            DATABASE,
            "psql",
            "-Xqw",
            "-v",
            "ON_ERROR_STOP=1",
            "-h",
            "/var/run/postgresql",
            "-U",
            "supabase_admin",
            "-d",
            "postgres",
        ],
        input="\n".join(commands).encode("utf-8"),
        capture_output=True,
        check=False,
    )
    if result.returncode:
        raise SystemExit(
            "Local evidence SQL verification failed.\n"
            + result.stderr.decode("utf-8", errors="replace")
        )
    print("Local evidence SQL verification passed. Synthetic fixtures rolled back.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--rehearse", action="store_true", help="Rehearse before migration application"
    )
    verify(parser.parse_args().rehearse)
