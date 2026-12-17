SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, pg_temp;

CREATE ROLE cgai_evidence_writer NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE
    NOREPLICATION NOBYPASSRLS;
CREATE ROLE cgai_evidence_reader NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE
    NOREPLICATION NOBYPASSRLS;
CREATE SCHEMA evidence;
REVOKE ALL ON SCHEMA evidence FROM PUBLIC, anon, authenticated, service_role, authenticator;
ALTER DEFAULT PRIVILEGES IN SCHEMA evidence REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

CREATE DOMAIN evidence.identifier AS text CHECK (VALUE ~ '^[A-Za-z0-9][A-Za-z0-9_.:|/-]{0,199}$');
CREATE DOMAIN evidence.label AS text CHECK (length(btrim(VALUE)) BETWEEN 1 AND 500);
CREATE DOMAIN evidence.sha256 AS text CHECK (VALUE ~ '^[0-9a-f]{64}$');
CREATE DOMAIN evidence.amount AS numeric CHECK (VALUE BETWEEN 0 AND 999999999999999 AND scale(VALUE) <= 8);
CREATE DOMAIN evidence.currency AS text CHECK (VALUE ~ '^[A-Z]{3}$');
CREATE DOMAIN evidence.utc_time AS timestamptz CHECK (isfinite(VALUE));
CREATE DOMAIN evidence.web_url AS text CHECK (VALUE ~ '^https://[^/@?#[:space:]]+(/[^?#[:space:]]*)?$');
CREATE DOMAIN evidence.json_object AS jsonb CHECK (jsonb_typeof(VALUE) = 'object');
CREATE DOMAIN evidence.language_tag AS text CHECK (VALUE ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$');

CREATE TABLE evidence.data_sources (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code evidence.identifier NOT NULL UNIQUE,
    name evidence.label NOT NULL,
    kind text NOT NULL CHECK (kind IN ('marketplace','trade','knowledge','synthetic')),
    official_url evidence.web_url,
    authorization_status text NOT NULL CHECK (authorization_status IN ('verified','pending','restricted')),
    authorization_reference evidence.web_url,
    permission_revision evidence.identifier NOT NULL,
    reviewed_on date NOT NULL CHECK (isfinite(reviewed_on)),
    active boolean NOT NULL DEFAULT false,
    can_collect boolean NOT NULL DEFAULT false,
    can_retain boolean NOT NULL DEFAULT false,
    can_analyze boolean NOT NULL DEFAULT false,
    can_process_images boolean NOT NULL DEFAULT false,
    can_embed boolean NOT NULL DEFAULT false,
    permission_expires_at evidence.utc_time,
    retention_rule evidence.label NOT NULL,
    attribution evidence.label NOT NULL,
    permitted_scope evidence.json_object NOT NULL DEFAULT '{}',
    CHECK ((kind = 'synthetic') = (official_url IS NULL)),
    CHECK (authorization_status <> 'verified' OR kind = 'synthetic' OR authorization_reference IS NOT NULL),
    CHECK (authorization_status = 'verified' OR NOT (
        active OR can_collect OR can_retain OR can_analyze OR can_process_images OR can_embed
    ))
);

CREATE TABLE evidence.ingestion_runs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    source_id uuid NOT NULL REFERENCES evidence.data_sources,
    is_synthetic boolean NOT NULL,
    run_type text NOT NULL CHECK (run_type IN ('inspection','market','trade','knowledge','validation')),
    snapshot_key evidence.identifier NOT NULL,
    pipeline_version evidence.identifier NOT NULL,
    artifact_sha256 evidence.sha256,
    checkpoint evidence.identifier,
    started_at evidence.utc_time NOT NULL,
    completed_at evidence.utc_time,
    status text NOT NULL DEFAULT 'running' CHECK (status IN ('running','succeeded','partial','failed')),
    accepted_count integer NOT NULL DEFAULT 0 CHECK (accepted_count >= 0),
    rejected_count integer NOT NULL DEFAULT 0 CHECK (rejected_count >= 0),
    quarantined_count integer NOT NULL DEFAULT 0 CHECK (quarantined_count >= 0),
    warning_count integer NOT NULL DEFAULT 0 CHECK (warning_count >= 0),
    failure_code text CHECK (failure_code IN ('authorization','timeout','rate_limit','transport','validation','storage','internal')),
    UNIQUE (source_id, id, is_synthetic),
    CHECK ((status = 'running') = (completed_at IS NULL)),
    CHECK (completed_at IS NULL OR completed_at >= started_at),
    CHECK ((status IN ('partial','failed')) = (failure_code IS NOT NULL))
);
CREATE INDEX ingestion_runs_source_started_idx ON evidence.ingestion_runs (source_id, started_at DESC);

