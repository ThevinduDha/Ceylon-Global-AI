SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, pg_temp;

CREATE SCHEMA product_ai;
REVOKE ALL ON SCHEMA product_ai FROM PUBLIC, anon, authenticated, service_role, authenticator;
GRANT USAGE ON SCHEMA product_ai TO cgai_profile_runtime;

CREATE TABLE product_ai.analyses (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL,
    product_id uuid NOT NULL,
    image_id uuid NOT NULL,
    base_revision integer NOT NULL CHECK (base_revision > 0),
    image_sha256 bytea NOT NULL CHECK (octet_length(image_sha256) = 32),
    request_key uuid NOT NULL,
    request_fingerprint bytea NOT NULL CHECK (octet_length(request_fingerprint) = 32),
    locale text NOT NULL CHECK (locale IN ('en', 'si', 'ta')),
    processing_notice_version text NOT NULL CHECK (char_length(processing_notice_version) BETWEEN 1 AND 64),
    external_processing_accepted boolean NOT NULL,
    model jsonb NOT NULL CHECK (jsonb_typeof(model) = 'object' AND pg_column_size(model) <= 2048
        AND model ?& ARRAY['provider','model_id','model_revision','prompt_version','schema_version','preprocessing_version']),
    state text NOT NULL DEFAULT 'running' CHECK (state IN ('running', 'succeeded', 'failed')),
    created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
    lease_expires_at timestamptz NOT NULL DEFAULT statement_timestamp() + interval '45 seconds',
    completed_at timestamptz,
    description_locale text CHECK (description_locale IN ('en', 'si', 'ta')),
    suggestions jsonb CHECK (jsonb_typeof(suggestions) = 'object' AND pg_column_size(suggestions) <= 8192),
    failure_code text CHECK (failure_code IN (
        'IMAGE_UNAVAILABLE','IMAGE_INVALID','ANALYSIS_TIMEOUT','ANALYSIS_INTERRUPTED',
        'PROVIDER_RATE_LIMITED','PROVIDER_UNAVAILABLE','PROVIDER_REFUSED','MODEL_OUTPUT_INVALID','ANALYSIS_STALE')),
    latency_ms integer CHECK (latency_ms >= 0),
    input_tokens integer CHECK (input_tokens >= 0),
    output_tokens integer CHECK (output_tokens >= 0),
    review_revision integer NOT NULL DEFAULT 0 CHECK (review_revision >= 0),
    review_decisions jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(review_decisions) = 'object' AND pg_column_size(review_decisions) <= 8192),
    confirmed_values jsonb CHECK (jsonb_typeof(confirmed_values) = 'object' AND pg_column_size(confirmed_values) <= 8192),
    confirmed_at timestamptz,
    confirmed_revision integer CHECK (confirmed_revision::bigint BETWEEN base_revision AND base_revision::bigint + 1),
    confirm_key uuid,
    confirm_fingerprint bytea CHECK (octet_length(confirm_fingerprint) = 32),
    FOREIGN KEY (business_id, product_id) REFERENCES public.products (business_id, id),
    FOREIGN KEY (business_id, product_id, image_id) REFERENCES public.product_images (business_id, product_id, id),
    UNIQUE (business_id, product_id, request_key),
    UNIQUE (business_id, product_id, confirm_key),
    CHECK (lease_expires_at = created_at + interval '45 seconds'),
    CHECK ((state = 'running') = (completed_at IS NULL)),
    CHECK (completed_at >= created_at),
    CHECK ((state = 'succeeded') = (suggestions IS NOT NULL)),
    CHECK ((state = 'failed') = (failure_code IS NOT NULL)),
    CHECK (state = 'succeeded' OR (description_locale IS NULL AND review_revision = 0 AND review_decisions = '{}')),
    CHECK ((suggestions #>> '{visual_description,value}' IS NOT NULL) = (description_locale IS NOT NULL)),
    CHECK ((confirmed_at IS NULL) = (confirmed_revision IS NULL) AND
           (confirmed_at IS NULL) = (confirm_key IS NULL) AND
           (confirmed_at IS NULL) = (confirm_fingerprint IS NULL) AND
           (confirmed_at IS NULL) = (confirmed_values IS NULL)),
    CHECK (confirmed_at IS NULL OR (state = 'succeeded' AND confirmed_at >= completed_at))
);

CREATE UNIQUE INDEX product_ai_single_running ON product_ai.analyses (business_id, product_id) WHERE state = 'running';
CREATE INDEX product_ai_image ON product_ai.analyses (business_id, product_id, image_id);

CREATE FUNCTION product_ai.guard_analysis() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    product_revision integer;
    product_status text;
    image_state text;
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.state <> 'running' THEN
            RAISE EXCEPTION 'Analysis must start running' USING ERRCODE = '23514';
        END IF;
    ELSIF OLD.state = 'running' THEN
        IF NEW.state = 'running' OR (NEW.state = 'succeeded' AND
            (statement_timestamp() >= OLD.lease_expires_at OR NEW.completed_at >= OLD.lease_expires_at OR NEW.review_revision <> 0
             OR NEW.review_decisions <> '{}' OR NEW.confirmed_at IS NOT NULL)) THEN
            RAISE EXCEPTION 'Invalid analysis completion' USING ERRCODE = '23514';
        END IF;
    ELSIF OLD.state <> 'succeeded' OR OLD.confirmed_at IS NOT NULL OR NEW.state <> OLD.state
        OR ROW(NEW.suggestions, NEW.description_locale, NEW.completed_at, NEW.failure_code,
               NEW.latency_ms, NEW.input_tokens, NEW.output_tokens) IS DISTINCT FROM
           ROW(OLD.suggestions, OLD.description_locale, OLD.completed_at, OLD.failure_code,
               OLD.latency_ms, OLD.input_tokens, OLD.output_tokens)
        OR NEW.review_revision::bigint <> OLD.review_revision::bigint + (NEW.review_decisions <> OLD.review_decisions)::int
        OR (NEW.confirmed_at IS NOT NULL AND NEW.review_decisions <> OLD.review_decisions) THEN
        RAISE EXCEPTION 'Invalid review transition' USING ERRCODE = '23514';
    END IF;

    IF NEW.state <> 'failed' THEN
        SELECT p.revision, p.status, i.state INTO product_revision, product_status, image_state
        FROM public.products p JOIN public.product_images i ON i.business_id = p.business_id AND i.product_id = p.id
        WHERE p.business_id = NEW.business_id AND p.id = NEW.product_id AND i.id = NEW.image_id;
        IF FOUND AND (product_revision <> coalesce(NEW.confirmed_revision, NEW.base_revision)
            OR product_status = 'archived' OR image_state <> 'ready') THEN
            RAISE EXCEPTION 'Analysis input is stale or unavailable' USING ERRCODE = '23514';
        END IF;
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER product_ai_analysis_guard BEFORE INSERT OR UPDATE ON product_ai.analyses
    FOR EACH ROW EXECUTE FUNCTION product_ai.guard_analysis();
ALTER TABLE product_ai.analyses ENABLE ROW LEVEL SECURITY;
CREATE POLICY product_ai_owner ON product_ai.analyses FOR ALL TO cgai_profile_runtime
    USING (EXISTS (SELECT FROM public.business_profiles b WHERE b.id = business_id AND b.onboarding_completed_at IS NOT NULL))
    WITH CHECK (EXISTS (SELECT FROM public.business_profiles b WHERE b.id = business_id AND b.onboarding_completed_at IS NOT NULL));

REVOKE ALL ON product_ai.analyses FROM PUBLIC, anon, authenticated, service_role, authenticator;
REVOKE ALL ON FUNCTION product_ai.guard_analysis() FROM PUBLIC, anon, authenticated, service_role, authenticator;
GRANT SELECT ON product_ai.analyses TO cgai_profile_runtime;
GRANT INSERT (business_id, product_id, image_id, base_revision, image_sha256, request_key,
    request_fingerprint, locale, processing_notice_version, external_processing_accepted, model)
    ON product_ai.analyses TO cgai_profile_runtime;
GRANT UPDATE (state, completed_at, description_locale, suggestions, failure_code, latency_ms,
    input_tokens, output_tokens, review_revision, review_decisions, confirmed_values, confirmed_at,
    confirmed_revision, confirm_key, confirm_fingerprint) ON product_ai.analyses TO cgai_profile_runtime;
