DO $verification$
DECLARE
    protected_table text;
    principal text;
BEGIN
    FOREACH protected_table IN ARRAY ARRAY['portfolio_publications', 'portfolio_publication_assets']
    LOOP
        IF NOT (SELECT relrowsecurity FROM pg_catalog.pg_class
                WHERE oid = ('public.' || protected_table)::regclass) THEN
            RAISE EXCEPTION 'Publication RLS missing';
        END IF;
        FOREACH principal IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'authenticator']
        LOOP
            IF has_any_column_privilege(principal, 'public.' || protected_table, 'SELECT,INSERT,UPDATE,REFERENCES')
                OR has_table_privilege(principal, 'public.' || protected_table, 'DELETE,TRUNCATE,TRIGGER') THEN
                RAISE EXCEPTION 'Unexpected Data API privilege for %', principal;
            END IF;
        END LOOP;
        IF NOT has_any_column_privilege('cgai_publication_login', 'public.' || protected_table, 'SELECT')
            OR has_any_column_privilege('cgai_publication_login', 'public.' || protected_table, 'INSERT,UPDATE,REFERENCES')
            OR has_table_privilege('cgai_publication_login', 'public.' || protected_table, 'DELETE,TRUNCATE,TRIGGER')
            OR has_table_privilege('cgai_profile_runtime', 'public.' || protected_table, 'UPDATE')
            OR EXISTS (
                SELECT FROM pg_attribute a
                WHERE a.attrelid = ('public.' || protected_table)::regclass
                    AND a.attnum > 0 AND NOT a.attisdropped
                    AND has_column_privilege('cgai_profile_runtime', a.attrelid, a.attnum, 'UPDATE')
                    AND NOT (protected_table = 'portfolio_publications' AND a.attname = 'discoverable')
            ) THEN
            RAISE EXCEPTION 'Unexpected publication read/write grants';
        END IF;
        IF (SELECT count(*) FROM pg_catalog.pg_policies
            WHERE schemaname = 'public' AND tablename = protected_table
            AND ((roles = ARRAY['cgai_profile_runtime']::name[] AND cmd = 'ALL')
                OR (roles = ARRAY['cgai_publication_reader']::name[] AND cmd = 'SELECT'))) <> 2 THEN
            RAISE EXCEPTION 'Expected separate owner and publication-reader policies';
        END IF;
    END LOOP;
    FOREACH protected_table IN ARRAY ARRAY['profiles','business_profiles','products','product_images','portfolios','portfolio_items']
    LOOP
        IF has_any_column_privilege('cgai_publication_login', 'public.' || protected_table, 'SELECT,INSERT,UPDATE,REFERENCES')
            OR has_table_privilege('cgai_publication_login', 'public.' || protected_table, 'DELETE,TRUNCATE,TRIGGER') THEN
            RAISE EXCEPTION 'Public reader can access private table %', protected_table;
        END IF;
    END LOOP;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'cgai_publication_login' AND rolcanlogin AND rolinherit)
        OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'cgai_publication_reader' AND NOT rolcanlogin)
        OR EXISTS (SELECT FROM pg_roles WHERE rolname IN ('cgai_publication_login', 'cgai_publication_reader')
            AND (rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolreplication))
        OR NOT pg_has_role('cgai_publication_login', 'cgai_publication_reader', 'member')
        OR pg_has_role('cgai_publication_login', 'cgai_profile_runtime', 'member')
        OR has_column_privilege('cgai_publication_login', 'public.portfolio_publications', 'business_id', 'SELECT')
        OR has_column_privilege('cgai_publication_login', 'public.portfolio_publication_assets', 'image_id', 'SELECT') THEN
        RAISE EXCEPTION 'Publication reader is insufficiently restricted';
    END IF;
    IF NOT EXISTS (SELECT FROM storage.buckets WHERE id = 'product-images' AND NOT public) THEN
        RAISE EXCEPTION 'Private product images bucket is missing';
    END IF;
END
$verification$;