CREATE TABLE evidence.market_listings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    source_id uuid NOT NULL REFERENCES evidence.data_sources,
    is_synthetic boolean NOT NULL,
    market evidence.identifier NOT NULL,
    external_id evidence.identifier NOT NULL,
    source_url evidence.web_url,
    UNIQUE (source_id, market, external_id),
    UNIQUE (source_id, id, is_synthetic),
    CHECK ((source_url IS NULL) = is_synthetic)
);

CREATE TABLE evidence.market_observations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    source_id uuid NOT NULL,
    is_synthetic boolean NOT NULL,
    listing_id uuid NOT NULL,
    run_id uuid NOT NULL,
    observation_key evidence.identifier NOT NULL,
    title evidence.label NOT NULL,
    language evidence.language_tag,
    description text CHECK (length(description) BETWEEN 1 AND 10000),
    source_category evidence.label,
    category text CHECK (category IN ('textile_fabric','apparel','accessory','home_textile','other_textile')),
    product_type evidence.label,
    craft_technique evidence.label,
    materials text[],
    colours text[],
    pattern evidence.label,
    dimensions evidence.json_object,
    listing_condition evidence.label,
    seller_country text CHECK (seller_country ~ '^[A-Z]{2}$'),
    asking_price evidence.amount,
    currency evidence.currency,
    offer_kind text CHECK (offer_kind IN ('fixed','range','auction','quote')),
    offer_basis evidence.label,
    shipping_price evidence.amount,
    shipping_currency evidence.currency,
    shipping_destination evidence.identifier,
    tax_included boolean,
    availability evidence.label,
    observed_at evidence.utc_time NOT NULL,
    source_updated_at evidence.utc_time,
    quality_status text NOT NULL CHECK (quality_status IN ('accepted','warning')),
    source_values evidence.json_object NOT NULL DEFAULT '{}',
    field_states evidence.json_object NOT NULL DEFAULT '{}',
    content_sha256 evidence.sha256 NOT NULL,
    permission_revision evidence.identifier NOT NULL,
    UNIQUE (listing_id, observation_key),
    UNIQUE (run_id, id),
    FOREIGN KEY (source_id, listing_id, is_synthetic) REFERENCES evidence.market_listings (source_id, id, is_synthetic),
    FOREIGN KEY (source_id, run_id, is_synthetic) REFERENCES evidence.ingestion_runs (source_id, id, is_synthetic),
    CHECK ((asking_price IS NULL) = (currency IS NULL)),
    CHECK ((shipping_price IS NULL) = (shipping_currency IS NULL)),
    CHECK (source_updated_at IS NULL OR source_updated_at <= observed_at)
);
CREATE INDEX market_observations_listing_time_idx ON evidence.market_observations (listing_id, observed_at DESC);
CREATE INDEX market_observations_category_time_idx ON evidence.market_observations (is_synthetic, category, observed_at DESC);

CREATE TABLE evidence.trade_indicator_observations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    source_id uuid NOT NULL REFERENCES evidence.data_sources,
    is_synthetic boolean NOT NULL,
    run_id uuid NOT NULL,
    indicator_code evidence.identifier NOT NULL,
    indicator_name evidence.label NOT NULL,
    economy_code text NOT NULL CHECK (economy_code ~ '^[A-Z0-9]{2,3}$'),
    reporting_year integer NOT NULL CHECK (reporting_year BETWEEN 1800 AND 9999),
    source_revision evidence.identifier NOT NULL,
    observation_key evidence.identifier NOT NULL,
    observed_value numeric CHECK (observed_value BETWEEN -999999999999999999 AND 999999999999999999 AND scale(observed_value) <= 12),
    unit evidence.label NOT NULL,
    observation_status text NOT NULL CHECK (observation_status IN ('observed','missing')),
    retrieved_at evidence.utc_time NOT NULL,
    content_sha256 evidence.sha256 NOT NULL,
    permission_revision evidence.identifier NOT NULL,
    UNIQUE (source_id, indicator_code, economy_code, reporting_year, observation_key),
    FOREIGN KEY (source_id, run_id, is_synthetic) REFERENCES evidence.ingestion_runs (source_id, id, is_synthetic),
    CHECK ((observed_value IS NULL) = (observation_status = 'missing'))
);

