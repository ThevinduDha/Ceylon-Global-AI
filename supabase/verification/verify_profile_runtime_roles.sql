\set ON_ERROR_STOP on
\if :{?allow_login}
\else
\set allow_login false
\endif
BEGIN READ ONLY;
SET LOCAL search_path = pg_catalog;
SELECT pg_catalog.set_config('cgai.verify_allow_login', :'allow_login', true) AS login_mode \gset

DO $verify$
DECLARE
    login_name constant name := 'cgai_profile_login';
    runtime_name constant name := 'cgai_profile_runtime';
    login_oid oid := login_name::regrole;
    runtime_oid oid := runtime_name::regrole;
    app_oids oid[] := ARRAY[login_oid, runtime_oid];
    principal oid;
    outside_role record;
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_authid WHERE oid = ANY(app_oids)
          AND (rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolreplication
               OR rolinherit
               OR rolconnlimit <> CASE WHEN oid = login_oid THEN 4 ELSE -1 END
               OR rolcanlogin IS DISTINCT FROM
                   (oid = login_oid AND current_setting('cgai.verify_allow_login')::boolean)
               OR CASE WHEN rolcanlogin THEN
                      rolpassword IS NULL OR rolpassword NOT LIKE 'SCRAM-SHA-256$%'
                  ELSE rolpassword IS NOT NULL END)
    ) OR EXISTS (SELECT 1 FROM pg_db_role_setting WHERE setrole = ANY(app_oids)) THEN
        RAISE EXCEPTION 'Unexpected restricted role attributes or settings';
    END IF;

    -- postgres received two admin-only edges as the non-superuser creator.
    IF (SELECT count(*) FROM pg_auth_members
        WHERE member = ANY(app_oids) OR roleid = ANY(app_oids) OR grantor = ANY(app_oids)) <> 3
        OR NOT EXISTS (
            SELECT 1 FROM pg_auth_members
            WHERE roleid = runtime_oid AND member = login_oid AND grantor = 'postgres'::regrole
              AND inherit_option AND NOT set_option AND NOT admin_option
        ) OR (SELECT count(*) FROM pg_auth_members
              WHERE roleid = ANY(app_oids) AND member = 'postgres'::regrole
                AND grantor = 'supabase_admin'::regrole
                AND admin_option AND NOT set_option AND NOT inherit_option) <> 2
    THEN
        RAISE EXCEPTION 'Unexpected restricted role membership, grantor or options';
    END IF;

    IF EXISTS (SELECT 1 FROM pg_shdepend WHERE refclassid = 'pg_authid'::regclass
               AND refobjid = ANY(app_oids) AND deptype IN ('o', 'a', 'i', 'r')) THEN
        RAISE EXCEPTION 'Unexpected ownership, direct ACL, initial ACL or policy dependency';
    END IF;

    FOREACH principal IN ARRAY app_oids LOOP
        FOR outside_role IN SELECT oid, rolname, rolsuper FROM pg_roles WHERE oid <> principal LOOP
            IF (pg_has_role(principal, outside_role.oid, 'USAGE')
                IS DISTINCT FROM (principal = login_oid AND outside_role.oid = runtime_oid))
                OR pg_has_role(principal, outside_role.oid, 'SET')
                OR ((pg_has_role(outside_role.oid, principal, 'USAGE')
                    OR pg_has_role(outside_role.oid, principal, 'SET'))
                    AND NOT (outside_role.rolname = 'supabase_admin' AND outside_role.rolsuper)
                    AND NOT (principal = runtime_oid AND outside_role.oid = login_oid))
            THEN
                RAISE EXCEPTION 'Unexpected effective role path involving % and %',
                    principal::regrole, outside_role.rolname;
            END IF;
        END LOOP;

        IF EXISTS (
            SELECT 1 FROM pg_database d
            WHERE has_database_privilege(principal, d.oid, 'CREATE')
                OR (d.datallowconn AND has_database_privilege(principal, d.oid, 'CONNECT')
                    AND d.datname NOT IN ('postgres', '_supabase', 'template1'))
                OR (has_database_privilege(principal, d.oid, 'TEMPORARY')
                    AND d.datname NOT IN ('postgres', '_supabase'))
        ) OR EXISTS (
            SELECT 1 FROM pg_namespace n
            WHERE has_schema_privilege(principal, n.oid, 'CREATE')
                OR (has_schema_privilege(principal, n.oid, 'USAGE')
                    AND n.nspname NOT IN ('pg_catalog', 'information_schema', 'public'))
        ) THEN
            RAISE EXCEPTION 'Unexpected database or schema access for %', principal::regrole;
        END IF;

        IF EXISTS (
            SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast')
            AND (c.oid = to_regclass('public.profiles')
                 OR has_schema_privilege(principal, n.oid, 'USAGE'))
            AND (
                (c.relkind IN ('r', 'p', 'v', 'm', 'f')
                 AND (has_table_privilege(principal, c.oid,
                          'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN')
                      OR has_any_column_privilege(principal, c.oid,
                          'SELECT, INSERT, UPDATE, REFERENCES')))
                OR (c.relkind = 'S'
                    AND has_sequence_privilege(principal, c.oid, 'SELECT, USAGE, UPDATE'))
            )
        ) OR EXISTS (
            SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE (p.prosecdef OR n.nspname NOT IN ('pg_catalog', 'information_schema'))
              AND has_schema_privilege(principal, n.oid, 'USAGE')
              AND has_function_privilege(principal, p.oid, 'EXECUTE')
        ) OR EXISTS (
            SELECT 1 FROM pg_default_acl d
            CROSS JOIN LATERAL aclexplode(d.defaclacl) a
            WHERE a.grantee = ANY(app_oids) OR (a.grantee = 0
              AND d.defaclobjtype IN ('r', 'S', 'n')
              AND d.defaclnamespace IN (0, COALESCE(to_regnamespace('public'), 0)))
        ) THEN
            RAISE EXCEPTION 'Unexpected relation, column, routine or default access for %',
                principal::regrole;
        END IF;
    END LOOP;

    IF current_database() = 'postgres' AND (
        NOT EXISTS (SELECT 1 FROM pg_class
                    WHERE oid = to_regclass('public.profiles') AND relrowsecurity)
        OR EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = to_regclass('public.profiles'))
    ) THEN
        RAISE EXCEPTION 'Profile RLS is missing or has runtime policies';
    END IF;
END
$verify$;

SELECT current_database(), r.rolname, r.rolcanlogin, d.datname, d.datallowconn,
       has_database_privilege(r.oid, d.oid, 'CONNECT') AS connect,
       has_database_privilege(r.oid, d.oid, 'TEMPORARY') AS temporary
FROM pg_roles r CROSS JOIN pg_database d
WHERE r.rolname IN ('cgai_profile_login', 'cgai_profile_runtime')
ORDER BY r.rolname, d.datname;

-- Raw ACLs in inaccessible schemas are still visible in the inventory.
SELECT DISTINCT n.nspname, c.relname, a.privilege_type
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
CROSS JOIN LATERAL aclexplode(c.relacl) a
WHERE a.grantee = 0 AND n.nspname NOT IN ('pg_catalog', 'information_schema')
  AND NOT has_schema_privilege('cgai_profile_login', n.oid, 'USAGE')
ORDER BY 1, 2, 3;
ROLLBACK;
