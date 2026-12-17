\set ON_ERROR_STOP on
BEGIN READ ONLY;
SET LOCAL search_path = pg_catalog, pg_temp;

DO $verify$
DECLARE
    business constant regclass := 'public.business_profiles'::regclass;
    profile constant regclass := 'public.profiles'::regclass;
    runtime constant regrole := 'cgai_profile_runtime'::regrole;
    owner_predicate text;
    principal name;
    editable constant name[] := ARRAY[
        'name', 'business_type', 'district_code', 'business_stage', 'primary_craft',
        'sales_channels', 'market_experience', 'objectives'
    ];
    unrestricted constant text := 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN';
    metadata_function constant regprocedure := 'public.advance_business_profile_revision()'::regprocedure;
BEGIN
    IF NOT EXISTS (
        SELECT FROM pg_class WHERE oid = business AND relowner = 'postgres'::regrole
          AND relkind = 'r' AND relrowsecurity
    ) OR NOT EXISTS (
        SELECT FROM pg_constraint WHERE conrelid = business AND contype = 'f'
          AND confrelid = profile AND confdeltype = 'c' AND convalidated
          AND pg_get_constraintdef(oid) = 'FOREIGN KEY (owner_profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE'
    ) OR (SELECT count(*) FROM pg_constraint WHERE conrelid = business
          AND contype IN ('p', 'u', 'c') AND convalidated) <> 12
      OR (SELECT count(*) FROM pg_attribute WHERE attrelid = business AND attnum > 0
          AND NOT attisdropped) <> 14 THEN
        RAISE EXCEPTION 'Unexpected business schema or ownership constraints';
    END IF;

    SELECT replace(pg_get_expr(polqual, profile), '(id =', '(owner_profile_id =')
    INTO STRICT owner_predicate
    FROM pg_policy WHERE polrelid = profile AND polname = 'profiles_runtime_select_own';
    IF (SELECT count(*) FROM pg_policy WHERE polrelid = business) <> 3 OR (
        SELECT count(*) FROM pg_policy
        WHERE polrelid = business AND polpermissive AND polroles = ARRAY[runtime::oid]
        AND (CASE polcmd
            WHEN 'r' THEN pg_get_expr(polqual, business) = owner_predicate AND polwithcheck IS NULL
            WHEN 'a' THEN polqual IS NULL AND pg_get_expr(polwithcheck, business) = owner_predicate
            WHEN 'w' THEN pg_get_expr(polqual, business) = owner_predicate
                         AND pg_get_expr(polwithcheck, business) = owner_predicate
            ELSE false END)
    ) <> 3 THEN
        RAISE EXCEPTION 'Unexpected business RLS policy inventory or predicate';
    END IF;

    FOREACH principal IN ARRAY ARRAY['cgai_profile_runtime', 'cgai_profile_login']::name[] LOOP
        IF has_table_privilege(principal, business, unrestricted)
           OR has_schema_privilege(principal, 'auth', 'USAGE')
           OR has_function_privilege(principal, metadata_function, 'EXECUTE')
           OR EXISTS (
               SELECT FROM pg_attribute a
               WHERE a.attrelid = business AND a.attnum > 0 AND NOT a.attisdropped AND (
                   NOT has_column_privilege(principal, business, a.attnum, 'SELECT')
                   OR has_column_privilege(principal, business, a.attnum, 'INSERT')
                       IS DISTINCT FROM (a.attname = ANY(editable) OR a.attname = 'owner_profile_id')
                   OR has_column_privilege(principal, business, a.attnum, 'UPDATE')
                       IS DISTINCT FROM (a.attname = ANY(editable))
                   OR has_column_privilege(principal, business, a.attnum,
                       'REFERENCES, SELECT WITH GRANT OPTION, INSERT WITH GRANT OPTION, UPDATE WITH GRANT OPTION')
               )
           ) OR EXISTS (
               SELECT FROM pg_attribute a
               WHERE a.attrelid = profile AND a.attnum > 0 AND NOT a.attisdropped AND (
                   NOT has_column_privilege(principal, profile, a.attnum, 'SELECT')
                   OR has_column_privilege(principal, profile, a.attnum, 'INSERT')
                       IS DISTINCT FROM (a.attname IN ('id', 'full_name'))
                   OR has_column_privilege(principal, profile, a.attnum, 'UPDATE, REFERENCES')
               )
           ) THEN
            RAISE EXCEPTION 'Unexpected effective runtime permissions';
        END IF;
    END LOOP;

    FOREACH principal IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'authenticator']::name[] LOOP
        IF has_table_privilege(principal, business, unrestricted)
           OR has_any_column_privilege(principal, business, 'SELECT, INSERT, UPDATE, REFERENCES')
           OR has_function_privilege(principal, metadata_function, 'EXECUTE')
           OR pg_has_role(principal, runtime, 'USAGE') OR pg_has_role(principal, runtime, 'SET') THEN
            RAISE EXCEPTION 'Unexpected Data API permissions';
        END IF;
    END LOOP;

    IF NOT EXISTS (
        SELECT FROM pg_trigger WHERE tgrelid = business AND tgfoid = metadata_function
          AND tgname = 'business_profiles_revision' AND NOT tgisinternal AND tgenabled = 'O'
    ) OR EXISTS (
        SELECT FROM pg_proc WHERE oid = metadata_function AND prosecdef
    ) THEN
        RAISE EXCEPTION 'Business edit metadata must be controlled by the invoker trigger';
    END IF;
END
$verify$;

\echo Verified business catalog, owner policies and runtime column grants.
ROLLBACK;