CREATE TABLE evidence.data_quality_results (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id uuid NOT NULL REFERENCES evidence.ingestion_runs,
    observation_id uuid,
    source_record_key evidence.identifier NOT NULL,
    rule_code evidence.identifier NOT NULL,
    outcome text NOT NULL CHECK (outcome IN ('accepted','rejected','quarantined','warning')),
    severity text GENERATED ALWAYS AS (
        CASE outcome WHEN 'accepted' THEN 'info' WHEN 'rejected' THEN 'error' ELSE 'warning' END
    ) STORED,
    explanation_code evidence.identifier NOT NULL,
    processed_at evidence.utc_time NOT NULL,
    artifact_sha256 evidence.sha256,
    UNIQUE (run_id, source_record_key, rule_code),
    FOREIGN KEY (run_id, observation_id) REFERENCES evidence.market_observations (run_id, id),
    CHECK (observation_id IS NULL OR outcome IN ('accepted','warning'))
);
CREATE INDEX data_quality_results_run_severity_idx ON evidence.data_quality_results (run_id, severity);

CREATE TABLE evidence.knowledge_documents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    source_id uuid NOT NULL REFERENCES evidence.data_sources,
    is_synthetic boolean NOT NULL,
    official_id evidence.identifier NOT NULL,
    issuing_authority evidence.label NOT NULL,
    official_url evidence.web_url,
    title evidence.label NOT NULL,
    jurisdiction evidence.identifier NOT NULL,
    language evidence.language_tag NOT NULL,
    UNIQUE (source_id, official_id, language),
    UNIQUE (source_id, id, is_synthetic),
    CHECK ((official_url IS NULL) = is_synthetic)
);

CREATE TABLE evidence.knowledge_document_versions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    source_id uuid NOT NULL,
    is_synthetic boolean NOT NULL,
    document_id uuid NOT NULL,
    run_id uuid NOT NULL,
    edition evidence.identifier NOT NULL,
    content_sha256 evidence.sha256 NOT NULL,
    permission_revision evidence.identifier NOT NULL,
    permission_status text NOT NULL CHECK (permission_status IN ('pending','permitted','restricted')),
    permission_reference evidence.web_url,
    published_on date CHECK (isfinite(published_on)),
    effective_on date CHECK (isfinite(effective_on)),
    retrieved_at evidence.utc_time NOT NULL,
    last_checked_at evidence.utc_time NOT NULL,
    extraction_status text NOT NULL CHECK (extraction_status IN ('pending','ready','failed')),
    status text NOT NULL CHECK (status IN ('draft','active','superseded','withdrawn')),
    superseded_by uuid,
    UNIQUE (document_id, content_sha256),
    UNIQUE (document_id, id),
    FOREIGN KEY (source_id, document_id, is_synthetic) REFERENCES evidence.knowledge_documents (source_id, id, is_synthetic),
    FOREIGN KEY (source_id, run_id, is_synthetic) REFERENCES evidence.ingestion_runs (source_id, id, is_synthetic),
    FOREIGN KEY (document_id, superseded_by) REFERENCES evidence.knowledge_document_versions (document_id, id),
    CHECK (last_checked_at >= retrieved_at),
    CHECK (status <> 'active' OR (permission_status = 'permitted' AND extraction_status = 'ready')),
    CHECK (permission_status <> 'permitted' OR is_synthetic OR permission_reference IS NOT NULL),
    CHECK (superseded_by IS NULL OR (status = 'superseded' AND superseded_by <> id))
);
CREATE UNIQUE INDEX knowledge_one_active_version_idx ON evidence.knowledge_document_versions (document_id) WHERE status = 'active';

CREATE TABLE evidence.knowledge_chunks (
    id uuid PRIMARY KEY,
    version_id uuid NOT NULL REFERENCES evidence.knowledge_document_versions,
    extractor_version evidence.identifier NOT NULL,
    chunker_version evidence.identifier NOT NULL,
    ordinal integer NOT NULL CHECK (ordinal >= 0),
    page_number integer CHECK (page_number > 0),
    section evidence.label,
    text_content text NOT NULL CHECK (length(btrim(text_content)) BETWEEN 1 AND 100000),
    content_sha256 evidence.sha256 NOT NULL,
    UNIQUE (version_id, extractor_version, chunker_version, ordinal),
    CHECK (page_number IS NOT NULL OR section IS NOT NULL)
);
CREATE INDEX market_observations_run_idx ON evidence.market_observations (source_id, run_id);
CREATE INDEX trade_observations_run_idx ON evidence.trade_indicator_observations (source_id, run_id);
CREATE INDEX knowledge_versions_run_idx ON evidence.knowledge_document_versions (source_id, run_id);

