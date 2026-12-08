\set ON_ERROR_STOP on
BEGIN READ ONLY;
SET LOCAL search_path = pg_catalog, pg_temp;

DO $verify$
DECLARE
    target regclass;
    principal name;
    column_name name;
BEGIN
    IF EXISTS (
        SELECT FROM pg_roles WHERE rolname IN ('cgai_profile_runtime','cgai_profile_login')
        AND (rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolreplication OR rolinherit
             OR rolcanlogin <> (rolname = 'cgai_profile_login'))
    ) OR NOT EXISTS (
        SELECT FROM pg_auth_members WHERE roleid = 'cgai_profile_runtime'::regrole
          AND member = 'cgai_profile_login'::regrole AND inherit_option AND NOT set_option AND NOT admin_option
    ) THEN
        RAISE EXCEPTION 'Unexpected effective login or capability attributes';
    END IF;

    FOREACH target IN ARRAY ARRAY['public.products'::regclass, 'public.product_images'::regclass] LOOP
        IF NOT EXISTS (SELECT FROM pg_class WHERE oid = target AND relrowsecurity AND relowner = 'postgres'::regrole)
           OR NOT EXISTS (
               SELECT FROM pg_policy WHERE polrelid = target AND polcmd = '*' AND polqual IS NOT NULL
                 AND polwithcheck IS NOT NULL AND polroles = ARRAY['cgai_profile_runtime'::regrole::oid]
           ) OR (SELECT count(*) FROM pg_policy WHERE polrelid = target) <> 1 THEN
            RAISE EXCEPTION 'Unexpected catalogue ownership or policies for %', target;
        END IF;
        FOREACH principal IN ARRAY ARRAY['anon','authenticated','authenticator','service_role']::name[] LOOP
            IF has_table_privilege(principal, target, 'DELETE, TRUNCATE, TRIGGER, MAINTAIN')
               OR has_any_column_privilege(principal, target, 'SELECT, INSERT, UPDATE, REFERENCES') THEN
                RAISE EXCEPTION 'Unexpected direct product privileges for % on %', principal, target;
            END IF;
        END LOOP;
        FOREACH principal IN ARRAY ARRAY['cgai_profile_runtime','cgai_profile_login']::name[] LOOP
            IF has_table_privilege(principal, target, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, TRIGGER, MAINTAIN')
               OR has_any_column_privilege(principal, target, 'REFERENCES, UPDATE WITH GRANT OPTION, SELECT WITH GRANT OPTION, INSERT WITH GRANT OPTION')
               OR has_schema_privilege(principal, 'auth', 'USAGE') THEN
                RAISE EXCEPTION 'Unexpected runtime access on %', target;
            END IF;
            FOREACH column_name IN ARRAY ARRAY['id','business_id','created_at']::name[] LOOP
                IF has_column_privilege(principal, target, column_name, 'UPDATE')
                   OR NOT has_column_privilege(principal, target, column_name, 'SELECT') THEN
                    RAISE EXCEPTION 'Unexpected immutable column access on %', target;
                END IF;
            END LOOP;
        END LOOP;
    END LOOP;
    IF NOT EXISTS (
        SELECT FROM pg_constraint
        WHERE conrelid = 'public.product_images'::regclass AND confrelid = 'public.products'::regclass
          AND contype = 'f' AND convalidated
          AND pg_get_constraintdef(oid) = 'FOREIGN KEY (business_id, product_id) REFERENCES public.products(business_id, id) ON DELETE CASCADE'
    ) OR NOT EXISTS (
        SELECT FROM pg_constraint
        WHERE conrelid = 'public.product_images'::regclass AND conname = 'product_images_rank' AND condeferrable
    ) OR NOT EXISTS (
        SELECT FROM pg_index WHERE indexrelid = 'public.product_images_single_pending_idx'::regclass AND indisunique AND indisvalid
    ) THEN
        RAISE EXCEPTION 'Missing tenant FK, deferred rank or single reservation constraint';
    END IF;
    IF NOT EXISTS (SELECT FROM pg_trigger WHERE tgrelid = 'public.products'::regclass AND tgname = 'products_update_guard')
       OR NOT EXISTS (SELECT FROM pg_trigger WHERE tgrelid = 'public.product_images'::regclass AND tgname = 'product_images_update_guard') THEN
        RAISE EXCEPTION 'Missing product or image update guards';
    END IF;
    IF NOT EXISTS (
        SELECT FROM storage.buckets WHERE id = 'product-images' AND NOT public
          AND file_size_limit = 2097152 AND allowed_mime_types = ARRAY['image/webp']
    ) OR (SELECT count(*) FROM pg_class WHERE oid IN ('storage.buckets'::regclass, 'storage.objects'::regclass)
          AND relrowsecurity) <> 2
      OR EXISTS (
        SELECT FROM pg_policies WHERE schemaname = 'storage' AND tablename IN ('buckets','objects')
          AND permissive = 'PERMISSIVE' AND roles && ARRAY['public', 'anon', 'authenticated']::name[]
    ) THEN
        RAISE EXCEPTION 'Unexpected local product bucket configuration or direct Storage policy';
    END IF;
END
$verify$;

SELECT 'product runtime catalog verified' AS result;
ROLLBACK;
