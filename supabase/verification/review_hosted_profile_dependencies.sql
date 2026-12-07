-- Catalog-only supplement to the completed hosted preflight.
WITH subjects AS (
    SELECT oid FROM pg_roles
    WHERE rolname IN ('postgres', 'supabase_admin', 'supabase_privileged_role',
                      'supabase_etl_admin', 'supabase_read_only_user', 'anon',
                      'authenticated', 'service_role', 'authenticator',
                      'supabase_storage_admin', 'supabase_realtime_admin')
)
SELECT a.rolname AS actor, t.rolname AS target,
       pg_has_role(a.oid, t.oid, 'USAGE') AS inherits,
       pg_has_role(a.oid, t.oid, 'SET') AS can_set
FROM pg_roles a CROSS JOIN pg_roles t
WHERE a.oid <> t.oid AND (a.oid IN (SELECT oid FROM subjects)
                         OR t.rolname = 'supabase_privileged_role')
  AND (pg_has_role(a.oid, t.oid, 'USAGE') OR pg_has_role(a.oid, t.oid, 'SET'))
ORDER BY 1, 2;

SELECT n.nspname, has_schema_privilege(r.oid, n.oid, 'USAGE') AS can_use,
       has_schema_privilege(r.oid, n.oid, 'CREATE') AS can_create
FROM pg_roles r CROSS JOIN pg_namespace n
WHERE r.rolname = 'supabase_privileged_role'
  AND n.nspname NOT LIKE 'pg_temp_%'
  AND (has_schema_privilege(r.oid, n.oid, 'USAGE')
       OR has_schema_privilege(r.oid, n.oid, 'CREATE'))
ORDER BY 1;

SELECT n.nspname, c.relname,
       has_table_privilege(r.oid, c.oid, 'SELECT') AS can_select,
       has_table_privilege(r.oid, c.oid, 'INSERT, UPDATE, DELETE, TRUNCATE') AS can_write,
       has_table_privilege(r.oid, c.oid, 'REFERENCES, TRIGGER, MAINTAIN') AS can_manage
FROM pg_roles r CROSS JOIN pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE r.rolname = 'supabase_privileged_role'
  AND n.nspname IN ('public', 'auth', 'storage')
  AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
  AND has_schema_privilege(r.oid, n.oid, 'USAGE')
  AND has_table_privilege(r.oid, c.oid,
      'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN')
ORDER BY 1, 2;

SELECT e.evtname, e.evtenabled, e.evttags, p.oid::regprocedure,
       p.proowner::regrole, p.prosecdef, pg_get_functiondef(p.oid)
FROM pg_event_trigger e JOIN pg_proc p ON p.oid = e.evtfoid
WHERE e.evtname = 'ensure_rls';

SELECT c.conrelid::regclass AS relation, c.confrelid::regclass AS references_relation,
       c.confdeltype AS delete_action
FROM pg_constraint c
WHERE c.contype = 'f' AND c.confrelid IN (
    to_regclass('auth.users'), to_regclass('auth.identities'),
    to_regclass('auth.sessions'), to_regclass('auth.mfa_factors')
)
ORDER BY 1, 2;

SELECT nspname AS nonmanaged_schema
FROM pg_namespace
WHERE nspname !~ '^pg_' AND nspname NOT IN (
    'information_schema', 'auth', 'storage', 'extensions', 'graphql', 'graphql_public',
    'realtime', 'vault', 'net', 'cron', 'supabase_functions', 'supabase_migrations'
)
ORDER BY 1;

SELECT schemaname, relname, n_live_tup AS estimated_rows
FROM pg_stat_user_tables
WHERE schemaname IN (
    'public', 'auth'
)
ORDER BY 1, 2;

-- Aggregate only. Compare these counts with the dependency graph above.
SELECT 'auth.sessions' AS relation, count(*) FROM auth.sessions
UNION ALL SELECT 'auth.refresh_tokens', count(*) FROM auth.refresh_tokens
UNION ALL SELECT 'auth.mfa_factors', count(*) FROM auth.mfa_factors
UNION ALL SELECT 'auth.one_time_tokens', count(*) FROM auth.one_time_tokens
UNION ALL SELECT 'auth.flow_state', count(*) FROM auth.flow_state;

SELECT d.defaclrole::regrole AS creator, d.defaclnamespace::regnamespace AS schema,
       d.defaclobjtype, d.defaclacl
FROM pg_default_acl d
WHERE d.defaclrole IN ('postgres'::regrole, 'supabase_admin'::regrole)
  AND d.defaclnamespace IN (0, 'public'::regnamespace)
ORDER BY 1, 2, 3;