-- This predicate is shared by write admission and reader projections.
CREATE FUNCTION evidence.source_allows(source evidence.data_sources, required_kind text)
RETURNS boolean LANGUAGE sql STABLE SET search_path = pg_catalog, pg_temp AS $$
    SELECT source.active AND source.authorization_status = 'verified'
        AND source.can_collect AND source.can_retain
        AND source.kind IN (required_kind, 'synthetic')
        AND (source.permission_expires_at IS NULL OR source.permission_expires_at > statement_timestamp())
$$;

CREATE FUNCTION evidence.check_source() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    source evidence.data_sources;
    required_kind text;
BEGIN
    SELECT * INTO source FROM evidence.data_sources WHERE id = NEW.source_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Unknown evidence source' USING ERRCODE = '23503';
    END IF;
    IF NEW.is_synthetic <> (source.kind = 'synthetic') THEN
        RAISE EXCEPTION 'Evidence classification does not match source' USING ERRCODE = '23514';
    END IF;
    required_kind := CASE TG_TABLE_NAME
        WHEN 'market_listings' THEN 'marketplace'
        WHEN 'market_observations' THEN 'marketplace'
        WHEN 'trade_indicator_observations' THEN 'trade'
        WHEN 'knowledge_documents' THEN 'knowledge'
        WHEN 'knowledge_document_versions' THEN 'knowledge'
    END;
    IF TG_TABLE_NAME = 'ingestion_runs' THEN
        IF NEW.run_type NOT IN ('inspection','validation')
            AND NOT evidence.source_allows(source, CASE NEW.run_type WHEN 'market' THEN 'marketplace' ELSE NEW.run_type END)
        THEN
            RAISE EXCEPTION 'Evidence source is not approved for this run' USING ERRCODE = '23514';
        END IF;
    ELSIF NOT evidence.source_allows(source, required_kind) THEN
        RAISE EXCEPTION 'Evidence source is not approved for this record' USING ERRCODE = '23514';
    END IF;
    IF TG_TABLE_NAME IN ('market_observations','trade_indicator_observations','knowledge_document_versions')
        AND to_jsonb(NEW)->>'permission_revision' <> source.permission_revision
    THEN
        RAISE EXCEPTION 'Evidence permission revision is stale' USING ERRCODE = '23514';
    END IF;
    IF TG_TABLE_NAME = 'trade_indicator_observations' THEN
        IF source.code = 'world-bank-wdi'
            AND NEW.indicator_code NOT IN ('BX.GSR.MRCH.CD','BM.GSR.MRCH.CD','NE.TRD.GNFS.ZS')
        THEN
            RAISE EXCEPTION 'Indicator is outside the approved WDI scope' USING ERRCODE = '23514';
        END IF;
    END IF;
    RETURN NEW;
END
$$;

CREATE FUNCTION evidence.check_chunk_version() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
BEGIN
    IF NOT EXISTS (
        SELECT FROM evidence.knowledge_document_versions v JOIN evidence.data_sources s ON s.id = v.source_id
        WHERE v.id = NEW.version_id AND v.permission_status = 'permitted' AND v.extraction_status = 'ready'
            AND v.status IN ('draft','active') AND v.permission_revision = s.permission_revision
            AND evidence.source_allows(s, 'knowledge')
    ) THEN
        RAISE EXCEPTION 'Chunk requires an approved extracted document version' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END
$$;

CREATE FUNCTION evidence.guard_run_update() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
BEGIN
    IF OLD.status <> 'running' THEN
        RAISE EXCEPTION 'Terminal ingestion run is immutable' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER ingestion_source BEFORE INSERT ON evidence.ingestion_runs FOR EACH ROW EXECUTE FUNCTION evidence.check_source();
