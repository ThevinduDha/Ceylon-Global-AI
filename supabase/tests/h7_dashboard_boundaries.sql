-- Run only in a disposable database with the H7.4–H7.7 candidate migrations.
BEGIN;

INSERT INTO auth.users (id, email) VALUES
 ('10000000-0000-4000-8000-000000000001', 'fixture-buyer-a@example.test'),
 ('10000000-0000-4000-8000-000000000002', 'fixture-buyer-b@example.test'),
 ('10000000-0000-4000-8000-000000000003', 'fixture-operator@example.test'),
 ('10000000-0000-4000-8000-000000000004', 'fixture-maker-a@example.test'),
 ('10000000-0000-4000-8000-000000000005', 'fixture-maker-b@example.test');
INSERT INTO app_access.actor_accounts (auth_user_id, role)
SELECT id, CASE WHEN email LIKE 'fixture-buyer-%' THEN 'buyer' WHEN email LIKE 'fixture-maker-%' THEN 'artisan' ELSE 'operator' END
FROM auth.users WHERE email LIKE 'fixture-%@example.test';
INSERT INTO public.profiles (id, full_name)
SELECT id, 'Fictional maker' FROM auth.users WHERE email LIKE 'fixture-maker-%';
INSERT INTO public.business_profiles (id, owner_profile_id, name, business_type, district_code, business_stage, primary_craft) VALUES
 ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004', 'Fictional workshop A', 'small_business', 'galle', 'selling', 'batik'),
 ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000005', 'Fictional workshop B', 'small_business', 'galle', 'selling', 'batik');
INSERT INTO public.products (id, business_id, create_key, create_fingerprint, name, category, craft_type, materials, colours, status)
SELECT gen_random_uuid(), '20000000-0000-4000-8000-000000000001', gen_random_uuid(), sha256('fixture'::bytea),
       'Owner item ' || value, 'apparel', 'batik', '{}', '{}', CASE WHEN value <= 31 THEN 'active' ELSE 'archived' END
FROM generate_series(1, 34) value;
INSERT INTO public.products (id, business_id, create_key, create_fingerprint, name, category, craft_type, materials, colours, status) VALUES
 ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', gen_random_uuid(), sha256('fixture'::bytea), 'Private label A', 'apparel', 'batik', '{}', '{}', 'active'),
 ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', gen_random_uuid(), sha256('fixture'::bytea), 'Private label B', 'apparel', 'batik', '{}', '{}', 'active');
