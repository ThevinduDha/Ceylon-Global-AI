SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, pg_temp;

CREATE ROLE cgai_market_reader NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE
    NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 2;

CREATE SCHEMA market_evidence;
REVOKE ALL ON SCHEMA market_evidence FROM PUBLIC, anon, authenticated, service_role, authenticator;

-- Step 9.1 clears display and delivery of the frozen fictional fixture only.
-- Marketplace display and redistribution have no independently reviewed
-- rights in the current registry. They contribute no rows to this projection.
CREATE VIEW market_evidence.current_observations WITH (security_barrier = true) AS
SELECT
    'synthetic_demo'::text AS evidence_mode,
    l.market, l.id AS listing_id, l.external_id,
    o.id AS observation_id, r.id AS run_id, s.code AS source_code,
    s.attribution, s.permission_revision, o.observed_at,
    o.title, o.source_category, o.category, o.product_type, o.craft_technique,
    o.materials, o.colours, o.pattern, o.asking_price, o.currency,
    o.offer_kind, o.offer_basis, o.listing_condition, o.tax_included,
    o.availability, o.quality_status,
    jsonb_strip_nulls(jsonb_build_object(
        'asking_price', o.field_states -> 'asking_price',
        'availability', o.field_states -> 'availability',
        'pattern', o.field_states -> 'pattern',
        'materials', o.field_states -> 'materials',
        'colours', o.field_states -> 'colours',
        'craft_technique', o.field_states -> 'craft_technique'
    )) AS field_states
FROM evidence.market_observations AS o
JOIN evidence.market_listings AS l
    ON (l.source_id, l.id, l.is_synthetic) = (o.source_id, o.listing_id, o.is_synthetic)
JOIN evidence.ingestion_runs AS r
    ON (r.source_id, r.id, r.is_synthetic) = (o.source_id, o.run_id, o.is_synthetic)
JOIN evidence.data_sources AS s ON s.id = o.source_id
WHERE o.is_synthetic AND s.kind = 'synthetic' AND s.code = 'synthetic-development'
    AND s.authorization_status = 'verified' AND s.active
    AND s.can_collect AND s.can_retain AND s.can_analyze
    AND (s.permission_expires_at IS NULL OR s.permission_expires_at > statement_timestamp())
    AND s.permission_revision = 'step-7.1' AND o.permission_revision = s.permission_revision
    AND s.permitted_scope @> '{"synthetic_only":true}'::jsonb
    AND r.run_type = 'market' AND r.status = 'succeeded'
    AND r.pipeline_version = 'silver-v1'
    AND r.artifact_sha256 = '7cc9747463e904e33b62624af196d004b77b3d9b1eb219c49826bf70449e4f9f';

REVOKE ALL ON market_evidence.current_observations
    FROM PUBLIC, anon, authenticated, service_role, authenticator;
GRANT CONNECT ON DATABASE postgres TO cgai_market_reader;
GRANT USAGE ON SCHEMA market_evidence TO cgai_market_reader;
GRANT SELECT ON market_evidence.current_observations TO cgai_market_reader;
