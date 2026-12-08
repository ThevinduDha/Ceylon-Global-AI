SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, pg_temp;

CREATE TABLE public.portfolios (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL UNIQUE REFERENCES public.business_profiles(id) ON DELETE CASCADE,
    slug text NOT NULL UNIQUE DEFAULT (
        'artisan-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12) ||
        right(replace(gen_random_uuid()::text, '-', ''), 4)
    ) CHECK (slug ~ '^artisan-[0-9a-f]{16}$'),
    title text CHECK (char_length(title) BETWEEN 1 AND 120),
    introduction text CHECK (char_length(introduction) BETWEEN 1 AND 1500),
    cover_image_id uuid,
    revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
    created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
    updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
    UNIQUE (business_id, id),
    UNIQUE (business_id, id, slug),
    FOREIGN KEY (business_id, cover_image_id)
        REFERENCES public.product_images(business_id, id) ON DELETE SET NULL (cover_image_id),
    CHECK (updated_at >= created_at)
);

CREATE TABLE public.portfolio_items (
    business_id uuid NOT NULL,
    portfolio_id uuid NOT NULL,
    product_id uuid NOT NULL,
    image_id uuid,
    position integer NOT NULL CHECK (position BETWEEN 0 AND 11),
    PRIMARY KEY (portfolio_id, product_id),
    CONSTRAINT portfolio_items_rank UNIQUE (portfolio_id, position) DEFERRABLE INITIALLY IMMEDIATE,
    FOREIGN KEY (business_id, portfolio_id)
        REFERENCES public.portfolios(business_id, id) ON DELETE CASCADE,
    FOREIGN KEY (business_id, product_id)
        REFERENCES public.products(business_id, id) ON DELETE CASCADE,
    FOREIGN KEY (business_id, product_id, image_id)
        REFERENCES public.product_images(business_id, product_id, id) ON DELETE SET NULL (image_id)
);

CREATE INDEX portfolios_cover_idx ON public.portfolios (business_id, cover_image_id);
CREATE INDEX portfolio_items_source_idx ON public.portfolio_items (business_id, product_id, image_id);
CREATE INDEX portfolio_items_parent_idx ON public.portfolio_items (business_id, portfolio_id);

ALTER TABLE public.portfolios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portfolio_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.portfolios, public.portfolio_items FROM PUBLIC, anon, authenticated, service_role, authenticator;
CREATE POLICY portfolios_owned ON public.portfolios FOR ALL TO cgai_profile_runtime
    USING (EXISTS (SELECT FROM public.business_profiles AS b WHERE b.id = business_id AND b.onboarding_completed_at IS NOT NULL))
    WITH CHECK (EXISTS (SELECT FROM public.business_profiles AS b WHERE b.id = business_id AND b.onboarding_completed_at IS NOT NULL));
CREATE POLICY portfolio_items_owned ON public.portfolio_items FOR ALL TO cgai_profile_runtime
    USING (EXISTS (SELECT FROM public.business_profiles AS b WHERE b.id = business_id AND b.onboarding_completed_at IS NOT NULL))
    WITH CHECK (EXISTS (SELECT FROM public.business_profiles AS b WHERE b.id = business_id AND b.onboarding_completed_at IS NOT NULL));
GRANT SELECT (id, business_id, title, introduction, cover_image_id, revision, created_at, updated_at),
    INSERT (business_id), UPDATE (title, introduction, cover_image_id, revision)
    ON public.portfolios TO cgai_profile_runtime;
GRANT SELECT (business_id, portfolio_id, product_id, image_id, position),
    INSERT (business_id, portfolio_id, product_id, image_id, position),
    UPDATE (image_id, position), DELETE ON public.portfolio_items TO cgai_profile_runtime;

CREATE FUNCTION public.guard_portfolio_update() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
    -- A source purge can clear the cover through the foreign key.
    IF NEW.revision = OLD.revision AND OLD.cover_image_id IS NOT NULL
        AND NEW.cover_image_id IS NULL AND NEW.title IS NOT DISTINCT FROM OLD.title
        AND NEW.introduction IS NOT DISTINCT FROM OLD.introduction THEN
        NEW.revision := OLD.revision + 1;
    END IF;
    IF NEW.revision <> OLD.revision + 1 THEN
        RAISE EXCEPTION 'Expected one portfolio revision increment' USING ERRCODE = '23514';
    END IF;
    NEW.updated_at := greatest(OLD.updated_at, clock_timestamp());
    RETURN NEW;
END
$$;

