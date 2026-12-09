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


def verify_vector_access() -> None:
    """Check effective permissions after the approved vector migration."""
    run_sql(
        [
            """
BEGIN READ ONLY;
DO $verify$
DECLARE
    role_name text;
    entrypoint text := 'evidence.search_knowledge(text,text,text,text,integer,text)';
BEGIN
    FOREACH role_name IN ARRAY ARRAY[
        'anon','authenticated','service_role','authenticator','cgai_profile_runtime','cgai_publication_reader'
    ] LOOP
        IF has_schema_privilege(role_name, 'evidence', 'USAGE')
            OR has_function_privilege(role_name, entrypoint, 'EXECUTE')
            OR has_any_column_privilege(role_name, 'evidence.knowledge_embeddings', 'SELECT,INSERT,UPDATE')
        THEN RAISE EXCEPTION 'Application role has a vector privilege'; END IF;
    END LOOP;
    IF NOT has_function_privilege('cgai_evidence_reader', entrypoint, 'EXECUTE')
        OR has_function_privilege('cgai_evidence_writer', entrypoint, 'EXECUTE')
        OR has_any_column_privilege('cgai_evidence_reader', 'evidence.knowledge_embeddings', 'SELECT,INSERT,UPDATE')
        OR NOT has_table_privilege('cgai_evidence_writer', 'evidence.knowledge_embeddings', 'INSERT')
        OR has_table_privilege('cgai_evidence_writer', 'evidence.knowledge_embeddings', 'UPDATE,DELETE')
        OR has_any_column_privilege('cgai_evidence_writer', 'evidence.knowledge_embedding_permissions', 'SELECT,INSERT,UPDATE')
        OR has_any_column_privilege('cgai_evidence_writer', 'evidence.data_sources', 'INSERT,UPDATE')
        OR NOT EXISTS (SELECT 1 FROM pg_class WHERE oid = 'evidence.knowledge_embeddings'::regclass AND relrowsecurity)
        OR NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector')
    THEN RAISE EXCEPTION 'Unexpected vector role, RLS or extension state'; END IF;
END
$verify$;
SET LOCAL ROLE cgai_evidence_reader;
""",
            rejects(
                "SELECT embedding FROM evidence.knowledge_embeddings;",
                "insufficient_privilege",
            ),
            """
RESET ROLE;
SET LOCAL ROLE cgai_evidence_writer;
""",
            rejects(
                "SELECT * FROM evidence.knowledge_embedding_permissions;",
                "insufficient_privilege",
            ),
            "ROLLBACK;",
        ]
    )
    print("Local vector role verification passed.")


