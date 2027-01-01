SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, pg_temp;

-- Existing orders retain their provider origin; simulation is explicit per order.
ALTER TABLE marketplace.orders ADD COLUMN payment_mode text NOT NULL DEFAULT 'provider'
    CHECK (payment_mode IN ('provider', 'simulation'));

CREATE OR REPLACE FUNCTION marketplace.order_projection(o marketplace.orders) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = pg_catalog, pg_temp AS $$
    SELECT jsonb_build_object('reference', o.reference, 'snapshot', o.snapshot,
        'unit_price', o.unit_price::text, 'quantity', o.quantity, 'total', o.total::text,
        'currency', o.currency, 'payment_status', o.payment_status, 'order_status', o.order_status,
        'sandbox', o.sandbox, 'payment_mode', o.payment_mode,
        'created_at', o.created_at, 'updated_at', o.updated_at,
        'provider_reference', o.provider_reference)
$$;

CREATE FUNCTION marketplace.place_simulated_order(p_asset uuid, p_revision integer, p_price numeric,
    p_currency text, p_quantity integer, p_key uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE buyer uuid; existing marketplace.orders%ROWTYPE; result jsonb;
BEGIN
    buyer := marketplace.actor('buyer');
    IF session_user <> 'cgai_buyer_login' OR buyer IS NULL THEN RETURN NULL; END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended(buyer::text, 0));
    SELECT * INTO existing FROM marketplace.orders WHERE buyer_id = buyer AND request_key = p_key;
    IF FOUND AND existing.payment_mode <> 'simulation' THEN RETURN NULL; END IF;
    result := marketplace.place_order(p_asset, p_revision, p_price, p_currency, p_quantity, p_key);
    IF result IS NULL THEN RETURN NULL; END IF;
    UPDATE marketplace.orders SET payment_mode = 'simulation'
      WHERE reference = (result ->> 'reference')::uuid RETURNING * INTO existing;
    RETURN marketplace.order_projection(existing);
END;
$$;

CREATE FUNCTION marketplace.simulate_payment(p_reference uuid, p_outcome text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE buyer uuid; existing marketplace.orders%ROWTYPE; target text;
BEGIN
    buyer := marketplace.actor('buyer');
    IF session_user <> 'cgai_buyer_login' OR buyer IS NULL
       OR p_outcome IS NULL OR p_outcome NOT IN ('success','failed','cancelled') THEN RETURN NULL; END IF;
    target := CASE WHEN p_outcome = 'success' THEN 'verified' ELSE p_outcome END;
    SELECT * INTO existing FROM marketplace.orders
      WHERE reference = p_reference AND buyer_id = buyer FOR UPDATE;
    IF NOT FOUND OR existing.payment_mode <> 'simulation' OR NOT existing.sandbox THEN RETURN NULL; END IF;
    -- Exact terminal retries return the same result without changing stock or time.
    IF existing.payment_status = target THEN RETURN marketplace.order_projection(existing); END IF;
    IF existing.payment_status <> 'pending' OR existing.order_status <> 'placed' THEN RETURN NULL; END IF;
    UPDATE marketplace.orders SET payment_status = target,
      order_status = CASE WHEN target IN ('failed','cancelled') THEN 'cancelled' ELSE order_status END,
      updated_at = statement_timestamp() WHERE reference = p_reference RETURNING * INTO existing;
    IF target IN ('failed','cancelled') THEN
        UPDATE marketplace.offers SET remaining = least(approved_quantity, remaining + existing.quantity)
        WHERE product_id = existing.product_id AND asset_id = existing.offer_asset
          AND revision = existing.offer_revision AND remaining IS NOT NULL;
    END IF;
    RETURN marketplace.order_projection(existing);
END;
$$;

REVOKE ALL ON FUNCTION marketplace.place_simulated_order(uuid,integer,numeric,text,integer,uuid),
    marketplace.simulate_payment(uuid,text) FROM PUBLIC, anon, authenticated, service_role, authenticator;
GRANT EXECUTE ON FUNCTION marketplace.place_simulated_order(uuid,integer,numeric,text,integer,uuid),
    marketplace.simulate_payment(uuid,text) TO cgai_buyer_login;

-- Provider callbacks cannot settle simulated orders.
CREATE OR REPLACE FUNCTION marketplace.notify(p_reference uuid, p_amount numeric, p_currency text, p_status text, p_provider text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE existing marketplace.orders%ROWTYPE;
BEGIN
    SELECT * INTO existing FROM marketplace.orders WHERE reference = p_reference FOR UPDATE;
    IF NOT FOUND OR existing.payment_mode <> 'provider' OR existing.total <> p_amount OR existing.currency <> p_currency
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
