-- Run only against an empty disposable PostgreSQL database.
CREATE ROLE cgai_buyer_login LOGIN;
CREATE ROLE cgai_profile_login LOGIN;
CREATE ROLE cgai_operator_login LOGIN;
CREATE ROLE cgai_publication_login LOGIN;
CREATE SCHEMA app_access;
CREATE TABLE app_access.actor_accounts (auth_user_id uuid PRIMARY KEY, role text, status text);
CREATE TABLE public.business_profiles (id uuid PRIMARY KEY, owner_profile_id uuid);
CREATE TABLE public.products (
    id uuid PRIMARY KEY, business_id uuid, gallery_id uuid, revision integer, selling_price numeric,
    currency text, availability text, minimum_order_quantity integer, lead_time_days integer,
    materials text[], length numeric, width numeric, height numeric, dimension_unit text,
    weight numeric, weight_unit text, status text
);
CREATE TABLE public.portfolio_publication_assets (portfolio_id uuid, product_id uuid, asset_id uuid);
CREATE SCHEMA gallery;
CREATE TABLE gallery.current_editions (portfolio_id uuid, slug text, projection jsonb);
INSERT INTO app_access.actor_accounts VALUES
('00000000-0000-4000-8000-000000000001','artisan','active'),
('00000000-0000-4000-8000-000000000002','buyer','active'),
('00000000-0000-4000-8000-000000000003','buyer','active'),
('00000000-0000-4000-8000-000000000004','artisan','active'),
('00000000-0000-4000-8000-000000000005','operator','active');
INSERT INTO public.business_profiles VALUES ('00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000001');
INSERT INTO public.products VALUES
('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000012',1,
  1200.00,'LKR','in_stock',2,3,ARRAY['cotton'],20,30,NULL,'cm',100,'g','active');
INSERT INTO public.portfolio_publication_assets VALUES
('00000000-0000-4000-8000-000000000013','00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000014');
INSERT INTO gallery.current_editions VALUES
('00000000-0000-4000-8000-000000000013','artisan-0000000000000001',
'{"business_name":"Fictional Workshop","items":[{"name":"Fictional Batik","description":"Synthetic demonstration product","category":"accessory","craft_type":"batik","image":{"asset_id":"00000000-0000-4000-8000-000000000014","width":480,"height":320,"alt_text":null}}]}');