INSERT INTO public.product_images (id, business_id, product_id, upload_key, request_fingerprint, reservation_revision, width, height, byte_size)
VALUES ('40000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', gen_random_uuid(), sha256('fixture'::bytea), 1, 400, 400, 42);
UPDATE public.product_images SET state = 'ready', position = 0 WHERE id = '40000000-0000-4000-8000-000000000001';
INSERT INTO public.portfolios (id, business_id, slug)
VALUES ('50000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'artisan-0000000000000001');
INSERT INTO public.portfolio_publications
    (portfolio_id, business_id, slug, projection_version, projection, candidate_fingerprint, approved_revision, approval_digest, asset_count, discoverable)
SELECT p.id, p.business_id, p.slug, 1,
    jsonb_build_object('slug', p.slug, 'title', 'Fixture title', 'introduction', 'Fictional review fixture',
        'business_name', 'Public workshop', 'cover_image', img, 'items',
        jsonb_build_array(jsonb_build_object('name', 'Public cloth', 'description', null, 'category', 'apparel', 'craft_type', 'batik', 'image', img))),
    sha256('fixture'::bytea), 1, sha256('fixture-approval'::bytea), 1, true
FROM public.portfolios p CROSS JOIN (SELECT jsonb_build_object(
    'asset_id', '60000000-0000-4000-8000-000000000001', 'width', 400, 'height', 400, 'alt_text', null
) AS img) a WHERE p.slug = 'artisan-0000000000000001';
INSERT INTO public.portfolio_publication_assets (portfolio_id, asset_id, business_id, product_id, image_id, object_key, byte_size)
SELECT '50000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', business_id, product_id, id, object_key, byte_size
FROM public.product_images WHERE id = '40000000-0000-4000-8000-000000000001';

SET LOCAL ROLE cgai_profile_login;
SELECT set_config('cgai.profile_user_id', '10000000-0000-4000-8000-000000000004', true);
DO $$ BEGIN
    IF (SELECT count(*) FROM public.products) <> 35 OR
       (SELECT count(*) FROM public.products WHERE status = 'archived') <> 3 THEN
        RAISE EXCEPTION 'Owner aggregate did not cover the full catalogue';
    END IF;
END $$;
SELECT set_config('cgai.profile_user_id', '10000000-0000-4000-8000-000000000005', true);
DO $$ BEGIN
    IF (SELECT count(*) FROM public.products) <> 1 THEN RAISE EXCEPTION 'Second owner leaked rows'; END IF;
END $$;
RESET ROLE;

SET LOCAL ROLE cgai_buyer_login;
SELECT set_config('cgai.profile_user_id', '10000000-0000-4000-8000-000000000001', true);
DO $$ BEGIN
    IF NOT app_access.require_dashboard_actor('buyer', true)
       OR (SELECT count(*) FROM gallery.current_items) <> 2
       OR (SELECT name FROM gallery.current_items WHERE kind = 'product') <> 'Public cloth' THEN
        RAISE EXCEPTION 'Current approved gallery projection failed';
    END IF;
    BEGIN
        PERFORM name FROM public.products;
        RAISE EXCEPTION 'Buyer has private catalogue access';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
END $$;
INSERT INTO gallery.saved_items (buyer_id, kind, target)
SELECT '10000000-0000-4000-8000-000000000001', kind, target FROM gallery.current_items
ON CONFLICT DO NOTHING;
INSERT INTO gallery.saved_items (buyer_id, kind, target)
SELECT '10000000-0000-4000-8000-000000000001', kind, target FROM gallery.current_items
ON CONFLICT DO NOTHING;
SELECT set_config('fixture.gallery_target', (SELECT target FROM gallery.current_items WHERE kind = 'product'), true);
SELECT set_config('cgai.profile_user_id', '10000000-0000-4000-8000-000000000002', true);
DO $$ BEGIN
    IF EXISTS (SELECT FROM gallery.saved_items) THEN RAISE EXCEPTION 'Buyer saves crossed owners'; END IF;
    BEGIN
        INSERT INTO gallery.saved_items (buyer_id, kind, target)
        VALUES ('10000000-0000-4000-8000-000000000001', 'artisan', 'artisan-0000000000000001');
        RAISE EXCEPTION 'Foreign buyer write passed';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
END $$;
RESET ROLE;

UPDATE public.portfolio_publications SET discoverable = false WHERE slug = 'artisan-0000000000000001';
SET LOCAL ROLE cgai_buyer_login;
SELECT set_config('cgai.profile_user_id', '10000000-0000-4000-8000-000000000001', true);
DO $$ BEGIN
    IF EXISTS (SELECT FROM gallery.current_items) OR (SELECT count(*) FROM gallery.saved_items) <> 2 THEN
        RAISE EXCEPTION 'Opt-out did not redact saved targets';
    END IF;
END $$;
RESET ROLE;
SET LOCAL ROLE cgai_publication_login;
DO $$ BEGIN
    IF NOT EXISTS (SELECT FROM public.portfolio_publications WHERE slug = 'artisan-0000000000000001') THEN
        RAISE EXCEPTION 'Opt-out incorrectly disabled direct public access';
    END IF;
END $$;
RESET ROLE;

UPDATE public.portfolio_publications SET discoverable = true, projection = replace(
    projection::text, '60000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000002'
)::jsonb WHERE slug = 'artisan-0000000000000001';
UPDATE public.portfolio_publication_assets SET asset_id = '60000000-0000-4000-8000-000000000002'
WHERE asset_id = '60000000-0000-4000-8000-000000000001';
SET LOCAL ROLE cgai_buyer_login;
DO $$ BEGIN
    IF NOT EXISTS (SELECT FROM gallery.current_items WHERE kind = 'product'
        AND target = current_setting('fixture.gallery_target') AND image ->> 'asset_id' = '60000000-0000-4000-8000-000000000002') THEN
        RAISE EXCEPTION 'Approved asset replacement destabilized gallery handles';
    END IF;
END $$;
RESET ROLE;
DELETE FROM public.portfolio_publication_assets WHERE asset_id = '60000000-0000-4000-8000-000000000002';
UPDATE app_access.actor_accounts SET status = 'suspended'
WHERE auth_user_id = '10000000-0000-4000-8000-000000000001';
SET LOCAL ROLE cgai_buyer_login;
DO $$ BEGIN
    IF EXISTS (SELECT FROM gallery.current_items) OR EXISTS (SELECT FROM gallery.saved_items)
       OR app_access.require_dashboard_actor('buyer', true) THEN
        RAISE EXCEPTION 'Missing asset or suspended buyer state leaked';
    END IF;
END $$;
RESET ROLE;

SET LOCAL ROLE anon;
DO $$ BEGIN
    BEGIN
        PERFORM * FROM gallery.current_items;
        RAISE EXCEPTION 'Anonymous gallery grant exists';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
        PERFORM * FROM operations.sources;
        RAISE EXCEPTION 'Anonymous operations grant exists';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
END $$;
RESET ROLE;

SET LOCAL ROLE cgai_operator_login;
SELECT set_config('cgai.profile_user_id', '10000000-0000-4000-8000-000000000003', true);
DO $$ BEGIN
    IF NOT app_access.require_dashboard_actor('operator', false)
       OR app_access.require_dashboard_actor('buyer', false)
       OR (SELECT count(*) FROM operations.trade) <> 1
       OR EXISTS (SELECT FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
           WHERE (n.nspname, c.relname) IN (('evidence', 'ingestion_runs'), ('public', 'products'))
             AND has_any_column_privilege(current_user, c.oid, 'SELECT'))
       OR has_table_privilege(current_user, 'operations.sources', 'UPDATE') THEN
        RAISE EXCEPTION 'Operator projection exceeded its allowlist';
    END IF;
    PERFORM * FROM operations.knowledge;
    PERFORM * FROM operations.quality;
    PERFORM * FROM operations.market;
    PERFORM * FROM operations.ingestion;
END $$;
RESET ROLE;
ROLLBACK;
SELECT 'PASS: isolated owner catalogue, Buyer projection and RLS, opt-out, stable replacement, broken asset, suspension and Operator grants.';
