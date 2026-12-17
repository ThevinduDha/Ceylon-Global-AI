SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, pg_temp;

CREATE FUNCTION public.valid_product_codes(values_to_check text[], allowed text[], maximum integer)
RETURNS boolean LANGUAGE sql IMMUTABLE STRICT SECURITY INVOKER
SET search_path = pg_catalog, pg_temp
AS $$
    SELECT cardinality(values_to_check) = 0 OR (
        array_ndims(values_to_check) = 1
        AND array_lower(values_to_check, 1) = 1
        AND cardinality(values_to_check) <= maximum
        AND values_to_check <@ allowed
        AND cardinality(values_to_check) = (SELECT count(DISTINCT entry) FROM unnest(values_to_check) AS t(entry))
    )
$$;

CREATE TABLE public.products (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL REFERENCES public.business_profiles(id) ON DELETE CASCADE,
    create_key uuid NOT NULL,
    create_fingerprint bytea NOT NULL CHECK (octet_length(create_fingerprint) = 32),
    name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
    description text CHECK (char_length(description) BETWEEN 1 AND 2000),
    category text NOT NULL CHECK (category IN ('textile_fabric','apparel','accessory','home_textile','other_textile')),
    craft_type text NOT NULL CHECK (craft_type IN ('batik','handloom','other_handmade_textile')),
    materials text[] NOT NULL CHECK (public.valid_product_codes(materials, ARRAY['cotton','silk','linen','rayon','wool','synthetic_fibre','other'], 5)),
    colours text[] NOT NULL CHECK (public.valid_product_codes(colours, ARRAY['black','white','grey','brown','red','orange','yellow','green','blue','purple','pink','beige','multicolour','other'], 8)),
    production_technique text CHECK (production_technique IN ('wax_resist','hand_weaving','hand_dyeing','block_printing','embroidery','other')),
    length numeric CHECK (length BETWEEN 0.01 AND 100000 AND scale(length) <= 2),
    width numeric CHECK (width BETWEEN 0.01 AND 100000 AND scale(width) <= 2),
    height numeric CHECK (height BETWEEN 0.01 AND 100000 AND scale(height) <= 2),
    dimension_unit text CHECK (dimension_unit IN ('cm','in')),
    weight numeric CHECK (weight BETWEEN 0.01 AND 100000 AND scale(weight) <= 2),
    weight_unit text CHECK (weight_unit IN ('g','kg')),
    selling_price numeric CHECK (selling_price BETWEEN 0 AND 999999999.99 AND scale(selling_price) <= 2),
    production_cost numeric CHECK (production_cost BETWEEN 0 AND 999999999.99 AND scale(production_cost) <= 2),
    currency text CHECK (currency IN ('LKR','USD')),
    minimum_order_quantity integer CHECK (minimum_order_quantity BETWEEN 1 AND 100000),
    availability text CHECK (availability IN ('in_stock','made_to_order','unavailable')),
    lead_time_days integer CHECK (lead_time_days BETWEEN 0 AND 365),
    status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','archived')),
    revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
    created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
    updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
    UNIQUE (business_id, id),
    UNIQUE (business_id, create_key),
    CHECK ((dimension_unit IS NOT NULL) = (length IS NOT NULL OR width IS NOT NULL OR height IS NOT NULL)),
    CHECK ((weight_unit IS NOT NULL) = (weight IS NOT NULL)),
    CHECK ((currency IS NOT NULL) = (selling_price IS NOT NULL OR production_cost IS NOT NULL)),
    CHECK (updated_at >= created_at)
);

CREATE INDEX products_business_updated_idx ON public.products (business_id, updated_at, id);
CREATE INDEX products_business_created_idx ON public.products (business_id, created_at, id);

CREATE TABLE public.product_images (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL,
    product_id uuid NOT NULL,
    object_key text GENERATED ALWAYS AS (business_id::text || '/' || product_id::text || '/' || id::text || '.webp') STORED UNIQUE,
    upload_key uuid NOT NULL,
    request_fingerprint bytea NOT NULL CHECK (octet_length(request_fingerprint) = 32),
    reservation_revision integer NOT NULL CHECK (reservation_revision > 0),
    replaces_id uuid,
    width integer NOT NULL CHECK (width BETWEEN 1 AND 1920),
    height integer NOT NULL CHECK (height BETWEEN 1 AND 1920),
    byte_size integer NOT NULL CHECK (byte_size BETWEEN 1 AND 2097152),
    content_type text NOT NULL DEFAULT 'image/webp' CHECK (content_type = 'image/webp'),
    alt_text text CHECK (char_length(alt_text) BETWEEN 1 AND 160),
    state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','ready','retired')),
    position integer CHECK (position BETWEEN 0 AND 5),
    created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
    lease_expires_at timestamptz NOT NULL DEFAULT (statement_timestamp() + interval '15 minutes'),
    retired_at timestamptz,
    portfolio_unpublished boolean NOT NULL DEFAULT false,
    FOREIGN KEY (business_id, product_id) REFERENCES public.products(business_id, id) ON DELETE CASCADE,
    UNIQUE (business_id, id),
    UNIQUE (business_id, product_id, id),
    FOREIGN KEY (business_id, product_id, replaces_id) REFERENCES public.product_images(business_id, product_id, id),
    UNIQUE (product_id, upload_key),
    CONSTRAINT product_images_rank UNIQUE (product_id, position) DEFERRABLE INITIALLY IMMEDIATE,
    CHECK ((state = 'ready') = (position IS NOT NULL)),
    CHECK ((state = 'retired') = (retired_at IS NOT NULL)),
    CHECK (lease_expires_at > created_at AND (retired_at IS NULL OR retired_at >= created_at))
);

