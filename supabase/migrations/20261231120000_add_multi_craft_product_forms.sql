-- Additive multi-craft onboarding and category-specific manual product data.
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, pg_temp;

ALTER TABLE public.business_profiles
  ADD COLUMN primary_crafts text[],
  ADD COLUMN other_craft_detail text;
ALTER TABLE public.business_profiles DROP CONSTRAINT business_craft_valid,
  ADD CONSTRAINT business_craft_valid CHECK (primary_craft = ANY(ARRAY['batik', 'handmade_textiles', 'wood_carving', 'pottery_clay', 'brass_metalwork', 'lacework', 'mask_making', 'basketry_weaving', 'gem_jewellery', 'spices', 'tea', 'herbal_ayurvedic', 'reed_rattan_bamboo', 'other_craft']));
-- Preserve each existing single choice; do not change business revisions or identities.
UPDATE public.business_profiles SET primary_crafts = ARRAY[primary_craft];
ALTER TABLE public.business_profiles
  ADD CONSTRAINT business_primary_crafts_valid CHECK (primary_crafts IS NULL OR (
    cardinality(primary_crafts) BETWEEN 1 AND 14
    AND public.valid_product_codes(primary_crafts, ARRAY['batik', 'handmade_textiles', 'wood_carving', 'pottery_clay', 'brass_metalwork', 'lacework', 'mask_making', 'basketry_weaving', 'gem_jewellery', 'spices', 'tea', 'herbal_ayurvedic', 'reed_rattan_bamboo', 'other_craft'], 14)
    AND primary_craft = primary_crafts[1])),
  ADD CONSTRAINT business_other_craft_valid CHECK (other_craft_detail IS NULL OR (
    char_length(other_craft_detail) BETWEEN 1 AND 100 AND
    'other_craft' = ANY(coalesce(primary_crafts, ARRAY[primary_craft]))));
GRANT SELECT (primary_crafts, other_craft_detail), INSERT (primary_crafts, other_craft_detail),
  UPDATE (primary_crafts, other_craft_detail) ON public.business_profiles TO cgai_profile_runtime;
DROP TRIGGER business_profiles_revision ON public.business_profiles;
CREATE TRIGGER business_profiles_revision
    BEFORE UPDATE ON public.business_profiles
    FOR EACH ROW
    WHEN (
        ROW(OLD.name, OLD.business_type, OLD.district_code, OLD.business_stage,
            OLD.primary_craft, OLD.sales_channels, OLD.market_experience, OLD.objectives, OLD.primary_crafts, OLD.other_craft_detail)
        IS DISTINCT FROM
        ROW(NEW.name, NEW.business_type, NEW.district_code, NEW.business_stage,
            NEW.primary_craft, NEW.sales_channels, NEW.market_experience, NEW.objectives, NEW.primary_crafts, NEW.other_craft_detail)
    )
    EXECUTE FUNCTION public.advance_business_profile_revision();

