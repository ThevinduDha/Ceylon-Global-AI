-- Substitute the two disposable Auth UUIDs and the WebP size before loading this fixture.
BEGIN;
INSERT INTO public.profiles (id, full_name)
VALUES ('{artisan}', 'Fictional Artisan One'), ('{other_artisan}', 'Fictional Artisan Two');
INSERT INTO public.business_profiles (id, owner_profile_id, name, business_type, district_code, business_stage, primary_craft)
VALUES ('00000000-0000-4000-8000-000000000010', '{artisan}', 'Fictional Workshop', 'individual_maker', 'colombo', 'selling', 'batik');
INSERT INTO public.products (
    id, business_id, create_key, create_fingerprint, name, category, craft_type,
    materials, colours, selling_price, currency, availability, minimum_order_quantity, status
) VALUES (
    '00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000010',
    gen_random_uuid(), sha256('product'::bytea), 'Fictional Batik', 'accessory', 'batik',
    ARRAY['cotton'], ARRAY['black'], 1200.00, 'LKR', 'in_stock', 2, 'active'
);
INSERT INTO public.product_images (
    id, business_id, product_id, upload_key, request_fingerprint, reservation_revision,
    width, height, byte_size, state, position
) VALUES (
    '00000000-0000-4000-8000-000000000015', '00000000-0000-4000-8000-000000000010',
    '00000000-0000-4000-8000-000000000011', gen_random_uuid(), sha256('image'::bytea), 1,
    480, 320, {byte_size}, 'ready', 0
);
INSERT INTO public.portfolios (id, business_id, slug, title)
VALUES ('00000000-0000-4000-8000-000000000013', '00000000-0000-4000-8000-000000000010',
        'artisan-0000000000000001', 'Fictional Portfolio');
INSERT INTO public.portfolio_publications (
    portfolio_id, business_id, slug, projection_version, projection, candidate_fingerprint,
    approved_revision, approval_digest, asset_count, discoverable
) VALUES (
    '00000000-0000-4000-8000-000000000013', '00000000-0000-4000-8000-000000000010',
    'artisan-0000000000000001', 1,
    '{"slug":"artisan-0000000000000001","business_name":"Fictional Workshop","items":[{"name":"Fictional Batik","category":"accessory","craft_type":"batik","image":{"asset_id":"00000000-0000-4000-8000-000000000014","width":480,"height":320,"alt_text":null}}]}',
    sha256('edition'::bytea), 1, sha256('approval'::bytea), 1, true
);
INSERT INTO public.portfolio_publication_assets (
    portfolio_id, asset_id, business_id, product_id, image_id, object_key, byte_size
) VALUES (
    '00000000-0000-4000-8000-000000000013', '00000000-0000-4000-8000-000000000014',
    '00000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000011',
    '00000000-0000-4000-8000-000000000015',
    '00000000-0000-4000-8000-000000000010/00000000-0000-4000-8000-000000000011/00000000-0000-4000-8000-000000000015.webp',
    {byte_size}
);
INSERT INTO product_ai.analyses (
    business_id, product_id, image_id, base_revision, image_sha256, request_key,
    request_fingerprint, locale, processing_notice_version, external_processing_accepted, model
) VALUES (
    '00000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000011',
    '00000000-0000-4000-8000-000000000015', 1, sha256('image'::bytea), gen_random_uuid(),
    sha256('request'::bytea), 'si', 'fixture-v1', true,
    '{"provider":"fixture","model_id":"fixture","model_revision":"fixture","prompt_version":"fixture","schema_version":"fixture","preprocessing_version":"fixture"}'
);
COMMIT;
