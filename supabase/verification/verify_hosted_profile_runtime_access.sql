-- Post-migration hosted assertions, after the provider role graph is separately reviewed.
-- Uses public role catalogs and never reads pg_authid password verifiers.
-- Keep the approved local verifiers as the source for the exact ACL and predicate expectations.
BEGIN READ ONLY;
SET LOCAL search_path = pg_catalog, pg_temp;
SET LOCAL statement_timeout = '15s';
-- Change off to on only when verifying the separately provisioned LOGIN phase.
SET LOCAL cgai.verify_allow_login = 'off';

DO $verify$
DECLARE
    profile_table constant regclass := 'public.profiles'::regclass;
    owner_id constant oid := 'postgres'::regrole;
    capability constant oid := 'cgai_profile_runtime'::regrole;
    login_role constant oid := 'cgai_profile_login'::regrole;
    restricted constant oid[] := ARRAY[capability, login_role];
    trusted constant name[] := ARRAY[
        'postgres', 'supabase_admin', 'supabase_etl_admin', 'supabase_read_only_user',
        'pg_read_all_data', 'pg_write_all_data', 'pg_maintain'
    ];
    api_roles constant name[] := ARRAY['anon', 'authenticated', 'service_role', 'authenticator'];
    table_privileges constant text :=
        'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN';
    column_privileges constant text := 'SELECT, INSERT, UPDATE, REFERENCES';
    principal oid;
    expected record;
