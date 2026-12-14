-- Execute only on a new disposable database named r8_disposable after the
-- evidence foundation and regulatory grants migrations. All fixtures roll back.
BEGIN;
SET LOCAL search_path = pg_catalog, pg_temp;
DO $$
BEGIN
    IF current_database() <> 'r8_disposable' THEN
        RAISE EXCEPTION 'R8 verification requires the isolated disposable database';
    END IF;
    IF has_schema_privilege('anon', 'regulatory_evidence', 'USAGE')
        OR has_schema_privilege('authenticated', 'regulatory_evidence', 'USAGE')
        OR has_schema_privilege('service_role', 'regulatory_evidence', 'USAGE')
        OR has_table_privilege('cgai_regulatory_reader', 'regulatory_evidence.rule_grants', 'SELECT')
        OR has_table_privilege('cgai_regulatory_reader', 'regulatory_evidence.current_rule_grants', 'INSERT,UPDATE,DELETE')
        OR has_schema_privilege('cgai_regulatory_reader', 'evidence', 'USAGE')
        OR has_column_privilege('cgai_regulatory_grant_admin', 'regulatory_evidence.rule_grants', 'permissions', 'UPDATE')
        OR has_table_privilege('cgai_regulatory_grant_admin', 'regulatory_evidence.rule_grants', 'DELETE')
    THEN
        RAISE EXCEPTION 'Unexpected R8 runtime or administrative privileges';
    END IF;
END
$$;

-- Artificial knowledge source that exercises the production projection shape.
INSERT INTO evidence.data_sources (
    id, code, name, kind, official_url, authorization_status, authorization_reference,
    permission_revision, reviewed_on, active, can_collect, can_retain, retention_rule, attribution
) VALUES (
    'b1000000-0000-4000-8000-000000000001', 'r8-disposable-control', 'Fictional control', 'knowledge',
    'https://example.test/control', 'verified', 'https://example.test/control',
    'fixture-v1', current_date, true, true, true, 'Disposable fixture', 'Fictional control'
);
INSERT INTO evidence.ingestion_runs (
    id, source_id, is_synthetic, run_type, snapshot_key, pipeline_version,
    started_at, completed_at, status
) VALUES (
    'b1000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000001',
    false, 'knowledge', 'fixture', 'fixture-v1', now(), now(), 'succeeded'
);
INSERT INTO evidence.knowledge_documents (
    id, source_id, is_synthetic, official_id, issuing_authority, official_url, title, jurisdiction, language
) VALUES (
    'b1000000-0000-4000-8000-000000000003', 'b1000000-0000-4000-8000-000000000001',
    false, 'fictional-act', 'Fictional authority', 'https://example.test/control', 'Fictional control', 'EU', 'en'
);
INSERT INTO evidence.knowledge_document_versions (
    id, source_id, is_synthetic, document_id, run_id, edition, content_sha256,
    permission_revision, permission_status, permission_reference, retrieved_at, last_checked_at,
    extraction_status, status
) VALUES (
    'b1000000-0000-4000-8000-000000000004', 'b1000000-0000-4000-8000-000000000001',
    false, 'b1000000-0000-4000-8000-000000000003', 'b1000000-0000-4000-8000-000000000002',
    'fixture-edition', repeat('a', 64), 'fixture-v1', 'permitted', 'https://example.test/control',
    now(), now(), 'ready', 'active'
);
INSERT INTO evidence.knowledge_chunks (
    id, version_id, extractor_version, chunker_version, ordinal, section, text_content, content_sha256
) VALUES (
    'b1000000-0000-4000-8000-000000000005', 'b1000000-0000-4000-8000-000000000004',
    'fixture', 'fixture', 0, 'Article 1 · text blocks 1–1', 'Fictional control', repeat('b', 64)
);

