-- Application catalog assertions for an empty staging migration or local rehearsal.
DO $catalog$
DECLARE
    api name;
    owner name;
    runtime name;
    application_schemas constant text[] := ARRAY[
        'public', 'evidence', 'product_ai', 'market_evidence', 'regulatory_evidence',
        'app_access', 'gallery', 'operations', 'marketplace'
    ];
BEGIN
    IF (SELECT count(*) FROM supabase_migrations.schema_migrations) <> 24
       OR (SELECT count(*) FROM pg_tables
           WHERE schemaname = ANY(application_schemas) AND rowsecurity) <> 19
       OR EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity)
       OR (SELECT count(*) FROM pg_class WHERE relnamespace = 'app_access'::regnamespace
           AND relkind = 'r' AND relforcerowsecurity) <> 3 THEN
        RAISE EXCEPTION 'Unexpected migration ledger or application RLS';
    END IF;
    IF EXISTS (SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
               WHERE n.nspname = ANY(application_schemas) AND p.prosecdef
                 AND NOT coalesce(p.proconfig @> ARRAY['search_path=pg_catalog, pg_temp'], false)) THEN
        RAISE EXCEPTION 'An application definer has an unsafe search path';
    END IF;
    FOREACH api IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'authenticator']::name[] LOOP
        IF EXISTS (SELECT FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                   WHERE n.nspname = ANY(application_schemas) AND c.relkind IN ('r','p','v','m')
                     AND (has_table_privilege(api, c.oid, 'DELETE, TRUNCATE, TRIGGER, MAINTAIN')
                          OR has_any_column_privilege(api, c.oid, 'SELECT, INSERT, UPDATE, REFERENCES')))
           OR EXISTS (SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                      WHERE n.nspname = ANY(application_schemas) AND has_function_privilege(api, p.oid, 'EXECUTE'))
           OR EXISTS (SELECT FROM pg_namespace n
                      WHERE n.nspname = ANY(application_schemas) AND n.nspname <> 'public'
                        AND has_schema_privilege(api, n.oid, 'USAGE, CREATE')) THEN
            RAISE EXCEPTION 'Unexpected API capability: %', api;
        END IF;
    END LOOP;
    FOREACH owner IN ARRAY ARRAY['cgai_actor_bind_owner', 'cgai_actor_enrol_owner',
                                 'cgai_actor_guard_owner', 'cgai_actor_maintenance_owner']::name[] LOOP
        IF has_schema_privilege(owner, 'app_access', 'CREATE')
           OR pg_has_role('postgres', owner, 'SET') OR pg_has_role('postgres', owner, 'USAGE')
           OR has_any_column_privilege(owner, 'auth.users', 'SELECT') THEN
            RAISE EXCEPTION 'Unexpected lasting privilege for %', owner;
        END IF;
    END LOOP;
    FOREACH runtime IN ARRAY ARRAY['cgai_actor_lookup_login', 'cgai_actor_enrol_login',
                                   'cgai_buyer_login', 'cgai_operator_login',
                                   'cgai_profile_login', 'cgai_publication_login']::name[] LOOP
        IF EXISTS (SELECT FROM pg_roles WHERE rolname = runtime
                   AND (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication))
           OR has_table_privilege(runtime, 'marketplace.orders', 'SELECT, INSERT, UPDATE, DELETE')
           OR has_function_privilege(runtime, 'marketplace.notify(uuid,numeric,text,text,text)', 'EXECUTE')
           OR has_function_privilege(runtime, 'app_access.auth_actor_eligible(uuid,text,boolean)', 'EXECUTE')
           OR has_any_column_privilege(runtime, 'auth.users', 'SELECT') THEN
            RAISE EXCEPTION 'Unexpected runtime capability: %', runtime;
        END IF;
    END LOOP;
    IF NOT pg_has_role('cgai_profile_login', 'cgai_profile_runtime', 'USAGE')
       OR pg_has_role('cgai_profile_login', 'cgai_profile_runtime', 'SET')
       OR NOT has_function_privilege('cgai_operator_login', 'app_access.require_dashboard_actor(text,boolean)', 'EXECUTE')
       OR NOT has_schema_privilege('cgai_buyer_login', 'gallery', 'USAGE')
       OR has_schema_privilege('cgai_buyer_login', 'product_ai', 'USAGE')
       OR has_schema_privilege('cgai_operator_login', 'evidence', 'USAGE')
       OR (SELECT count(*) FROM pg_trigger WHERE tgrelid = 'auth.users'::regclass
           AND tgname IN ('cgai_bind_enrolment', 'cgai_strip_enrolment_marker') AND tgenabled = 'O') <> 2
       OR EXISTS (SELECT FROM pg_policy WHERE polrelid = 'auth.users'::regclass
                  AND polname = 'cgai_actor_subject_verification') THEN
        RAISE EXCEPTION 'Required actor grants, Auth triggers or Auth policy isolation differ';
    END IF;
END
$catalog$;
