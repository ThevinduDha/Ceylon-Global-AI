-- Run against the existing local database as the administrative verifier.
-- The caller owns the transaction and rolls back every negative fixture.
DO $verify$
BEGIN
    IF NOT has_schema_privilege('cgai_market_reader', 'market_evidence', 'USAGE')
       OR NOT has_table_privilege('cgai_market_reader', 'market_evidence.current_observations', 'SELECT')
       OR has_table_privilege('cgai_market_reader', 'market_evidence.current_observations', 'INSERT,UPDATE,DELETE')
       OR has_database_privilege('cgai_market_reader', current_database(), 'CREATE')
       OR EXISTS (
           SELECT FROM pg_namespace
           WHERE has_schema_privilege('cgai_market_reader', oid, 'CREATE')
               OR nspname IN ('evidence', 'auth', 'storage', 'product_ai')
                  AND has_schema_privilege('cgai_market_reader', oid, 'USAGE')
       )
       OR EXISTS (
           SELECT FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname IN ('public', 'evidence', 'auth', 'storage', 'product_ai')
               AND c.relkind IN ('r', 'v', 'm', 'p', 'f')
               AND (has_table_privilege('cgai_market_reader', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER')
                    OR has_any_column_privilege('cgai_market_reader', c.oid, 'SELECT,INSERT,UPDATE'))
       )
       OR EXISTS (
           SELECT FROM pg_roles r
           WHERE rolname = 'cgai_market_reader'
               AND (rolinherit OR rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb
                    OR rolreplication OR rolconnlimit <> 2 OR
                    EXISTS (SELECT FROM pg_auth_members WHERE member = r.oid))
       )
       OR EXISTS (
           SELECT FROM unnest(ARRAY['anon','authenticated','service_role','authenticator','cgai_profile_runtime']) AS r
           WHERE has_schema_privilege(r, 'market_evidence', 'USAGE')
               OR has_table_privilege(r, 'market_evidence.current_observations', 'SELECT')
       )
    THEN
        RAISE EXCEPTION 'Unexpected market reader privileges';
    END IF;
    IF (SELECT count(*) FROM market_evidence.current_observations) <> 900
       OR EXISTS (SELECT FROM market_evidence.current_observations WHERE evidence_mode <> 'synthetic_demo')
       OR EXISTS (SELECT FROM evidence.current_market_evidence)
    THEN
        RAISE EXCEPTION 'Unexpected commercial projection coverage';
    END IF;
END
$verify$;

SAVEPOINT expired;
UPDATE evidence.data_sources SET permission_expires_at = statement_timestamp() - interval '1 day'
WHERE code = 'synthetic-development';
DO $$ BEGIN
    IF EXISTS (SELECT FROM market_evidence.current_observations) THEN
        RAISE EXCEPTION 'Expired rights admitted';
    END IF;
END $$;
ROLLBACK TO SAVEPOINT expired;

SAVEPOINT insufficient;
UPDATE evidence.data_sources SET can_analyze = false WHERE code = 'synthetic-development';
DO $$ BEGIN
    IF EXISTS (SELECT FROM market_evidence.current_observations) THEN
        RAISE EXCEPTION 'Insufficient rights admitted';
    END IF;
END $$;
ROLLBACK TO SAVEPOINT insufficient;

SAVEPOINT revoked;
UPDATE evidence.data_sources SET active = false WHERE code = 'synthetic-development';
DO $$ BEGIN
    IF EXISTS (SELECT FROM market_evidence.current_observations) THEN
        RAISE EXCEPTION 'Revoked rights admitted';
    END IF;
END $$;
ROLLBACK TO SAVEPOINT revoked;

SAVEPOINT revised;
UPDATE evidence.data_sources SET permission_revision = 'rollback-only-test' WHERE code = 'synthetic-development';
DO $$ BEGIN
    IF EXISTS (SELECT FROM market_evidence.current_observations) THEN
        RAISE EXCEPTION 'Unreviewed revised rights admitted';
    END IF;
END $$;
ROLLBACK TO SAVEPOINT revised;

SAVEPOINT outside_fixture;
DO $fixture$
DECLARE
    probe_run uuid;
    probe_observation uuid;
BEGIN
    INSERT INTO evidence.ingestion_runs (
        source_id, is_synthetic, run_type, snapshot_key, pipeline_version, artifact_sha256,
        started_at, completed_at, status
    )
    SELECT id, true, 'market', 'rollback-only-market-reader-test', 'silver-v1', repeat('0', 64),
        statement_timestamp(), statement_timestamp(), 'succeeded'
    FROM evidence.data_sources WHERE code = 'synthetic-development'
    RETURNING id INTO STRICT probe_run;

    INSERT INTO evidence.market_observations (
        source_id, is_synthetic, listing_id, run_id, observation_key, title, source_category,
        category, product_type, observed_at, quality_status, content_sha256, permission_revision
    )
    SELECT source_id, true, listing_id, probe_run, 'rollback-only-market-reader-test', 'Fictional probe',
        source_category, category, product_type, observed_at, 'accepted', content_sha256,
        permission_revision
    FROM evidence.market_observations
    WHERE is_synthetic
    ORDER BY id LIMIT 1
    RETURNING id INTO STRICT probe_observation;

    IF EXISTS (
        SELECT FROM market_evidence.current_observations WHERE observation_id = probe_observation
    ) THEN
        RAISE EXCEPTION 'Observation from outside the approved fictional fixture was admitted';
    END IF;
END
$fixture$;
ROLLBACK TO SAVEPOINT outside_fixture;