SET LOCAL ROLE cgai_regulatory_grant_admin;
INSERT INTO regulatory_evidence.rule_grants (
    grant_revision, rule_id, rule_version, review_reference, approval_reference, rule_definition_sha256,
    version_id, locator, source_permission_revision, parent_group_sha256,
    permissions, approved_at, valid_from, valid_until
)
SELECT rev, rule_id, 'fixture-v1', 'fictional-review', 'fictional-approval', repeat('f', 64),
    'b1000000-0000-4000-8000-000000000004', locator, 'fixture-v1', digest,
    ARRAY['assessment', 'derived_findings', 'requirement_metadata'],
    now() - interval '2 days', now() - interval '1 day', until
FROM (VALUES
    ('fixture-v1', 'fixture_current', 'Article 1',
        encode(sha256(convert_to('b1000000-0000-4000-8000-000000000005:' || repeat('b', 64), 'UTF8')), 'hex'),
        now() + interval '1 day'),
    ('fixture-v1', 'fixture_expired', 'Article 1',
        encode(sha256(convert_to('b1000000-0000-4000-8000-000000000005:' || repeat('b', 64), 'UTF8')), 'hex'),
        now()),
    ('fixture-v1', 'fixture_missing', 'Article 2', repeat('c', 64), now() + interval '1 day'),
    ('fixture-v1', 'fixture_mismatch', 'Article 1', repeat('d', 64), now() + interval '1 day')
) AS fixture(rev, rule_id, locator, digest, until);
RESET ROLE;

SET LOCAL ROLE cgai_regulatory_reader;
DO $$
BEGIN
    BEGIN
        PERFORM 1 FROM regulatory_evidence.rule_grants;
        RAISE EXCEPTION 'Projection reader can read the raw ledger';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;
    BEGIN
        UPDATE regulatory_evidence.rule_grants SET revoked_at = statement_timestamp()
        WHERE rule_id = 'fixture_current';
        RAISE EXCEPTION 'Projection reader can revoke a grant';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;
    IF (SELECT array_agg(rule_id ORDER BY rule_id) FROM regulatory_evidence.current_rule_grants)
        IS DISTINCT FROM ARRAY['fixture_current'] THEN
        RAISE EXCEPTION 'The projection did not isolate the exact current grant';
    END IF;
    IF (SELECT rule_definition_sha256 FROM regulatory_evidence.current_rule_grants)
        IS DISTINCT FROM repeat('f', 64) THEN
        RAISE EXCEPTION 'The reviewed rule definition digest was not projected';
    END IF;
END
$$;
RESET ROLE;

UPDATE evidence.knowledge_document_versions
SET status = 'withdrawn' WHERE id = 'b1000000-0000-4000-8000-000000000004';
SET LOCAL ROLE cgai_regulatory_reader;
DO $$
BEGIN
    IF EXISTS (SELECT FROM regulatory_evidence.current_rule_grants) THEN
        RAISE EXCEPTION 'Source withdrawal did not hide the grant';
    END IF;
END
$$;
RESET ROLE;
UPDATE evidence.knowledge_document_versions
SET status = 'active' WHERE id = 'b1000000-0000-4000-8000-000000000004';

SET LOCAL ROLE cgai_regulatory_grant_admin;
DO $$
BEGIN
    BEGIN
        UPDATE regulatory_evidence.rule_grants SET rule_definition_sha256 = repeat('0', 64)
        WHERE rule_id = 'fixture_current';
        RAISE EXCEPTION 'Grant administrator can edit the reviewed definition in place';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;
END
$$;
UPDATE regulatory_evidence.rule_grants SET revoked_at = statement_timestamp()
WHERE rule_id = 'fixture_current';
UPDATE regulatory_evidence.rule_grants SET revoked_at = NULL
WHERE rule_id = 'fixture_current';
RESET ROLE;
SET LOCAL ROLE cgai_regulatory_reader;
DO $$
BEGIN
    IF EXISTS (SELECT FROM regulatory_evidence.current_rule_grants) THEN
        RAISE EXCEPTION 'Revoked grant remained visible or could be reopened';
    END IF;
END
$$;
RESET ROLE;
ROLLBACK;