CREATE TRIGGER listing_source BEFORE INSERT ON evidence.market_listings FOR EACH ROW EXECUTE FUNCTION evidence.check_source();
CREATE TRIGGER observation_source BEFORE INSERT ON evidence.market_observations FOR EACH ROW EXECUTE FUNCTION evidence.check_source();
CREATE TRIGGER trade_source BEFORE INSERT ON evidence.trade_indicator_observations FOR EACH ROW EXECUTE FUNCTION evidence.check_source();
CREATE TRIGGER document_source BEFORE INSERT ON evidence.knowledge_documents FOR EACH ROW EXECUTE FUNCTION evidence.check_source();
CREATE TRIGGER version_source BEFORE INSERT ON evidence.knowledge_document_versions FOR EACH ROW EXECUTE FUNCTION evidence.check_source();
CREATE TRIGGER chunk_version BEFORE INSERT ON evidence.knowledge_chunks FOR EACH ROW EXECUTE FUNCTION evidence.check_chunk_version();
CREATE TRIGGER ingestion_lifecycle BEFORE UPDATE ON evidence.ingestion_runs FOR EACH ROW EXECUTE FUNCTION evidence.guard_run_update();

-- Observed-only projections. Recheck current rights on every read.
CREATE VIEW evidence.current_market_evidence WITH (security_barrier = true) AS
SELECT o.id, l.market, l.source_url, s.code AS source_code, s.attribution, o.title, o.category,
    o.product_type, o.craft_technique, o.asking_price, o.currency, o.offer_kind, o.offer_basis,
    o.shipping_price, o.shipping_currency, o.shipping_destination, o.tax_included, o.observed_at, o.quality_status
FROM evidence.market_observations o
JOIN evidence.market_listings l ON l.id = o.listing_id
JOIN evidence.data_sources s ON s.id = o.source_id
WHERE NOT o.is_synthetic AND evidence.source_allows(s, 'marketplace') AND s.can_analyze
    AND o.permission_revision = s.permission_revision;

CREATE VIEW evidence.current_trade_evidence WITH (security_barrier = true) AS
SELECT t.id, s.code AS source_code, s.official_url, s.attribution, t.indicator_code, t.indicator_name,
    t.economy_code, t.reporting_year, t.observed_value, t.observation_status, t.unit, t.retrieved_at, t.source_revision
FROM evidence.trade_indicator_observations t JOIN evidence.data_sources s ON s.id = t.source_id
WHERE NOT t.is_synthetic AND evidence.source_allows(s, 'trade') AND s.can_analyze
    AND t.permission_revision = s.permission_revision;

CREATE VIEW evidence.current_knowledge_evidence WITH (security_barrier = true) AS
SELECT c.id AS chunk_id, v.id AS version_id, d.id AS document_id, d.issuing_authority, d.official_url,
    d.title, d.jurisdiction, d.language, v.edition, v.published_on, v.effective_on, v.retrieved_at,
    s.attribution, c.page_number, c.section, c.ordinal, c.text_content
FROM evidence.knowledge_chunks c
JOIN evidence.knowledge_document_versions v ON v.id = c.version_id
JOIN evidence.knowledge_documents d ON d.id = v.document_id
JOIN evidence.data_sources s ON s.id = d.source_id
WHERE NOT v.is_synthetic AND evidence.source_allows(s, 'knowledge') AND s.can_analyze
    AND v.permission_revision = s.permission_revision AND v.status = 'active'
    AND v.permission_status = 'permitted' AND v.extraction_status = 'ready'
    AND (v.effective_on IS NULL OR v.effective_on <= (statement_timestamp() AT TIME ZONE 'UTC')::date);

REVOKE ALL ON ALL TABLES IN SCHEMA evidence FROM PUBLIC, anon, authenticated, service_role, authenticator;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA evidence FROM PUBLIC, anon, authenticated, service_role, authenticator;
GRANT USAGE ON SCHEMA evidence TO cgai_evidence_writer, cgai_evidence_reader;
GRANT SELECT ON evidence.data_sources, evidence.ingestion_runs, evidence.market_listings,
    evidence.market_observations, evidence.trade_indicator_observations, evidence.data_quality_results,
    evidence.knowledge_documents, evidence.knowledge_document_versions, evidence.knowledge_chunks TO cgai_evidence_writer;
GRANT INSERT ON evidence.ingestion_runs, evidence.market_listings, evidence.market_observations,
    evidence.trade_indicator_observations, evidence.data_quality_results, evidence.knowledge_documents,
    evidence.knowledge_document_versions, evidence.knowledge_chunks TO cgai_evidence_writer;