CREATE UNIQUE INDEX product_images_single_pending_idx ON public.product_images(product_id) WHERE state = 'pending';
CREATE INDEX product_images_lease_idx ON public.product_images(lease_expires_at) WHERE state = 'pending';
CREATE INDEX product_images_retirement_idx ON public.product_images(retired_at) WHERE state = 'retired';

CREATE FUNCTION public.guard_product_update() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
    IF NEW.revision <> OLD.revision + 1 THEN
        RAISE EXCEPTION 'Expected one product revision increment' USING ERRCODE = '23514';
    END IF;
    IF NEW.status <> OLD.status AND NOT (
        (OLD.status = 'draft' AND NEW.status IN ('active','archived'))
        OR (OLD.status = 'active' AND NEW.status = 'archived')
        OR (OLD.status = 'archived' AND NEW.status = 'draft')
    ) THEN
        RAISE EXCEPTION 'Invalid product status transition' USING ERRCODE = '23514';
    END IF;
    NEW.updated_at := greatest(OLD.updated_at, clock_timestamp());
    RETURN NEW;
END
$$;

CREATE FUNCTION public.guard_product_image_update() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
    IF OLD.state = 'retired' OR (OLD.state = 'ready' AND NEW.state = 'pending') THEN
        RAISE EXCEPTION 'Invalid image state transition' USING ERRCODE = '23514';
    END IF;
    IF NEW.state = 'retired' THEN
        NEW.retired_at := greatest(OLD.created_at, clock_timestamp());
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER products_update_guard BEFORE UPDATE ON public.products
    FOR EACH ROW EXECUTE FUNCTION public.guard_product_update();
CREATE TRIGGER product_images_update_guard BEFORE UPDATE ON public.product_images
    FOR EACH ROW EXECUTE FUNCTION public.guard_product_image_update();

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.products, public.product_images FROM PUBLIC, anon, authenticated, service_role, authenticator;
REVOKE ALL ON FUNCTION public.valid_product_codes(text[], text[], integer),
    public.guard_product_update(), public.guard_product_image_update() FROM PUBLIC, anon, authenticated, service_role, authenticator;
GRANT EXECUTE ON FUNCTION public.valid_product_codes(text[], text[], integer) TO cgai_profile_runtime;

-- business_profiles already applies verified transaction-local owner RLS.
CREATE POLICY products_owned ON public.products FOR ALL TO cgai_profile_runtime
    USING (EXISTS (SELECT FROM public.business_profiles AS b WHERE b.id = business_id AND b.onboarding_completed_at IS NOT NULL))
    WITH CHECK (EXISTS (SELECT FROM public.business_profiles AS b WHERE b.id = business_id AND b.onboarding_completed_at IS NOT NULL));

CREATE POLICY product_images_owned ON public.product_images FOR ALL TO cgai_profile_runtime
    USING (EXISTS (SELECT FROM public.business_profiles AS b WHERE b.id = business_id AND b.onboarding_completed_at IS NOT NULL))
    WITH CHECK (EXISTS (SELECT FROM public.business_profiles AS b WHERE b.id = business_id AND b.onboarding_completed_at IS NOT NULL));

GRANT SELECT (id, business_id, create_key, create_fingerprint, name, description, category, craft_type,
    materials, colours, production_technique, length, width, height, dimension_unit, weight, weight_unit,
    selling_price, production_cost, currency, minimum_order_quantity, availability, lead_time_days,
    status, revision, created_at, updated_at) ON public.products TO cgai_profile_runtime;
GRANT INSERT (business_id, create_key, create_fingerprint, name, description, category, craft_type,
    materials, colours, production_technique, length, width, height, dimension_unit, weight, weight_unit,
    selling_price, production_cost, currency, minimum_order_quantity, availability, lead_time_days)
    ON public.products TO cgai_profile_runtime;
GRANT UPDATE (name, description, category, craft_type, materials, colours, production_technique,
    length, width, height, dimension_unit, weight, weight_unit, selling_price, production_cost, currency,
    minimum_order_quantity, availability, lead_time_days, status, revision)
    ON public.products TO cgai_profile_runtime;

GRANT SELECT (id, business_id, product_id, object_key, upload_key, request_fingerprint, reservation_revision,
    replaces_id, width, height, byte_size, content_type, alt_text, state, position, created_at,
    lease_expires_at, retired_at, portfolio_unpublished) ON public.product_images TO cgai_profile_runtime;
GRANT INSERT (business_id, product_id, upload_key, request_fingerprint, reservation_revision,
    replaces_id, width, height, byte_size, alt_text) ON public.product_images TO cgai_profile_runtime;
GRANT UPDATE (state, position, alt_text, portfolio_unpublished) ON public.product_images TO cgai_profile_runtime;
