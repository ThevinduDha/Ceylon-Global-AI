DO $verify$
DECLARE
    relation text;
    role_name text;
BEGIN
    FOREACH relation IN ARRAY ARRAY['public.portfolios', 'public.portfolio_items'] LOOP
        IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = relation::regclass) THEN
            RAISE EXCEPTION 'Missing portfolio RLS';
        END IF;
        FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role','authenticator'] LOOP
            IF has_any_column_privilege(role_name, relation, 'SELECT,INSERT,UPDATE,REFERENCES')
                OR has_table_privilege(role_name, relation, 'DELETE,TRUNCATE,TRIGGER') THEN
                RAISE EXCEPTION 'Unexpected Data API access';
            END IF;
        END LOOP;
    END LOOP;
    IF has_table_privilege('cgai_profile_runtime', 'public.portfolios', 'DELETE')
        OR has_column_privilege('cgai_profile_runtime', 'public.portfolios', 'slug', 'SELECT,INSERT,UPDATE')
        OR has_column_privilege('cgai_profile_runtime', 'public.portfolios', 'business_id', 'UPDATE')
        OR has_column_privilege('cgai_profile_runtime', 'public.portfolios', 'updated_at', 'UPDATE')
        OR has_column_privilege('cgai_profile_runtime', 'public.portfolio_items', 'product_id', 'UPDATE')
        OR NOT has_column_privilege('cgai_profile_runtime', 'public.portfolio_items', 'position', 'UPDATE')
        OR NOT has_table_privilege('cgai_profile_runtime', 'public.portfolio_items', 'DELETE') THEN
        RAISE EXCEPTION 'Unexpected portfolio runtime grants';
    END IF;
    IF EXISTS (SELECT FROM pg_class WHERE oid = ANY (ARRAY[
        to_regclass('public.portfolio_publications'), to_regclass('public.portfolio_publication_assets')
    ])) THEN
        RAISE EXCEPTION 'Publication is outside the private draft migration';
    END IF;
END
$verify$;