GRANT UPDATE (completed_at, status, accepted_count, rejected_count, quarantined_count,
    warning_count, checkpoint, failure_code) ON evidence.ingestion_runs TO cgai_evidence_writer;
GRANT UPDATE (last_checked_at, extraction_status, status, superseded_by, permission_status, permission_reference)
    ON evidence.knowledge_document_versions TO cgai_evidence_writer;
GRANT EXECUTE ON FUNCTION evidence.source_allows(evidence.data_sources, text) TO cgai_evidence_writer, cgai_evidence_reader;
GRANT SELECT ON evidence.current_market_evidence, evidence.current_trade_evidence,
    evidence.current_knowledge_evidence TO cgai_evidence_reader;

INSERT INTO evidence.data_sources (code, name, kind, official_url, authorization_status,
    authorization_reference, permission_revision, reviewed_on, active, can_collect, can_retain,
    can_analyze, can_process_images, can_embed, retention_rule, attribution, permitted_scope)
VALUES
    ('etsy','Etsy Open API v3','marketplace','https://developers.etsy.com/documentation/','pending',
     'https://www.etsy.com/legal/api/','step-7.1','2026-12-08',false,false,false,false,false,false,
     'No project retention approved.','Etsy. Follow provider terms if approval is granted.','{"priority":"primary_inquiry"}'),
    ('ebay','eBay Browse API','marketplace','https://developer.ebay.com/develop/api/buy','pending',
     'https://developer.ebay.com/join/api-license-agreement','step-7.1','2026-12-08',false,false,false,false,false,false,
     'No project retention approved.','eBay. Follow provider terms if approval is granted.','{"priority":"fallback_inquiry"}'),
    ('world-bank-wdi','World Bank World Development Indicators','trade','https://data.worldbank.org/topic/trade','verified',
     'https://data.worldbank.org/summary-terms-of-use','step-7.1','2026-12-08',true,true,true,true,false,false,
     'Retain selected indicators under applicable dataset terms.','World Bank: World Development Indicators: upstream provider.',
     '{"indicators":["BX.GSR.MRCH.CD","BM.GSR.MRCH.CD","NE.TRD.GNFS.ZS"],"live_response_verified":false}'),
    ('un-comtrade','UN Comtrade','trade','https://comtrade.un.org/en/api-docs','pending',
     'https://comtrade.un.org/en/license-agreement','step-7.1','2026-12-08',false,false,false,false,false,false,
     'Defer until intended use is cleared.','United Nations Statistics Division.','{}'),
    ('eur-lex','EUR-Lex','knowledge','https://eur-lex.europa.eu/','verified',
     'https://eur-lex.europa.eu/content/legal-notice/legal-notice.html','step-7.1','2026-12-08',true,true,true,true,false,false,
     'Retain only individually cleared versions.','Credit the EU and provide the applicable notice and change attribution.',
     '{"document_review_required":true}'),
    ('access2markets','European Commission Access2Markets','knowledge','https://trade.ec.europa.eu/access-to-markets/en/content/labelling-and-packaging','verified',
     'https://trade.ec.europa.eu/access-to-markets/en/services-copyright','step-7.1','2026-12-08',true,true,true,true,false,false,
     'Retain only individually cleared EU-owned versions.','Credit the EU and disclose changes.','{"document_review_required":true}'),
    ('sri-lanka-edb','Sri Lanka Export Development Board','knowledge','https://www.srilankabusiness.com/exporters/guide/export-procedure.html','restricted',
     'https://www.srilankabusiness.com/terms-and-conditions.html','step-7.1','2026-12-08',false,false,false,false,false,false,
     'Reference link only.','Sri Lanka Export Development Board.','{}'),
    ('sri-lanka-customs','Sri Lanka Customs','knowledge','https://www.customs.gov.lk/services/exporting-goods/','pending',
     NULL,'step-7.1','2026-12-08',false,false,false,false,false,false,
     'Reference link only.','Sri Lanka Customs.','{}'),
    ('sri-lanka-commerce','Sri Lanka Department of Commerce','knowledge','https://doc.gov.lk/','pending',
     NULL,'step-7.1','2026-12-08',false,false,false,false,false,false,
     'Reference link only.','Sri Lanka Department of Commerce.','{}'),
    ('synthetic-development','Synthetic development fixtures','synthetic',NULL,'verified',
     NULL,'step-7.1','2026-12-08',true,true,true,true,false,false,
     'Development fixtures only.','Ceylon Global AI synthetic fixtures.','{"synthetic_only":true}');
