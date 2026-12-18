SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, pg_temp;

CREATE SCHEMA marketplace;
REVOKE ALL ON SCHEMA marketplace FROM PUBLIC, anon, authenticated, service_role, authenticator;
CREATE ROLE cgai_payment_login LOGIN NOINHERIT NOBYPASSRLS;
GRANT CONNECT ON DATABASE postgres TO cgai_payment_login;
GRANT USAGE ON SCHEMA marketplace TO cgai_buyer_login, cgai_operator_login, cgai_profile_login, cgai_publication_login, cgai_payment_login;
ALTER DEFAULT PRIVILEGES IN SCHEMA marketplace REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

CREATE TABLE marketplace.offers (
    product_id uuid PRIMARY KEY REFERENCES public.products(id) ON DELETE CASCADE,
    asset_id uuid NOT NULL,
    revision integer NOT NULL,
    approved_quantity integer CHECK (approved_quantity BETWEEN 1 AND 100000),
    remaining integer CHECK (remaining BETWEEN 0 AND 100000),
    approved_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE TABLE marketplace.orders (
    reference uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    buyer_id uuid NOT NULL,
    artisan_id uuid NOT NULL,
    product_id uuid NOT NULL,
    request_key uuid NOT NULL,
    offer_asset uuid NOT NULL,
    offer_revision integer NOT NULL,
    snapshot jsonb NOT NULL,
    unit_price numeric(12,2) NOT NULL CHECK (unit_price > 0),
    quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 100000),
    total numeric(18,2) GENERATED ALWAYS AS (unit_price * quantity) STORED,
    currency text NOT NULL CHECK (currency IN ('LKR','USD')),
    payment_status text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending','verified','cancelled','failed','chargeback')),
    order_status text NOT NULL DEFAULT 'placed' CHECK (order_status IN ('placed','processing','fulfilled','cancelled')),
    provider_reference text UNIQUE,
    sandbox boolean NOT NULL DEFAULT true CHECK (sandbox),
    created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
    updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
    UNIQUE (buyer_id, request_key)
);
CREATE INDEX marketplace_buyer_orders ON marketplace.orders (buyer_id, created_at DESC);
CREATE INDEX marketplace_artisan_orders ON marketplace.orders (artisan_id, created_at DESC);
ALTER TABLE marketplace.offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.orders ENABLE ROW LEVEL SECURITY;

-- Only the current discoverable edition and exact owner-approved product revision qualify.
CREATE VIEW marketplace.current_offers WITH (security_barrier = true) AS
SELECT p.id AS product_id, p.business_id, p.gallery_id, a.asset_id, e.slug, p.revision,
       p.selling_price AS price, p.currency, p.availability,
       coalesce(p.minimum_order_quantity, 1) AS minimum_quantity, p.lead_time_days,
       o.remaining, p.materials, p.length, p.width, p.height, p.dimension_unit,
       p.weight, p.weight_unit, i AS item, e.projection ->> 'business_name' AS business_name
FROM marketplace.offers o
JOIN public.products p ON p.id = o.product_id AND p.revision = o.revision
JOIN public.portfolio_publication_assets a ON a.product_id = p.id AND a.asset_id = o.asset_id
JOIN gallery.current_editions e ON e.portfolio_id = a.portfolio_id
CROSS JOIN LATERAL jsonb_array_elements(e.projection -> 'items') i
WHERE i #>> '{image,asset_id}' = a.asset_id::text AND p.status = 'active'
  AND p.selling_price > 0 AND p.currency IN ('LKR','USD')
  AND p.availability IN ('in_stock','made_to_order')
  AND (p.availability = 'made_to_order' OR o.remaining >= coalesce(p.minimum_order_quantity, 1));

CREATE VIEW marketplace.public_offers WITH (security_barrier = true) AS
SELECT gallery_id, asset_id, slug, revision, price::text AS price, currency,
       availability, minimum_quantity, lead_time_days, materials,
       length::text, width::text, height::text, dimension_unit, weight::text, weight_unit,
       item ->> 'craft_type' AS craft_type
