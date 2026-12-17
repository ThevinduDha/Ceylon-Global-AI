SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, pg_temp;

CREATE ROLE cgai_publication_reader NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE
    NOREPLICATION NOBYPASSRLS;
CREATE ROLE cgai_publication_login LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE
    NOREPLICATION NOBYPASSRLS;
GRANT cgai_publication_reader TO cgai_publication_login;
GRANT CONNECT ON DATABASE postgres TO cgai_publication_login;
GRANT USAGE ON SCHEMA public TO cgai_publication_reader;

CREATE TABLE public.portfolio_publications (
    portfolio_id uuid PRIMARY KEY,
    business_id uuid NOT NULL,
    slug text NOT NULL UNIQUE CHECK (slug ~ '^artisan-[0-9a-f]{16}$'),
    projection_version integer NOT NULL CHECK (projection_version = 1),
    projection jsonb NOT NULL CHECK (jsonb_typeof(projection) = 'object'),
    candidate_fingerprint bytea NOT NULL CHECK (octet_length(candidate_fingerprint) = 32),
    approved_revision integer NOT NULL CHECK (approved_revision > 0),
    approval_digest bytea NOT NULL CHECK (octet_length(approval_digest) = 32),
    published_at timestamptz NOT NULL DEFAULT statement_timestamp(),
    asset_count integer NOT NULL CHECK (asset_count BETWEEN 1 AND 12),
    UNIQUE (business_id, portfolio_id),
    FOREIGN KEY (business_id, portfolio_id, slug)
        REFERENCES public.portfolios(business_id, id, slug) ON DELETE CASCADE
);

CREATE TABLE public.portfolio_publication_assets (
    portfolio_id uuid NOT NULL,
    asset_id uuid NOT NULL,
    business_id uuid NOT NULL,
    product_id uuid NOT NULL,
    image_id uuid NOT NULL,
    object_key text NOT NULL,
    byte_size integer NOT NULL CHECK (byte_size BETWEEN 1 AND 2097152),
    PRIMARY KEY (portfolio_id, asset_id),
    UNIQUE (portfolio_id, image_id),
    CHECK (object_key = business_id::text || '/' || product_id::text || '/' || image_id::text || '.webp'),
    FOREIGN KEY (business_id, portfolio_id)
        REFERENCES public.portfolio_publications(business_id, portfolio_id) ON DELETE CASCADE,
    FOREIGN KEY (business_id, product_id, image_id)
        REFERENCES public.product_images(business_id, product_id, id) ON DELETE CASCADE
);
CREATE INDEX portfolio_publication_assets_source_idx
    ON public.portfolio_publication_assets (business_id, product_id, image_id);

ALTER TABLE public.portfolio_publications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portfolio_publication_assets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.portfolio_publications, public.portfolio_publication_assets
    FROM PUBLIC, anon, authenticated, service_role, authenticator;

CREATE POLICY portfolio_publications_owned ON public.portfolio_publications FOR ALL TO cgai_profile_runtime
    USING (EXISTS (SELECT FROM public.business_profiles b WHERE b.id = business_id AND b.onboarding_completed_at IS NOT NULL))
    WITH CHECK (EXISTS (SELECT FROM public.business_profiles b WHERE b.id = business_id AND b.onboarding_completed_at IS NOT NULL));
CREATE POLICY portfolio_publication_assets_owned ON public.portfolio_publication_assets FOR ALL TO cgai_profile_runtime
    USING (EXISTS (SELECT FROM public.business_profiles b WHERE b.id = business_id AND b.onboarding_completed_at IS NOT NULL))
    WITH CHECK (EXISTS (SELECT FROM public.business_profiles b WHERE b.id = business_id AND b.onboarding_completed_at IS NOT NULL));
CREATE POLICY portfolio_publications_reader ON public.portfolio_publications FOR SELECT TO cgai_publication_reader USING (true);
CREATE POLICY portfolio_publication_assets_reader ON public.portfolio_publication_assets FOR SELECT TO cgai_publication_reader USING (true);

GRANT SELECT (slug) ON public.portfolios TO cgai_profile_runtime;
GRANT SELECT (business_id, portfolio_id, slug, candidate_fingerprint, approved_revision, approval_digest, published_at),
    INSERT (business_id, portfolio_id, slug, projection_version, projection, candidate_fingerprint,
            approved_revision, approval_digest, asset_count), DELETE
    ON public.portfolio_publications TO cgai_profile_runtime;
GRANT SELECT (business_id, portfolio_id, product_id, image_id),
    INSERT (business_id, portfolio_id, product_id, image_id, asset_id, object_key, byte_size)
    ON public.portfolio_publication_assets TO cgai_profile_runtime;
GRANT SELECT (portfolio_id, slug, projection_version, projection, asset_count)
    ON public.portfolio_publications TO cgai_publication_reader;
GRANT SELECT (portfolio_id, asset_id, object_key, byte_size)
    ON public.portfolio_publication_assets TO cgai_publication_reader;

-- Preserve the private draft behavior and advance the portfolio only once even
-- when a source withdrawal affects both the draft and the published edition.
CREATE OR REPLACE FUNCTION public.remove_archived_portfolio_item() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    draft_id uuid;
    revoked_id uuid;
    old_rank integer;
    selected_image uuid;
BEGIN
    DELETE FROM public.portfolio_publications p WHERE p.business_id = NEW.business_id
        AND EXISTS (SELECT FROM public.portfolio_publication_assets a
            WHERE a.business_id = p.business_id AND a.portfolio_id = p.portfolio_id AND a.product_id = NEW.id)
        RETURNING portfolio_id INTO revoked_id;
    DELETE FROM public.portfolio_items WHERE business_id = NEW.business_id AND product_id = NEW.id
        RETURNING portfolio_id, position, image_id INTO draft_id, old_rank, selected_image;
    IF draft_id IS NOT NULL THEN
        SET CONSTRAINTS public.portfolio_items_rank DEFERRED;
        UPDATE public.portfolio_items SET position = position - 1
        WHERE business_id = NEW.business_id AND portfolio_id = draft_id AND position > old_rank;
    END IF;
    UPDATE public.portfolios SET revision = revision + 1,
        cover_image_id = CASE WHEN cover_image_id = selected_image THEN NULL ELSE cover_image_id END
    WHERE business_id = NEW.business_id AND id = coalesce(draft_id, revoked_id);
    RETURN NULL;
END
$$;

CREATE OR REPLACE FUNCTION public.clear_retired_portfolio_image() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    draft_id uuid;
    revoked_id uuid;
BEGIN
    DELETE FROM public.portfolio_publications p WHERE p.business_id = NEW.business_id
        AND EXISTS (SELECT FROM public.portfolio_publication_assets a
            WHERE a.business_id = p.business_id AND a.portfolio_id = p.portfolio_id
                AND a.product_id = NEW.product_id AND a.image_id = NEW.id)
        RETURNING portfolio_id INTO revoked_id;
    UPDATE public.portfolio_items SET image_id = NULL
    WHERE business_id = NEW.business_id AND product_id = NEW.product_id AND image_id = NEW.id
    RETURNING portfolio_id INTO draft_id;
    UPDATE public.portfolios SET revision = revision + 1,
        cover_image_id = CASE WHEN cover_image_id = NEW.id THEN NULL ELSE cover_image_id END
    WHERE business_id = NEW.business_id AND id = coalesce(draft_id, revoked_id);
    RETURN NULL;
END
$$;