BEGIN
    IF current_database() <> 'postgres' OR current_user <> 'postgres'
       OR session_user <> 'postgres' OR NOT EXISTS (
        SELECT 1 FROM pg_class WHERE oid = profile_table AND relowner = owner_id
          AND relkind = 'r' AND relrowsecurity AND NOT relforcerowsecurity
    ) OR EXISTS (
        SELECT 1 FROM pg_class c
        CROSS JOIN LATERAL aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
        WHERE c.oid = profile_table AND a.grantee <> owner_id
    ) THEN
        RAISE EXCEPTION 'Unexpected database, profile owner, RLS state, or table ACL';
    END IF;

    IF ARRAY(
        SELECT ARRAY[c.attname::text, a.privilege_type, a.grantee::regrole::text,
                     a.grantor::regrole::text, a.is_grantable::text]
        FROM pg_attribute c
        CROSS JOIN LATERAL aclexplode(c.attacl) a
        WHERE c.attrelid = profile_table AND c.attnum > 0
        ORDER BY c.attname::text COLLATE "C", a.privilege_type COLLATE "C"
    ) IS DISTINCT FROM ARRAY[
        ARRAY['created_at', 'SELECT', 'cgai_profile_runtime', 'postgres', 'false'],
        ARRAY['full_name', 'INSERT', 'cgai_profile_runtime', 'postgres', 'false'],
        ARRAY['full_name', 'SELECT', 'cgai_profile_runtime', 'postgres', 'false'],
        ARRAY['id', 'INSERT', 'cgai_profile_runtime', 'postgres', 'false'],
        ARRAY['id', 'SELECT', 'cgai_profile_runtime', 'postgres', 'false'],
        ARRAY['updated_at', 'SELECT', 'cgai_profile_runtime', 'postgres', 'false']
    ] THEN
        RAISE EXCEPTION 'Unexpected direct column ACL';
    END IF;

    IF (SELECT count(*) FROM pg_policy WHERE polrelid = profile_table) <> 2 THEN
        RAISE EXCEPTION 'Expected exactly two profile policies';
    END IF;
    FOR expected IN
        SELECT * FROM (VALUES
            ('profiles_runtime_select_own', 'r', true),
            ('profiles_runtime_insert_own', 'a', false)
        ) AS p(policy_name, command, read_policy)
    LOOP
        IF NOT EXISTS (
            SELECT 1 FROM pg_policy p
            WHERE p.polrelid = profile_table AND p.polname = expected.policy_name
              AND p.polcmd::text = expected.command AND p.polpermissive
              AND p.polroles = ARRAY[capability]
              AND (p.polqual IS NOT NULL) = expected.read_policy
              AND (p.polwithcheck IS NOT NULL) <> expected.read_policy
              -- Compare PostgreSQL 17's exact deparse, including literal contents.
              AND pg_get_expr(coalesce(p.polqual, p.polwithcheck), profile_table, false)
                  = $predicate$(id =
CASE
    WHEN (((current_setting('cgai.profile_user_id'::text, true) COLLATE "C") ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'::text) AND ((current_setting('cgai.profile_user_id'::text, true) COLLATE "C") <> '00000000-0000-0000-0000-000000000000'::text)) THEN (current_setting('cgai.profile_user_id'::text, true))::uuid
    ELSE NULL::uuid
END)$predicate$
        ) THEN
            RAISE EXCEPTION 'Unexpected definition for policy %', expected.policy_name;
        END IF;
    END LOOP;

    IF (SELECT count(*) FROM pg_roles WHERE oid = ANY(restricted)) <> 2 OR EXISTS (
        SELECT 1 FROM pg_roles WHERE oid = ANY(restricted)
            AND (rolcanlogin IS DISTINCT FROM (
                    oid = login_role AND current_setting('cgai.verify_allow_login')::boolean
                 )
                 OR rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb
                 OR rolreplication OR rolinherit OR rolconfig IS NOT NULL
                 OR rolconnlimit <> CASE WHEN oid = login_role THEN 4 ELSE -1 END)
    ) OR EXISTS (
        SELECT 1 FROM pg_db_role_setting WHERE setrole = ANY(restricted)
    ) OR EXISTS (
        SELECT 1 FROM pg_shdepend WHERE refclassid = 'pg_authid'::regclass
          AND refobjid = ANY(restricted) AND deptype IN ('o', 'a', 'i', 'r')
          AND NOT (
              refobjid = capability
              AND dbid = (SELECT oid FROM pg_database WHERE datname = current_database())
              AND ((classid = 'pg_class'::regclass AND objid = profile_table
                    AND objsubid BETWEEN 1 AND 4 AND deptype = 'a')
                   OR (classid = 'pg_policy'::regclass AND deptype = 'r'
                       AND objid IN (SELECT oid FROM pg_policy WHERE polrelid = profile_table)))
          )
    ) THEN
        RAISE EXCEPTION 'Unexpected restricted-role attributes, ownership or direct ACL dependency';
    END IF;

    IF (SELECT count(*) FROM pg_auth_members
        WHERE roleid = ANY(restricted) OR member = ANY(restricted) OR grantor = ANY(restricted)) <> 3
       OR NOT EXISTS (
           SELECT 1 FROM pg_auth_members WHERE roleid = capability AND member = login_role
             AND grantor = owner_id AND inherit_option AND NOT set_option AND NOT admin_option
       ) OR (
           SELECT count(*) FROM pg_auth_members WHERE roleid = ANY(restricted)
             AND member = owner_id
             AND grantor IN (SELECT oid FROM pg_roles WHERE rolname = 'supabase_admin' AND rolsuper)
             AND admin_option AND NOT inherit_option AND NOT set_option
       ) <> 2 THEN
        RAISE EXCEPTION 'Unexpected restricted-role membership';
    END IF;

    FOREACH principal IN ARRAY restricted LOOP
        IF NOT has_schema_privilege(principal, 'public', 'USAGE')
           OR has_schema_privilege(principal, 'public', 'CREATE')
           OR has_schema_privilege(principal, 'auth', 'USAGE')
           OR has_table_privilege(principal, profile_table, table_privileges)
           OR EXISTS (
               SELECT 1 FROM pg_attribute a
               WHERE a.attrelid = profile_table AND a.attnum > 0 AND NOT a.attisdropped
                 AND (NOT has_column_privilege(principal, profile_table, a.attnum, 'SELECT')
                      OR has_column_privilege(principal, profile_table, a.attnum, 'INSERT')
                          IS DISTINCT FROM (a.attname IN ('id', 'full_name'))
                      OR has_column_privilege(principal, profile_table, a.attnum,
                          'SELECT WITH GRANT OPTION, INSERT WITH GRANT OPTION, UPDATE, REFERENCES'))
           ) OR EXISTS (
               SELECT 1 FROM pg_roles r WHERE r.oid <> principal AND (
                   pg_has_role(principal, r.oid, 'SET')
                   OR pg_has_role(principal, r.oid, 'USAGE')
                       IS DISTINCT FROM (principal = login_role AND r.oid = capability)
                   OR ((pg_has_role(r.oid, principal, 'SET') OR pg_has_role(r.oid, principal, 'USAGE'))
                       AND NOT (r.rolname = 'supabase_admin' AND r.rolsuper)
                       AND NOT (r.oid = login_role AND principal = capability))
               )
           ) THEN
            RAISE EXCEPTION 'Unexpected effective privileges or role path for %', principal::regrole;
        END IF;
    END LOOP;

    IF (SELECT count(*) FROM pg_roles WHERE rolname = ANY(api_roles)) <> 4 OR EXISTS (
        SELECT 1 FROM pg_roles r WHERE r.rolname = ANY(api_roles)
          AND (r.rolsuper OR r.rolcreaterole OR r.rolreplication)
    ) OR EXISTS (
        SELECT 1 FROM pg_roles actor CROSS JOIN pg_roles target
        WHERE actor.rolname <> ALL(trusted) AND actor.oid <> ALL(restricted)
          AND (actor.oid = target.oid OR pg_has_role(actor.oid, target.oid, 'SET')
               OR pg_has_role(actor.oid, target.oid, 'USAGE'))
          AND (target.rolname = ANY(trusted) OR target.oid = ANY(restricted)
               OR target.rolsuper
               OR has_table_privilege(target.oid, profile_table, table_privileges)
               OR has_any_column_privilege(target.oid, profile_table, column_privileges))
    ) THEN
        RAISE EXCEPTION 'Unexpected effective access or role assumption outside the approved principals';
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_depend d JOIN pg_class c ON c.oid = profile_table
        WHERE (d.refclassid = 'pg_class'::regclass AND d.refobjid = profile_table
               AND d.classid IN ('pg_rewrite'::regclass, 'pg_proc'::regclass))
           OR (d.refclassid = 'pg_type'::regclass AND d.refobjid = c.reltype
               AND d.classid = 'pg_proc'::regclass)
    ) OR EXISTS (
        SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        CROSS JOIN pg_roles r
        WHERE p.prosecdef
          AND (
              r.oid = ANY(restricted)
              OR (r.rolname = ANY(api_roles)
                  AND (n.nspname IN ('public', 'graphql_public')
                       OR p.prosrc ~* '(^|[^a-z0-9_])profiles([^a-z0-9_]|$)'))
          )
          AND has_schema_privilege(r.oid, n.oid, 'USAGE')
          AND has_function_privilege(r.oid, p.oid, 'EXECUTE')
    ) THEN
        RAISE EXCEPTION 'Unexpected profile dependency or callable privileged routine';
    END IF;
END
$verify$;

SELECT polname, polcmd, polroles::regrole[],
       polqual IS NOT NULL AS has_using,
       polwithcheck IS NOT NULL AS has_with_check
FROM pg_policy WHERE polrelid = 'public.profiles'::regclass ORDER BY polname;

SELECT roleid::regrole AS granted_role, member::regrole, grantor::regrole,
       inherit_option, set_option, admin_option
FROM pg_auth_members WHERE roleid IN ('cgai_profile_login'::regrole, 'cgai_profile_runtime'::regrole)
ORDER BY 1, 2, 3;

SELECT rolname, rolcanlogin, rolconnlimit
FROM pg_roles WHERE rolname IN ('cgai_profile_login', 'cgai_profile_runtime')
ORDER BY rolname;
ROLLBACK;
