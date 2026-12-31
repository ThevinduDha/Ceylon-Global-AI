SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, pg_temp;

-- Expand the existing checks without rewriting products or approved editions.
-- Existing codes remain valid. Grants, policies, triggers and evidence vocabularies
-- are deliberately unchanged; broader model/evidence qualification is separate.
ALTER TABLE public.products
    DROP CONSTRAINT products_category_check,
    ADD CONSTRAINT products_category_check CHECK (category IN (
        'textile_fabric', 'apparel', 'accessory', 'home_textile', 'other_textile',
        'woodcraft', 'ceramics_pottery', 'jewellery', 'basketry',
        'coconut_shell_craft', 'traditional_handicraft', 'other_handmade'
    )) NOT VALID,
    DROP CONSTRAINT products_craft_type_check,
    ADD CONSTRAINT products_craft_type_check CHECK (craft_type IN (
        'batik', 'handloom', 'other_handmade_textile', 'wood_carving',
        'pottery', 'ceramics', 'jewellery_making', 'basket_weaving',
        'coconut_shell_crafting', 'traditional_handicraft', 'other_handmade'
    )) NOT VALID;

ALTER TABLE public.products VALIDATE CONSTRAINT products_category_check;
ALTER TABLE public.products VALIDATE CONSTRAINT products_craft_type_check;