ALTER TABLE public.products
  DROP CONSTRAINT products_category_check,
  ADD CONSTRAINT products_category_check CHECK (category = ANY(ARRAY['textile_fabric', 'apparel', 'accessory', 'home_textile', 'other_textile', 'woodcraft', 'ceramics_pottery', 'jewellery', 'basketry', 'coconut_shell_craft', 'traditional_handicraft', 'other_handmade', 'brass_metalwork', 'lacework', 'mask_making', 'spices', 'tea', 'herbal_ayurvedic', 'reed_rattan_bamboo'])),
  DROP CONSTRAINT products_craft_type_check,
  ADD CONSTRAINT products_craft_type_check CHECK (craft_type = ANY(ARRAY['batik', 'handloom', 'other_handmade_textile', 'wood_carving', 'pottery', 'ceramics', 'jewellery_making', 'basket_weaving', 'coconut_shell_crafting', 'traditional_handicraft', 'other_handmade', 'metalworking', 'lace_making', 'mask_making', 'spice_processing', 'tea_processing', 'herbal_preparation', 'reed_weaving'])),
  DROP CONSTRAINT products_materials_check,
  ADD CONSTRAINT products_materials_check CHECK (public.valid_product_codes(materials, ARRAY['cotton', 'silk', 'linen', 'rayon', 'wool', 'synthetic_fibre', 'other', 'wood', 'clay', 'brass', 'copper', 'steel', 'silver', 'gold', 'gemstone', 'beads', 'reed', 'rattan', 'bamboo', 'cane', 'palm_leaf', 'spice', 'tea_leaf', 'herb', 'oil'], 5)),
  DROP CONSTRAINT products_production_technique_check,
  ADD CONSTRAINT products_production_technique_check CHECK (production_technique = ANY(ARRAY['wax_resist', 'hand_weaving', 'hand_dyeing', 'block_printing', 'embroidery', 'other', 'wood_carving', 'hand_building', 'kiln_firing', 'metal_casting', 'metal_forming', 'lace_making', 'mask_carving', 'basket_weaving', 'jewellery_setting', 'spice_drying', 'spice_grinding', 'tea_processing', 'herbal_preparation', 'reed_weaving'])),
  ADD COLUMN volume numeric CHECK (volume BETWEEN 0.01 AND 100000 AND scale(volume) <= 2),
  ADD COLUMN volume_unit text CHECK (volume_unit IN ('ml','l')),
  ADD COLUMN selling_unit text CHECK (selling_unit = ANY(ARRAY['piece', 'pair', 'set', 'metre', 'pack', 'bottle', 'gram', 'kilogram'])),
  ADD CONSTRAINT products_volume_unit_pair CHECK ((volume IS NOT NULL) = (volume_unit IS NOT NULL));
GRANT SELECT (volume, volume_unit, selling_unit), INSERT (volume, volume_unit, selling_unit),
  UPDATE (volume, volume_unit, selling_unit) ON public.products TO cgai_profile_runtime;
-- Existing product update guards still require exactly one revision increment.
-- Auth, owner policies, cloud configuration and image/storage policies are unchanged.

-- Append optional unit metadata without changing existing view columns or saved orders.
CREATE OR REPLACE VIEW marketplace.current_offers WITH (security_barrier = true) AS
SELECT p.id AS product_id, p.business_id, p.gallery_id, a.asset_id, e.slug, p.revision,
       p.selling_price AS price, p.currency, p.availability,
       coalesce(p.minimum_order_quantity, 1) AS minimum_quantity, p.lead_time_days,
       o.remaining, p.materials, p.length, p.width, p.height, p.dimension_unit,
       p.weight, p.weight_unit, (i || jsonb_build_object('selling_unit', p.selling_unit, 'volume', p.volume::text, 'volume_unit', p.volume_unit)) AS item, e.projection ->> 'business_name' AS business_name, p.selling_unit, p.volume, p.volume_unit
FROM marketplace.offers o
JOIN public.products p ON p.id = o.product_id AND p.revision = o.revision
JOIN public.portfolio_publication_assets a ON a.product_id = p.id AND a.asset_id = o.asset_id
JOIN gallery.current_editions e ON e.portfolio_id = a.portfolio_id
CROSS JOIN LATERAL jsonb_array_elements(e.projection -> 'items') i
WHERE i #>> '{image,asset_id}' = a.asset_id::text AND p.status = 'active'
  AND p.selling_price > 0 AND p.currency IN ('LKR','USD')
  AND p.availability IN ('in_stock','made_to_order')
  AND (p.availability = 'made_to_order' OR o.remaining >= coalesce(p.minimum_order_quantity, 1));

CREATE OR REPLACE VIEW marketplace.public_offers WITH (security_barrier = true) AS
SELECT gallery_id, asset_id, slug, revision, price::text AS price, currency,
       availability, minimum_quantity, lead_time_days, materials,
       length::text, width::text, height::text, dimension_unit, weight::text, weight_unit,
       item ->> 'craft_type' AS craft_type, selling_unit, volume::text AS volume, volume_unit
FROM marketplace.current_offers;