CREATE FUNCTION public.guard_portfolio_item() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
    IF NOT EXISTS (SELECT FROM public.products p WHERE p.business_id = NEW.business_id
        AND p.id = NEW.product_id AND p.status = 'active')
        OR (NEW.image_id IS NOT NULL AND NOT EXISTS (
            SELECT FROM public.product_images i WHERE i.business_id = NEW.business_id
                AND i.product_id = NEW.product_id AND i.id = NEW.image_id AND i.state = 'ready'
        )) THEN
        RAISE EXCEPTION 'Portfolio selection is ineligible' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END
$$;

CREATE FUNCTION public.check_portfolio_cover() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    target uuid;
BEGIN
    IF TG_TABLE_NAME = 'portfolios' THEN
        target := NEW.id;
    ELSIF TG_OP = 'DELETE' THEN
        target := OLD.portfolio_id;
    ELSE
        target := NEW.portfolio_id;
    END IF;
    IF EXISTS (
        SELECT FROM public.portfolios p WHERE p.id = target AND p.cover_image_id IS NOT NULL
        AND NOT EXISTS (SELECT FROM public.portfolio_items i
            WHERE i.business_id = p.business_id AND i.portfolio_id = p.id AND i.image_id = p.cover_image_id)
    ) THEN
        RAISE EXCEPTION 'Portfolio cover must be a selected image' USING ERRCODE = '23514';
    END IF;
    RETURN NULL;
END
$$;

CREATE FUNCTION public.remove_archived_portfolio_item() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    draft_id uuid;
    old_rank integer;
    selected_image uuid;
BEGIN
    DELETE FROM public.portfolio_items WHERE business_id = NEW.business_id AND product_id = NEW.id
        RETURNING portfolio_id, position, image_id INTO draft_id, old_rank, selected_image;
    IF FOUND THEN
        SET CONSTRAINTS public.portfolio_items_rank DEFERRED;
        UPDATE public.portfolio_items SET position = position - 1
        WHERE business_id = NEW.business_id AND portfolio_id = draft_id AND position > old_rank;
        UPDATE public.portfolios SET revision = revision + 1,
            cover_image_id = CASE WHEN cover_image_id = selected_image THEN NULL ELSE cover_image_id END
        WHERE business_id = NEW.business_id AND id = draft_id;
    END IF;
    RETURN NULL;
END
$$;

CREATE FUNCTION public.clear_retired_portfolio_image() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    draft_id uuid;
BEGIN
    UPDATE public.portfolio_items SET image_id = NULL
    WHERE business_id = NEW.business_id AND product_id = NEW.product_id AND image_id = NEW.id
    RETURNING portfolio_id INTO draft_id;
    IF FOUND THEN
        UPDATE public.portfolios SET revision = revision + 1,
            cover_image_id = CASE WHEN cover_image_id = NEW.id THEN NULL ELSE cover_image_id END
        WHERE business_id = NEW.business_id AND id = draft_id;
    END IF;
    RETURN NULL;
END
$$;

CREATE TRIGGER portfolios_guard BEFORE UPDATE ON public.portfolios
    FOR EACH ROW EXECUTE FUNCTION public.guard_portfolio_update();
CREATE TRIGGER portfolio_items_guard BEFORE INSERT OR UPDATE ON public.portfolio_items
    FOR EACH ROW EXECUTE FUNCTION public.guard_portfolio_item();
CREATE CONSTRAINT TRIGGER portfolios_cover_check AFTER INSERT OR UPDATE ON public.portfolios
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.check_portfolio_cover();
CREATE CONSTRAINT TRIGGER portfolio_items_cover_check AFTER INSERT OR UPDATE OR DELETE ON public.portfolio_items
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.check_portfolio_cover();
CREATE TRIGGER products_portfolio_archive AFTER UPDATE OF status ON public.products
    FOR EACH ROW WHEN (OLD.status <> NEW.status AND NEW.status = 'archived')
    EXECUTE FUNCTION public.remove_archived_portfolio_item();
CREATE TRIGGER product_images_portfolio_retirement AFTER UPDATE OF state ON public.product_images
    FOR EACH ROW WHEN (OLD.state = 'ready' AND NEW.state = 'retired')
    EXECUTE FUNCTION public.clear_retired_portfolio_image();

REVOKE ALL ON FUNCTION public.guard_portfolio_update(), public.guard_portfolio_item(),
    public.check_portfolio_cover(), public.remove_archived_portfolio_item(), public.clear_retired_portfolio_image()
    FROM PUBLIC, anon, authenticated, service_role, authenticator;
