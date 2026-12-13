SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, pg_temp;

-- Preserve the existing view owner, ACL, output columns, and frozen demo branch.
-- The observed branch is opt-in per current permission revision and reviewed Gold artifact.
CREATE OR REPLACE VIEW market_evidence.current_observations WITH (security_barrier = true) AS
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
    AND r.artifact_sha256 = '7cc9747463e904e33b62624af196d004b77b3d9b1eb219c49826bf70449e4f9f'
UNION ALL
SELECT 'observed'::text, offer.market, offer.listing_id, offer.external_id,
    offer.observation_id, offer.run_id, offer.source_code,
    offer.attribution, offer.permission_revision, offer.observed_at,
    offer.title, offer.source_category, offer.category, offer.product_type,
    offer.craft_technique::evidence.label, offer.materials, offer.colours, NULL::evidence.label AS pattern,
    offer.asking_price::evidence.amount, offer.currency::evidence.currency, offer.offer_kind, offer.offer_basis,
    offer.listing_condition::evidence.label, offer.tax_included, offer.availability::evidence.label, offer.quality_status,
    offer.field_states
FROM (
    WITH reviewed_sources AS (
        SELECT s.id, s.code, s.attribution, s.permission_revision,
            s.permitted_scope -> 'direct_market_feed' AS feed,
            s.permitted_scope -> 'market_delivery' AS delivery
        FROM evidence.data_sources AS s
        WHERE s.kind = 'marketplace' AND s.active AND s.authorization_status = 'verified'
            AND s.authorization_reference IS NOT NULL
            AND s.can_collect AND s.can_retain AND s.can_analyze
            AND NOT (s.permitted_scope @> '{"synthetic_only":true}')
            AND (s.permission_expires_at IS NULL OR s.permission_expires_at > statement_timestamp())
            AND s.permitted_scope -> 'market_delivery' @> jsonb_build_object(
                'audience', 'authenticated_market_workspace',
                'permission_revision', s.permission_revision,
                'uses', '["structured_matching","comparable_pricing","gap_analysis"]'::jsonb,
                'fields', '["external_id","title","market","product_type","observed_at","offer_basis","availability"]'::jsonb
            )
            AND s.permitted_scope #> '{direct_market_feed,fields}'
                @> '["external_id","source_url","title","market","product_type","observed_at","offer_basis","availability"]'::jsonb
    ), delivery_scopes AS (
        SELECT destination.market, taxonomy.product_type, taxonomy.category,
            array_agg(s.id) AS sources
        FROM reviewed_sources AS s
        CROSS JOIN (VALUES ('AUS'), ('DEU'), ('FRA'), ('GBR'), ('USA')) AS destination(market)
        CROSS JOIN (VALUES ('batik_scarf', 'accessory'), ('batik_clothing', 'apparel'),
            ('textile_bag', 'accessory'), ('cushion_cover', 'home_textile'),
            ('table_textile', 'home_textile')) AS taxonomy(product_type, category)
        WHERE s.feed -> 'markets' @> jsonb_build_array(destination.market)
            AND s.delivery -> 'markets' @> jsonb_build_array(destination.market)
            AND s.feed -> 'product_types' @> jsonb_build_array(taxonomy.product_type)
            AND s.delivery -> 'product_types' @> jsonb_build_array(taxonomy.product_type)
        -- The first release uses one independently reconciled source per cohort.
        GROUP BY destination.market, taxonomy.product_type, taxonomy.category
        HAVING count(*) = 1
    )
    SELECT DISTINCT ON (l.market, identity.page)
        l.market, l.id AS listing_id, l.external_id,
        o.id AS observation_id, r.id AS run_id, s.code AS source_code,
        s.attribution, s.permission_revision, o.observed_at,
        o.title, o.source_category, o.category, o.product_type,
        CASE WHEN rights.technique THEN o.craft_technique END AS craft_technique,
        CASE WHEN rights.materials THEN o.materials END AS materials,
        CASE WHEN rights.colours THEN o.colours END AS colours,
        CASE WHEN rights.price THEN o.asking_price END AS asking_price,
        CASE WHEN rights.price THEN o.currency END AS currency,
        CASE WHEN rights.price THEN o.offer_kind END AS offer_kind,
        o.offer_basis,
        CASE WHEN rights.condition THEN o.listing_condition END AS listing_condition,
        CASE WHEN rights.tax THEN o.tax_included END AS tax_included,
        o.availability,
        o.quality_status,
        jsonb_strip_nulls(jsonb_build_object(
            'asking_price', CASE WHEN rights.price THEN o.field_states -> 'asking_price' END,
            'availability', o.field_states -> 'availability',
            'materials', CASE WHEN rights.materials THEN o.field_states -> 'materials' END,
            'colours', CASE WHEN rights.colours THEN o.field_states -> 'colours' END,
            'craft_technique', CASE WHEN rights.technique THEN o.field_states -> 'craft_technique' END
        )) AS field_states
    FROM evidence.market_observations AS o
    JOIN evidence.market_listings AS l
        ON (l.source_id, l.id, l.is_synthetic) = (o.source_id, o.listing_id, o.is_synthetic)
    JOIN evidence.ingestion_runs AS r
        ON (r.source_id, r.id, r.is_synthetic) = (o.source_id, o.run_id, o.is_synthetic)
    JOIN reviewed_sources AS s ON s.id = o.source_id
    JOIN delivery_scopes AS d ON (d.market, d.product_type, d.category)
        = (l.market, o.product_type, o.category) AND s.id = d.sources[1]
    CROSS JOIN LATERAL (
        SELECT lower(split_part(l.source_url, '/', 3)) AS authority,
            substring(l.source_url FROM '^https://[^/]+(/.+)$') AS path
    ) AS url
    CROSS JOIN LATERAL (
        SELECT regexp_replace(url.authority, ':443$', '') || url.path AS page
    ) AS identity
    CROSS JOIN LATERAL (
        SELECT
            s.feed -> 'fields' @> '["craft_technique"]'::jsonb
                AND s.delivery -> 'fields' @> '["craft_technique"]'::jsonb AS technique,
            s.feed -> 'fields' @> '["materials"]'::jsonb
                AND s.delivery -> 'fields' @> '["materials"]'::jsonb AS materials,
            s.feed -> 'fields' @> '["colours"]'::jsonb
                AND s.delivery -> 'fields' @> '["colours"]'::jsonb AS colours,
            s.feed -> 'fields' @> '["asking_price","currency","offer_kind"]'::jsonb
                AND s.delivery -> 'fields' @> '["asking_price","currency","offer_kind"]'::jsonb AS price,
            s.feed -> 'fields' @> '["listing_condition"]'::jsonb
                AND s.delivery -> 'fields' @> '["listing_condition"]'::jsonb AS condition,
            s.feed -> 'fields' @> '["tax_included"]'::jsonb
                AND s.delivery -> 'fields' @> '["tax_included"]'::jsonb AS tax
    ) AS rights
    WHERE NOT o.is_synthetic AND o.permission_revision = s.permission_revision
        AND r.run_type = 'market' AND r.pipeline_version = 'silver-market-feed-v1'
        AND r.status = 'succeeded' AND r.artifact_sha256 IS NOT NULL
        AND s.delivery -> 'approved_runs' @> jsonb_build_object(r.id::text, r.artifact_sha256)
        -- A terminal run is immutable, but its foreign key alone does not seal its row set.
        AND s.delivery #> ARRAY['approved_observations', o.id::text] = to_jsonb(encode(sha256(convert_to(
            jsonb_build_array(to_jsonb(o) || jsonb_build_object(
                'observed_at', o.observed_at AT TIME ZONE 'UTC',
                'source_updated_at', o.source_updated_at AT TIME ZONE 'UTC'
            ), to_jsonb(l))::text, 'UTF8'
        )), 'hex'))
        AND o.source_category = d.category
        AND identity.page IS NOT NULL
        AND o.observed_at <= statement_timestamp()
        AND o.observed_at >= ((statement_timestamp() AT TIME ZONE 'UTC')::date - 90)::timestamp AT TIME ZONE 'UTC'
    ORDER BY l.market, identity.page, o.observed_at DESC, o.id DESC
) AS offer;
