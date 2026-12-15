SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, pg_temp;

ALTER TABLE public.portfolio_publications
    ADD COLUMN discoverable boolean NOT NULL DEFAULT false;

GRANT SELECT (discoverable), UPDATE (discoverable)
    ON public.portfolio_publications TO cgai_profile_runtime;
GRANT SELECT (discoverable)
    ON public.portfolio_publications TO cgai_publication_reader;

CREATE INDEX portfolio_publications_discovery_order_idx
    ON public.portfolio_publications (lower(projection ->> 'business_name'), slug)
    WHERE discoverable;
