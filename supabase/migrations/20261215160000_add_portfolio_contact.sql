BEGIN;

ALTER TABLE public.portfolios
    ADD COLUMN contact jsonb,
    ADD CONSTRAINT portfolio_contact_shape CHECK (
        contact IS NULL OR (
            jsonb_typeof(contact) = 'object'
            AND contact <> '{}'::jsonb
            AND contact - ARRAY['email', 'website', 'facebook', 'instagram'] = '{}'::jsonb
            AND octet_length(contact::text) <= 2048
            AND NOT jsonb_path_exists(contact, '$.* ? (@.type() != "string")')
        )
    );

GRANT SELECT (contact), UPDATE (contact) ON public.portfolios TO cgai_profile_runtime;

CREATE OR REPLACE FUNCTION public.guard_portfolio_update() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
    -- A source purge can clear the cover through the foreign key.
    IF NEW.revision = OLD.revision AND OLD.cover_image_id IS NOT NULL
        AND NEW.cover_image_id IS NULL AND NEW.title IS NOT DISTINCT FROM OLD.title
        AND NEW.introduction IS NOT DISTINCT FROM OLD.introduction
        AND NEW.contact IS NOT DISTINCT FROM OLD.contact THEN
        NEW.revision := OLD.revision + 1;
    END IF;
    IF NEW.revision <> OLD.revision + 1 THEN
        RAISE EXCEPTION 'Expected one portfolio revision increment' USING ERRCODE = '23514';
    END IF;
    -- Revoking a saved contact or clearing the description also revokes the existing edition.
    IF (OLD.introduction IS NOT NULL AND NEW.introduction IS NULL)
        OR EXISTS (
            SELECT 1 FROM jsonb_each_text(OLD.contact) AS previous
            WHERE NEW.contact ->> previous.key IS DISTINCT FROM previous.value
        ) THEN
        DELETE FROM public.portfolio_publications
        WHERE business_id = OLD.business_id AND portfolio_id = OLD.id;
    END IF;
    NEW.updated_at := greatest(OLD.updated_at, clock_timestamp());
    RETURN NEW;
END
$$;

COMMIT;