def verify_vector_coverage() -> None:
    """Exercise live search and suppressions in a rollback-only transaction."""
    model = "intfloat/multilingual-e5-small"
    revision = "614241f622f53c4eeff9890bdc4f31cfecc418b3"
    profile = "title-locator-span-v1"
    textile = "'02011R1007-20180215'"
    version = f"""version_id IN (
        SELECT id FROM evidence.knowledge_document_versions WHERE edition = {textile}
    )"""
    vector = "current_setting('cgai.vector_verification_query')"
    search = (
        f"evidence.search_knowledge('{model}', '{revision}', '{profile}', {vector}, 5)"
    )
    probes = [
        (
            "edition scope",
            f"UPDATE evidence.knowledge_embedding_permissions SET chunks_sha256 = repeat('0', 64) WHERE {version}",
            True,
        ),
        (
            "revocation",
            f"UPDATE evidence.knowledge_embedding_permissions SET revoked_at = statement_timestamp() WHERE {version}",
            True,
        ),
        (
            "grant expiry",
            f"""UPDATE evidence.knowledge_embedding_permissions
          SET approved_at = statement_timestamp() - interval '2 days',
              expires_at = statement_timestamp() - interval '1 day' WHERE {version}""",
            True,
        ),
        (
            "withdrawn version",
            f"UPDATE evidence.knowledge_document_versions SET status = 'withdrawn' WHERE edition = {textile}",
            True,
        ),
        (
            "superseded version",
            f"UPDATE evidence.knowledge_document_versions SET status = 'superseded' WHERE edition = {textile}",
            True,
        ),
        (
            "rights restriction",
            f"""UPDATE evidence.knowledge_document_versions
          SET permission_status = 'restricted', status = 'draft' WHERE edition = {textile}""",
            True,
        ),
        (
            "source flag disabled",
            "UPDATE evidence.data_sources SET can_embed = false WHERE code = 'eur-lex'",
            False,
        ),
        (
            "source permission expiry",
            """UPDATE evidence.data_sources
          SET permission_expires_at = statement_timestamp() - interval '1 day' WHERE code = 'eur-lex'""",
            False,
        ),
        (
            "incomplete vectors",
            """DELETE FROM evidence.knowledge_embeddings
          WHERE ctid = (SELECT ctid FROM evidence.knowledge_embeddings LIMIT 1)""",
            False,
        ),
    ]
    commands = [
        "BEGIN;",
        f"""
DO $verify$
BEGIN
    IF (SELECT count(*) FROM evidence.embedding_eligible_chunks) <> 122
        OR EXISTS (SELECT FROM evidence.embedding_eligible_chunks WHERE edition NOT IN
                   ({textile}, '02023R0988-20260529'))
        OR EXISTS (SELECT FROM evidence.embedding_eligible_chunks k
                   JOIN evidence.knowledge_documents d ON d.id = k.document_id
                   WHERE d.is_synthetic)
    THEN RAISE EXCEPTION 'Unexpected eligible corpus'; END IF;
    PERFORM set_config('cgai.vector_verification_query', (
        SELECT embedding::text FROM evidence.knowledge_embeddings
        WHERE model_id = '{model}' AND model_revision = '{revision}' AND input_version = '{profile}'
        ORDER BY chunk_id, segment LIMIT 1
    ), true);
END $verify$;
SET LOCAL ROLE cgai_evidence_reader;
DO $verify$
BEGIN
    IF (SELECT count(DISTINCT chunk_id) FROM {search}) <> 5
    THEN RAISE EXCEPTION 'Incomplete or duplicate initial results'; END IF;
END $verify$;
""",
        rejects(
            f"PERFORM 1 FROM evidence.search_knowledge('{model}', repeat('0', 40), '{profile}', {vector}, 5);",
            "invalid_parameter_value",
        ),
        rejects(
            f"PERFORM 1 FROM evidence.search_knowledge('{model}', '{revision}', '{profile}', '[1,0]', 5);",
            "invalid_parameter_value",
        ),
        rejects(
            f"PERFORM 1 FROM evidence.search_knowledge('{model}', '{revision}', '{profile}', {vector}, 21);",
            "invalid_parameter_value",
        ),
        "RESET ROLE;",
    ]
    for name, mutation, edition_only in probes:
        invalid = (
            f"(SELECT count(*) FROM {search}) <> 5 OR EXISTS (SELECT FROM {search} WHERE edition = {textile})"
            if edition_only
            else f"EXISTS (SELECT FROM {search})"
        )
        commands.append(f"""
SAVEPOINT vector_probe;
{mutation};
SET LOCAL ROLE cgai_evidence_reader;
DO $verify$
BEGIN
    IF {invalid} THEN RAISE EXCEPTION 'Search failed to enforce {name}'; END IF;
END $verify$;
RESET ROLE;
ROLLBACK TO SAVEPOINT vector_probe;
RELEASE SAVEPOINT vector_probe;
""")
    run_sql([*commands, "ROLLBACK;"])
    print("Local vector coverage and all rollback-only authorization probes passed.")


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
    IF (SELECT count(*) FROM pg_tables WHERE schemaname = 'evidence'
        AND tablename NOT IN ('knowledge_embedding_permissions',
            'knowledge_embedding_models', 'knowledge_embeddings')) <> 9 THEN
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
                    r.oid = m.roleid
                    AND ((r.rolname = 'cgai_evidence_writer' AND m.member = to_regrole('cgai_ingestion_login'))
                        OR (r.rolname = 'cgai_evidence_reader' AND m.member = to_regrole('cgai_retrieval_login')))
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

    run_sql(commands)
    print("Local evidence SQL verification passed. Synthetic fixtures rolled back.")


def run_sql(commands: list[str]) -> None:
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


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument(
        "--rehearse", action="store_true", help="Rehearse before migration application"
    )
    modes.add_argument(
        "--vector-access", action="store_true", help="Check approved vector roles"
    )
    modes.add_argument(
        "--vector-coverage", action="store_true", help="Check loaded vector filtering"
    )
    args = parser.parse_args()
    if args.vector_access:
        verify_vector_access()
    elif args.vector_coverage:
        verify_vector_coverage()
    else:
        verify(args.rehearse)
