SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, pg_temp;

CREATE TABLE product_ai.embedding_profiles (
    id text PRIMARY KEY,
    model_id text NOT NULL,
    model_revision text NOT NULL,
    weight_sha256 text NOT NULL CHECK (weight_sha256 ~ '^[0-9a-f]{64}$'),
    preprocessing_version text NOT NULL,
    text_version text NOT NULL,
    runtime_version text NOT NULL,
    normalization_version text NOT NULL,
    dimension integer NOT NULL CHECK (dimension = 512),
    UNIQUE (model_id, model_revision, weight_sha256, preprocessing_version,
        text_version, runtime_version, normalization_version, dimension)
);

INSERT INTO product_ai.embedding_profiles VALUES (
    'laion-vit-b32-paired-v1', 'laion/CLIP-ViT-B-32-laion2B-s34B-b79K',
    '1a25a446712ba5ee05982a381eed697ef9b435cf',
    '74813fbcdc750f235c9784c367ca1394d2a5c25eb0aac92761752ac239db7cff',
    'laion-vit-b32-224-rgb-v1', 'confirmed-catalogue-en-v1',
    'transformers-4.57.6-torch-2.10.0-cu126-fp32-sdpa', 'l2-fp32-v1', 512
);

CREATE UNIQUE INDEX product_ai_embedding_analysis_source
    ON product_ai.analyses (business_id, product_id, image_id, id);

CREATE TABLE product_ai.embeddings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL,
    product_id uuid NOT NULL,
    image_id uuid NOT NULL,
    analysis_id uuid NOT NULL,
    product_revision integer NOT NULL CHECK (product_revision > 0),
    profile_id text NOT NULL REFERENCES product_ai.embedding_profiles (id),
    modality text NOT NULL CHECK (modality IN ('visual', 'text')),
    image_sha256 bytea NOT NULL CHECK (octet_length(image_sha256) = 32),
    input_sha256 bytea NOT NULL CHECK (octet_length(input_sha256) = 32),
    embedding extensions.vector(512) NOT NULL
        CHECK (abs(extensions.vector_norm(embedding) - 1) <= 0.0001),
    created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
    FOREIGN KEY (business_id, product_id, image_id, analysis_id)
        REFERENCES product_ai.analyses (business_id, product_id, image_id, id),
    UNIQUE (business_id, product_id, analysis_id, product_revision, profile_id, modality)
);

CREATE FUNCTION product_ai.guard_embedding() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
    IF NOT EXISTS (
        SELECT FROM product_ai.analyses a
        JOIN public.products p ON (p.business_id, p.id) = (a.business_id, a.product_id)
        JOIN public.product_images i ON (i.business_id, i.product_id, i.id) =
            (a.business_id, a.product_id, a.image_id)
        JOIN product_ai.embedding_profiles m ON m.id = NEW.profile_id
        WHERE (a.business_id, a.product_id, a.image_id, a.id) =
              (NEW.business_id, NEW.product_id, NEW.image_id, NEW.analysis_id)
          AND a.state = 'succeeded' AND a.confirmed_at IS NOT NULL
          AND a.confirmed_revision = NEW.product_revision
          AND a.image_sha256 = NEW.image_sha256
          AND p.revision = NEW.product_revision AND p.status <> 'archived' AND i.state = 'ready'
          AND a.model->>'provider' = 'local-openclip-hybrid'
          AND a.model->>'model_id' = m.model_id AND a.model->>'model_revision' = m.model_revision
          AND a.model #>> '{image_preparation,processor_profile}' = m.preprocessing_version
          AND (NEW.modality = 'text' OR a.model #>> '{image_preparation,clip_sha256}' = encode(NEW.input_sha256, 'hex'))
    ) THEN
        RAISE EXCEPTION 'Embedding source is stale or incompatible' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER product_ai_embedding_guard BEFORE INSERT ON product_ai.embeddings
    FOR EACH ROW EXECUTE FUNCTION product_ai.guard_embedding();

ALTER TABLE product_ai.embeddings ENABLE ROW LEVEL SECURITY;
CREATE POLICY product_embedding_owner ON product_ai.embeddings FOR ALL TO cgai_profile_runtime
    USING (EXISTS (SELECT FROM public.business_profiles b WHERE b.id = business_id AND b.onboarding_completed_at IS NOT NULL))
    WITH CHECK (EXISTS (SELECT FROM public.business_profiles b WHERE b.id = business_id AND b.onboarding_completed_at IS NOT NULL));

CREATE VIEW product_ai.current_embeddings WITH (security_invoker = true) AS
SELECT e.* FROM product_ai.embeddings e
JOIN public.products p ON (p.business_id, p.id) = (e.business_id, e.product_id)
JOIN public.product_images i ON (i.business_id, i.product_id, i.id) = (e.business_id, e.product_id, e.image_id)
WHERE p.revision = e.product_revision AND p.status <> 'archived' AND i.state = 'ready'
  AND EXISTS (
      SELECT FROM product_ai.embeddings other
      WHERE (other.business_id, other.product_id, other.analysis_id, other.product_revision, other.profile_id) =
            (e.business_id, e.product_id, e.analysis_id, e.product_revision, e.profile_id)
        AND other.modality <> e.modality
  );

REVOKE ALL ON product_ai.embedding_profiles, product_ai.embeddings, product_ai.current_embeddings
    FROM PUBLIC, anon, authenticated, service_role, authenticator;
REVOKE ALL ON FUNCTION product_ai.guard_embedding() FROM PUBLIC, anon, authenticated, service_role, authenticator;
GRANT SELECT ON product_ai.embedding_profiles, product_ai.embeddings, product_ai.current_embeddings TO cgai_profile_runtime;
GRANT INSERT (business_id, product_id, image_id, analysis_id, product_revision, profile_id,
    modality, image_sha256, input_sha256, embedding) ON product_ai.embeddings TO cgai_profile_runtime;
