SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, pg_temp;

CREATE ROLE cgai_buyer_login LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT CONNECT ON DATABASE postgres TO cgai_buyer_login;
CREATE SCHEMA gallery;
REVOKE ALL ON SCHEMA gallery FROM PUBLIC, anon, authenticated, service_role, authenticator;
GRANT USAGE ON SCHEMA gallery TO cgai_buyer_login;

-- The application UUID stays private. This unrelated handle survives changes to the public edition.
ALTER TABLE public.products ADD COLUMN gallery_id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE;

CREATE TABLE gallery.saved_items (
    buyer_id uuid NOT NULL REFERENCES app_access.actor_accounts (auth_user_id) ON DELETE CASCADE,
    kind text NOT NULL,
    target text NOT NULL,
    saved_at timestamptz NOT NULL DEFAULT statement_timestamp(),
    PRIMARY KEY (buyer_id, kind, target),
    CHECK ((kind = 'artisan' AND target ~ '^artisan-[0-9a-f]{16}$') OR
           (kind = 'product' AND target ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'))
);
CREATE INDEX saved_items_recent ON gallery.saved_items (buyer_id, saved_at DESC, kind, target);
ALTER TABLE gallery.saved_items ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION app_access.require_dashboard_actor(p_role text, p_lock boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
    IF p_role IS NULL OR p_role NOT IN ('buyer', 'operator') THEN RETURN false; END IF;
    IF p_lock THEN
        PERFORM 1 FROM app_access.actor_accounts WHERE role = p_role AND status = 'active' FOR SHARE;
        RETURN FOUND;
    END IF;
    RETURN EXISTS (SELECT FROM app_access.actor_accounts WHERE role = p_role AND status = 'active');
END;
$$;
GRANT cgai_actor_guard_owner TO postgres WITH SET TRUE, INHERIT TRUE;
GRANT CREATE ON SCHEMA app_access TO cgai_actor_guard_owner;
ALTER FUNCTION app_access.require_dashboard_actor(text, boolean) OWNER TO cgai_actor_guard_owner;
REVOKE ALL ON FUNCTION app_access.require_dashboard_actor(text, boolean) FROM PUBLIC, anon, authenticated, service_role, authenticator;
GRANT USAGE ON SCHEMA app_access TO cgai_buyer_login;
GRANT EXECUTE ON FUNCTION app_access.require_dashboard_actor(text, boolean) TO cgai_buyer_login;
REVOKE CREATE ON SCHEMA app_access FROM cgai_actor_guard_owner;
REVOKE cgai_actor_guard_owner FROM postgres GRANTED BY postgres;

CREATE POLICY gallery_owner ON gallery.saved_items TO cgai_buyer_login
USING (buyer_id::text = current_setting('cgai.profile_user_id', true)
    AND app_access.require_dashboard_actor('buyer', false))
WITH CHECK (buyer_id::text = current_setting('cgai.profile_user_id', true)
    AND app_access.require_dashboard_actor('buyer', true));
GRANT SELECT, DELETE ON gallery.saved_items TO cgai_buyer_login;
GRANT INSERT (buyer_id, kind, target) ON gallery.saved_items TO cgai_buyer_login;

-- Require the complete current asset set. A broken or partially revoked edition disappears in full.
CREATE VIEW gallery.current_editions WITH (security_barrier = true) AS
SELECT p.slug, p.projection, p.portfolio_id
FROM public.portfolio_publications p
WHERE p.discoverable AND p.projection_version = 1 AND p.projection ->> 'slug' = p.slug
  AND p.asset_count = (SELECT count(*) FROM public.portfolio_publication_assets a WHERE a.portfolio_id = p.portfolio_id)
  AND p.asset_count = (SELECT count(DISTINCT item #>> '{image,asset_id}')
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p.projection -> 'items') = 'array'
          THEN p.projection -> 'items' ELSE '[]'::jsonb END) item)
  AND NOT EXISTS (SELECT FROM public.portfolio_publication_assets a WHERE a.portfolio_id = p.portfolio_id
      AND NOT EXISTS (SELECT FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p.projection -> 'items') = 'array'
          THEN p.projection -> 'items' ELSE '[]'::jsonb END) item WHERE item #>> '{image,asset_id}' = a.asset_id::text));

CREATE VIEW gallery.current_items WITH (security_barrier = true) AS
SELECT 'artisan'::text AS kind, p.slug AS target, p.slug,
       p.projection ->> 'business_name' AS name, p.projection ->> 'business_name' AS business_name,
       NULL::text AS category, p.projection -> 'cover_image' AS image,
       jsonb_typeof(coalesce(p.projection -> 'contact', 'null'::jsonb)) = 'object' AS has_contact
FROM gallery.current_editions p
UNION ALL
SELECT 'product', source.gallery_id::text, p.slug,
       item ->> 'name', p.projection ->> 'business_name', item ->> 'category', item -> 'image',
       jsonb_typeof(coalesce(p.projection -> 'contact', 'null'::jsonb)) = 'object'
FROM gallery.current_editions p
CROSS JOIN LATERAL jsonb_array_elements(p.projection -> 'items') item
JOIN public.portfolio_publication_assets a
  ON a.portfolio_id = p.portfolio_id AND a.asset_id::text = item #>> '{image,asset_id}'
JOIN public.products source ON source.id = a.product_id AND source.business_id = a.business_id
WHERE source.status <> 'archived';

GRANT SELECT ON gallery.current_items TO cgai_buyer_login;