FROM marketplace.current_offers;
GRANT SELECT ON marketplace.public_offers TO cgai_buyer_login, cgai_publication_login;

CREATE VIEW marketplace.gallery_metadata WITH (security_barrier = true) AS
SELECT p.gallery_id::text AS target, i ->> 'craft_type' AS craft_type,
       CASE WHEN o.asset_id IS NOT NULL THEN to_jsonb(o) END AS offer
FROM gallery.current_editions e
CROSS JOIN LATERAL jsonb_array_elements(e.projection -> 'items') i
JOIN public.portfolio_publication_assets a ON a.portfolio_id = e.portfolio_id AND a.asset_id::text = i #>> '{image,asset_id}'
JOIN public.products p ON p.id = a.product_id
LEFT JOIN marketplace.public_offers o ON o.asset_id = a.asset_id;
GRANT SELECT ON marketplace.gallery_metadata TO cgai_buyer_login;

CREATE FUNCTION marketplace.actor(p_role text) RETURNS uuid
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    SELECT auth_user_id FROM app_access.actor_accounts
    WHERE auth_user_id::text = current_setting('cgai.profile_user_id', true)
      AND role = p_role AND status = 'active'
$$;

CREATE FUNCTION marketplace.approve(p_product uuid, p_revision integer, p_enabled boolean, p_remaining integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE selected public.products%ROWTYPE; asset uuid; owner uuid;
BEGIN
    owner := marketplace.actor('artisan');
    SELECT p.* INTO selected FROM public.products p JOIN public.business_profiles b ON b.id = p.business_id
      WHERE p.id = p_product AND b.owner_profile_id = owner;
    IF NOT FOUND THEN RETURN false; END IF;
    PERFORM 1 FROM public.business_profiles WHERE id = selected.business_id FOR NO KEY UPDATE;
    SELECT * INTO selected FROM public.products WHERE id = p_product;
    IF NOT FOUND OR selected.revision <> p_revision THEN RETURN false; END IF;
    IF NOT p_enabled THEN
        DELETE FROM marketplace.offers WHERE product_id = p_product;
        RETURN true;
    END IF;
    SELECT a.asset_id INTO asset FROM public.portfolio_publication_assets a
      JOIN gallery.current_editions e ON e.portfolio_id = a.portfolio_id WHERE a.product_id = p_product;
    IF asset IS NULL OR selected.status <> 'active' OR selected.selling_price IS NULL OR selected.selling_price <= 0
       OR selected.currency IS NULL OR selected.availability IS NULL OR selected.availability = 'unavailable'
       OR (selected.availability = 'in_stock' AND (p_remaining IS NULL OR p_remaining < coalesce(selected.minimum_order_quantity, 1) OR p_remaining > 100000))
       OR (selected.availability = 'made_to_order' AND p_remaining IS NOT NULL) THEN RETURN false; END IF;
    INSERT INTO marketplace.offers AS o (product_id, asset_id, revision, approved_quantity, remaining)
    VALUES (p_product, asset, p_revision, p_remaining, p_remaining)
    ON CONFLICT (product_id) DO UPDATE SET asset_id = excluded.asset_id, revision = excluded.revision,
        approved_quantity = excluded.approved_quantity, remaining = excluded.remaining, approved_at = statement_timestamp()
    WHERE (o.asset_id, o.revision, o.approved_quantity) IS DISTINCT FROM
          (excluded.asset_id, excluded.revision, excluded.approved_quantity);
    RETURN true;
END;
$$;

CREATE FUNCTION marketplace.own_offer(p_product uuid) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    SELECT jsonb_build_object(
        'approved', coalesce(o.revision = p.revision AND a.asset_id IS NOT NULL AND p.status = 'active', false),
        'available_quantity', CASE WHEN o.revision = p.revision AND a.asset_id IS NOT NULL THEN o.remaining END)
    FROM public.products p
    JOIN public.business_profiles b ON b.id = p.business_id
    LEFT JOIN marketplace.offers o ON o.product_id = p.id
    LEFT JOIN public.portfolio_publication_assets a ON a.asset_id = o.asset_id
       AND EXISTS (SELECT FROM gallery.current_editions e WHERE e.portfolio_id = a.portfolio_id)
    WHERE p.id = p_product AND b.owner_profile_id = marketplace.actor('artisan')
$$;

CREATE FUNCTION marketplace.order_projection(o marketplace.orders) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = pg_catalog, pg_temp AS $$
    SELECT jsonb_build_object('reference', o.reference, 'snapshot', o.snapshot,
        'unit_price', o.unit_price::text, 'quantity', o.quantity, 'total', o.total::text,
        'currency', o.currency, 'payment_status', o.payment_status, 'order_status', o.order_status,
        'sandbox', o.sandbox, 'created_at', o.created_at, 'updated_at', o.updated_at,
        'provider_reference', o.provider_reference)
$$;

CREATE FUNCTION marketplace.place_order(p_asset uuid, p_revision integer, p_price numeric,
    p_currency text, p_quantity integer, p_key uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE buyer uuid; offer marketplace.current_offers%ROWTYPE; existing marketplace.orders%ROWTYPE; business uuid; artisan uuid;
BEGIN
    buyer := marketplace.actor('buyer');
    IF buyer IS NULL OR p_quantity IS NULL OR p_quantity < 1 OR p_quantity > 100000 THEN RETURN NULL; END IF;
    -- Serialize retries for this buyer and serialize product changes with the existing business lock.
    PERFORM pg_advisory_xact_lock(hashtextextended(buyer::text, 0));
    SELECT * INTO existing FROM marketplace.orders WHERE buyer_id = buyer AND request_key = p_key;
    IF FOUND THEN
        IF existing.offer_asset = p_asset AND existing.offer_revision = p_revision AND existing.quantity = p_quantity
           AND existing.currency = p_currency AND existing.unit_price = p_price THEN RETURN marketplace.order_projection(existing); END IF;
        RETURN NULL;
    END IF;
    SELECT business_id INTO business FROM marketplace.current_offers WHERE asset_id = p_asset;
    IF NOT FOUND THEN RETURN NULL; END IF;
    SELECT owner_profile_id INTO artisan FROM public.business_profiles WHERE id = business FOR NO KEY UPDATE;
    SELECT * INTO offer FROM marketplace.current_offers WHERE asset_id = p_asset;
    IF NOT FOUND OR offer.revision <> p_revision OR offer.price <> p_price OR offer.currency <> p_currency
       OR p_quantity < offer.minimum_quantity OR (offer.availability = 'in_stock' AND p_quantity > offer.remaining) THEN RETURN NULL; END IF;
    INSERT INTO marketplace.orders (buyer_id, artisan_id, product_id, request_key, offer_asset, offer_revision, snapshot, unit_price, quantity, currency)
    VALUES (buyer, artisan, offer.product_id, p_key, p_asset, p_revision,
       offer.item || jsonb_build_object('business_name', offer.business_name, 'slug', offer.slug), offer.price, p_quantity, offer.currency)
    RETURNING * INTO existing;
    IF offer.availability = 'in_stock' THEN
        UPDATE marketplace.offers SET remaining = remaining - p_quantity WHERE product_id = offer.product_id;
    END IF;
    RETURN marketplace.order_projection(existing);
END;
$$;

CREATE FUNCTION marketplace.orders_for(p_role text) RETURNS SETOF jsonb
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    SELECT marketplace.order_projection(o) FROM marketplace.orders o
    WHERE (session_user = 'cgai_buyer_login' AND p_role = 'buyer' AND buyer_id = marketplace.actor('buyer'))
       OR (session_user = 'cgai_profile_login' AND p_role = 'artisan' AND artisan_id = marketplace.actor('artisan'))
    ORDER BY created_at DESC, reference DESC
$$;

CREATE FUNCTION marketplace.fulfil(p_reference uuid, p_status text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
    UPDATE marketplace.orders SET order_status = p_status, updated_at = statement_timestamp()
    WHERE reference = p_reference AND artisan_id = marketplace.actor('artisan') AND payment_status = 'verified'
      AND ((order_status = 'placed' AND p_status = 'processing') OR (order_status = 'processing' AND p_status = 'fulfilled'));
    RETURN FOUND;
END;
$$;

CREATE FUNCTION marketplace.notify(p_reference uuid, p_amount numeric, p_currency text, p_status text, p_provider text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE existing marketplace.orders%ROWTYPE;
BEGIN
    SELECT * INTO existing FROM marketplace.orders WHERE reference = p_reference FOR UPDATE;
    IF NOT FOUND OR existing.total <> p_amount OR existing.currency <> p_currency
       OR p_provider IS NULL OR length(p_provider) NOT BETWEEN 1 AND 100
       OR (existing.provider_reference IS NOT NULL AND existing.provider_reference <> p_provider) THEN RETURN false; END IF;
    IF existing.payment_status = p_status AND existing.provider_reference = p_provider THEN RETURN true; END IF;
    IF NOT ((existing.payment_status = 'pending' AND p_status IN ('pending','verified','cancelled','failed'))
         OR (existing.payment_status = 'verified' AND p_status = 'chargeback')) THEN RETURN false; END IF;
    IF EXISTS (SELECT FROM marketplace.orders WHERE provider_reference = p_provider AND reference <> p_reference) THEN
        RETURN false;
    END IF;
    UPDATE marketplace.orders SET payment_status = p_status, provider_reference = p_provider,
      order_status = CASE WHEN p_status IN ('cancelled','failed') THEN 'cancelled' ELSE order_status END,
      updated_at = statement_timestamp() WHERE reference = p_reference;
    IF p_status IN ('cancelled','failed') THEN
        UPDATE marketplace.offers SET remaining = least(approved_quantity, remaining + existing.quantity)
        WHERE product_id = existing.product_id AND asset_id = existing.offer_asset
          AND revision = existing.offer_revision AND remaining IS NOT NULL;
    END IF;
    RETURN true;
EXCEPTION WHEN unique_violation THEN
    RETURN false;
END;
$$;

CREATE FUNCTION marketplace.monitor() RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    SELECT jsonb_build_object(
      'counts', coalesce((SELECT jsonb_object_agg(payment_status, n) FROM (SELECT payment_status, count(*) n FROM marketplace.orders GROUP BY payment_status) s), '{}'::jsonb),
      'totals', coalesce((SELECT jsonb_object_agg(currency, amount) FROM (SELECT currency, sum(total)::text AS amount FROM marketplace.orders WHERE payment_status = 'verified' GROUP BY currency) s), '{}'::jsonb),
      'recent', coalesce((SELECT jsonb_agg(marketplace.order_projection(o)) FROM (SELECT * FROM marketplace.orders ORDER BY created_at DESC LIMIT 20) o), '[]'::jsonb))
    WHERE marketplace.actor('operator') IS NOT NULL
$$;

REVOKE ALL ON ALL TABLES IN SCHEMA marketplace FROM PUBLIC, anon, authenticated, service_role, authenticator;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA marketplace FROM PUBLIC, anon, authenticated, service_role, authenticator;
GRANT EXECUTE ON FUNCTION marketplace.approve(uuid, integer, boolean, integer), marketplace.fulfil(uuid, text),
    marketplace.orders_for(text), marketplace.own_offer(uuid) TO cgai_profile_login;
GRANT EXECUTE ON FUNCTION marketplace.place_order(uuid, integer, numeric, text, integer, uuid),
    marketplace.orders_for(text) TO cgai_buyer_login;
GRANT EXECUTE ON FUNCTION marketplace.monitor() TO cgai_operator_login;
GRANT EXECUTE ON FUNCTION marketplace.notify(uuid, numeric, text, text, text) TO cgai_payment_login;
