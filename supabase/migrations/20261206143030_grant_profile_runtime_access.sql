DO $migration$
DECLARE
    profile_table constant regclass := 'public.profiles'::regclass;
    capability constant oid := 'cgai_profile_runtime'::regrole;
    owner_id constant oid := 'postgres'::regrole;
    checked_role name;
    column_name name;
    table_privileges constant text :=
        'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN';
    column_privileges constant text := 'SELECT, INSERT, UPDATE, REFERENCES';
BEGIN
    PERFORM pg_catalog.set_config('lock_timeout', '5s', true);
    PERFORM pg_catalog.set_config('search_path', 'pg_catalog, pg_temp', true);
    IF CURRENT_USER <> 'postgres' THEN
        RAISE EXCEPTION 'Run as the reviewed local profile table owner';
    END IF;
    LOCK TABLE public.profiles IN ACCESS EXCLUSIVE MODE;
    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_class
        WHERE oid = profile_table AND relrowsecurity AND NOT relforcerowsecurity
          AND relkind = 'r' AND relowner = owner_id
    ) OR EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid = profile_table)
      OR EXISTS (
        SELECT 1 FROM pg_catalog.pg_attribute
        WHERE attrelid = profile_table AND attnum > 0 AND attacl IS NOT NULL
    ) THEN
        RAISE EXCEPTION 'Profile table is outside the approved closed baseline';
    END IF;
    IF NOT pg_catalog.has_schema_privilege(capability, 'public', 'USAGE')
       OR pg_catalog.has_schema_privilege(capability, 'public', 'CREATE')
       OR pg_catalog.has_schema_privilege(capability, 'auth', 'USAGE')
       OR pg_catalog.has_table_privilege(capability, profile_table, table_privileges)
    THEN
        RAISE EXCEPTION 'Profile capability privileges differ from the approved baseline';
    END IF;

    CREATE POLICY profiles_runtime_select_own ON public.profiles
        AS PERMISSIVE FOR SELECT TO cgai_profile_runtime
        USING (id = CASE
            WHEN pg_catalog.current_setting('cgai.profile_user_id', true)
                     COLLATE pg_catalog."C"
                     ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
             AND pg_catalog.current_setting('cgai.profile_user_id', true)
                     COLLATE pg_catalog."C" <> '00000000-0000-0000-0000-000000000000'
            THEN pg_catalog.current_setting('cgai.profile_user_id', true)::pg_catalog.uuid
            ELSE NULL::pg_catalog.uuid
        END);

    CREATE POLICY profiles_runtime_insert_own ON public.profiles
        AS PERMISSIVE FOR INSERT TO cgai_profile_runtime
        WITH CHECK (id = CASE
            WHEN pg_catalog.current_setting('cgai.profile_user_id', true)
                     COLLATE pg_catalog."C"
                     ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
             AND pg_catalog.current_setting('cgai.profile_user_id', true)
                     COLLATE pg_catalog."C" <> '00000000-0000-0000-0000-000000000000'
            THEN pg_catalog.current_setting('cgai.profile_user_id', true)::pg_catalog.uuid
            ELSE NULL::pg_catalog.uuid
        END);

    GRANT SELECT (id, full_name, created_at, updated_at) ON public.profiles
        TO cgai_profile_runtime;
    GRANT INSERT (id, full_name) ON public.profiles TO cgai_profile_runtime;

    IF EXISTS (
        SELECT 1 FROM pg_catalog.pg_class c
        CROSS JOIN LATERAL pg_catalog.aclexplode(c.relacl) acl
        WHERE c.oid = profile_table AND acl.grantee <> owner_id
    ) OR (
        SELECT count(*) FROM pg_catalog.pg_policy
        WHERE polrelid = profile_table AND polpermissive AND polroles = ARRAY[capability]
          AND (
            (polname = 'profiles_runtime_select_own' AND polcmd = 'r'
             AND polqual IS NOT NULL AND polwithcheck IS NULL)
            OR (polname = 'profiles_runtime_insert_own' AND polcmd = 'a'
                AND polqual IS NULL AND polwithcheck IS NOT NULL)
          )
    ) <> 2 OR (
        SELECT count(*) FROM pg_catalog.pg_policy WHERE polrelid = profile_table
    ) <> 2 THEN
        RAISE EXCEPTION 'Unexpected profile table ACL or policy shape';
    END IF;

    IF EXISTS (
        WITH actual AS (
            SELECT a.attname::text AS column_name, acl.privilege_type, acl.grantee,
                   acl.grantor, acl.is_grantable
            FROM pg_catalog.pg_attribute a
            CROSS JOIN LATERAL pg_catalog.aclexplode(a.attacl) acl
            WHERE a.attrelid = profile_table AND a.attnum > 0 AND NOT a.attisdropped
        ), expected AS (
            SELECT v.acl_column, v.privilege_type, capability AS grantee,
                   owner_id AS grantor, false AS is_grantable
            FROM (VALUES ('id', 'SELECT'), ('full_name', 'SELECT'),
                         ('created_at', 'SELECT'), ('updated_at', 'SELECT'),
                         ('id', 'INSERT'), ('full_name', 'INSERT'))
                 AS v(acl_column, privilege_type)
        )
        (SELECT * FROM actual EXCEPT SELECT * FROM expected)
        UNION ALL
        (SELECT * FROM expected EXCEPT SELECT * FROM actual)
    ) THEN
        RAISE EXCEPTION 'Profile column ACL differs from the six approved grants';
    END IF;

    FOREACH checked_role IN ARRAY ARRAY['cgai_profile_runtime', 'cgai_profile_login']::name[] LOOP
        IF pg_catalog.has_table_privilege(checked_role, profile_table, table_privileges)
           OR pg_catalog.has_schema_privilege(checked_role, 'public', 'CREATE')
           OR pg_catalog.has_schema_privilege(checked_role, 'auth', 'USAGE')
        THEN
            RAISE EXCEPTION 'Unexpected table or schema privilege for %', checked_role;
        END IF;
        FOREACH column_name IN ARRAY ARRAY['id', 'full_name', 'created_at', 'updated_at']::name[] LOOP
            IF NOT pg_catalog.has_column_privilege(checked_role, profile_table, column_name, 'SELECT')
               OR pg_catalog.has_column_privilege(checked_role, profile_table, column_name, 'INSERT')
                   IS DISTINCT FROM (column_name IN ('id', 'full_name'))
               OR pg_catalog.has_column_privilege(
                   checked_role, profile_table, column_name,
                   'SELECT WITH GRANT OPTION, INSERT WITH GRANT OPTION, UPDATE, REFERENCES')
            THEN
                RAISE EXCEPTION 'Unexpected effective column privilege for %', checked_role;
            END IF;
        END LOOP;
    END LOOP;

    FOREACH checked_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'authenticator']::name[] LOOP
        IF pg_catalog.has_table_privilege(checked_role, profile_table, table_privileges)
           OR pg_catalog.has_any_column_privilege(checked_role, profile_table, column_privileges)
           OR pg_catalog.pg_has_role(checked_role, capability, 'USAGE')
           OR pg_catalog.pg_has_role(checked_role, capability, 'SET')
        THEN
            RAISE EXCEPTION 'Unexpected effective profile access for %', checked_role;
        END IF;
    END LOOP;
END
$migration$;
