-- Run through the guarded psql command in staging-supabase-migrations.md.
-- Catalog metadata and aggregate counts only. No account or object contents.
\set ON_ERROR_STOP on
\conninfo
BEGIN READ ONLY;
SET LOCAL search_path = pg_catalog;
SET LOCAL statement_timeout = '10s';
SET LOCAL lock_timeout = '2s';
SET LOCAL idle_in_transaction_session_timeout = '15s';

DO $identity$
BEGIN
    IF current_database() <> 'postgres' OR current_user <> 'postgres'
       OR session_user <> 'postgres' OR current_setting('transaction_read_only') <> 'on'
       OR current_setting('server_version_num')::integer < 170000 THEN
        RAISE EXCEPTION 'Unexpected database, SQL identity, transaction mode, or PostgreSQL version';
    END IF;
END
$identity$;

SELECT current_database(), current_user, session_user,
       current_setting('server_version') AS postgres_version,
       current_setting('transaction_read_only') AS read_only,
       current_setting('password_encryption') AS password_encryption,
       current_setting('createrole_self_grant', true) AS role_creator_self_grant,
       (SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()) AS postgres_backend_tls,
       (SELECT version FROM pg_stat_ssl WHERE pid = pg_backend_pid()) AS postgres_backend_tls_version;

SELECT e.extname, e.extversion, n.nspname AS extension_schema
FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace
ORDER BY e.extname;

SELECT name, default_version, installed_version FROM pg_available_extensions
WHERE name IN ('vector', 'pgcrypto') ORDER BY name;

SELECT nspname, pg_get_userbyid(nspowner) AS owner,
       has_schema_privilege(current_user, oid, 'CREATE') AS postgres_can_create
FROM pg_namespace
WHERE nspname IN ('public', 'extensions', 'auth', 'storage', 'supabase_migrations',
                  'evidence', 'product_ai', 'market_evidence', 'regulatory_evidence',
                  'app_access', 'gallery', 'operations', 'marketplace')
ORDER BY nspname;

SELECT rolname, rolcanlogin, rolinherit, rolsuper, rolbypassrls,
       rolcreaterole, rolcreatedb, rolreplication, rolconnlimit
FROM pg_roles ORDER BY rolname;

SELECT target.rolname AS granted_role, member.rolname AS member,
       grantor.rolname AS grantor, m.admin_option, m.inherit_option, m.set_option
FROM pg_auth_members m JOIN pg_roles target ON target.oid = m.roleid
JOIN pg_roles member ON member.oid = m.member
JOIN pg_roles grantor ON grantor.oid = m.grantor
ORDER BY granted_role, member, grantor;

SELECT pg_get_userbyid(c.relowner) AS auth_users_owner,
       has_schema_privilege(current_user, c.relnamespace, 'USAGE') AS postgres_can_use_auth_schema,
       has_column_privilege(current_user, c.oid, 'id', 'REFERENCES') AS can_reference_auth_user_id,
       has_table_privilege(current_user, c.oid, 'TRIGGER') AS can_create_auth_trigger,
       (SELECT r.rolbypassrls OR r.rolsuper FROM pg_roles r WHERE r.rolname = current_user)
           AS can_verify_auth_when_rls_enabled,
       EXISTS (
           SELECT 1 FROM pg_constraint k JOIN pg_attribute a ON a.attrelid = k.conrelid
           WHERE k.conrelid = c.oid AND k.contype = 'p' AND k.convalidated
             AND a.attname = 'id' AND a.atttypid = 'uuid'::regtype
             AND k.conkey = ARRAY[a.attnum]
       ) AS auth_users_uuid_id_is_primary_key,
       ARRAY(
           SELECT a.attname FROM pg_attribute a WHERE a.attrelid = c.oid
             AND a.attname IN ('id', 'email', 'email_confirmed_at', 'deleted_at',
                               'banned_until', 'is_anonymous', 'is_sso_user', 'raw_user_meta_data',
                               'encrypted_password')
             AND NOT a.attisdropped ORDER BY a.attname
       ) AS present_required_columns
FROM pg_class c WHERE c.oid = 'auth.users'::regclass;

SELECT required.name AS eligibility_column,
       CASE WHEN a.attnum IS NOT NULL THEN
           has_column_privilege(current_user, a.attrelid, a.attnum, 'SELECT')
       ELSE false END AS migration_role_can_read
FROM unnest(ARRAY['id', 'email', 'email_confirmed_at', 'deleted_at', 'banned_until',
                  'is_anonymous', 'is_sso_user', 'encrypted_password']) AS required(name)
LEFT JOIN pg_attribute a ON a.attrelid = 'auth.users'::regclass
    AND a.attname = required.name AND NOT a.attisdropped
ORDER BY required.name;

-- A missing optional provider table remains an explicit inventory result.
WITH inventory(schema_name, table_name) AS (
    VALUES ('auth', 'users'), ('auth', 'identities'), ('auth', 'sessions'),
           ('auth', 'refresh_tokens'), ('auth', 'one_time_tokens'),
           ('storage', 'buckets'), ('storage', 'objects')
)
SELECT CASE WHEN to_regclass(format('%I.%I', schema_name, table_name)) IS NULL
       THEN format('SELECT %L AS relation, NULL::bigint AS rows', schema_name || '.' || table_name)
       ELSE format('SELECT %L AS relation, count(*) AS rows FROM %I.%I',
                   schema_name || '.' || table_name, schema_name, table_name) END
FROM inventory ORDER BY schema_name, table_name
\gexec

SELECT b.public AS is_public, count(*) AS bucket_count
FROM storage.buckets b GROUP BY b.public ORDER BY b.public;

SELECT n.nspname, c.relname, c.relkind, pg_get_userbyid(c.relowner) AS owner,
       c.relrowsecurity AS rls, c.relforcerowsecurity AS force_rls,
       (SELECT count(*) FROM pg_policy p WHERE p.polrelid = c.oid) AS policies
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE c.relkind IN ('r', 'p', 'v', 'm', 'S')
  AND n.nspname IN ('public', 'auth', 'storage', 'evidence', 'product_ai',
                   'market_evidence', 'regulatory_evidence', 'app_access',
                   'gallery', 'operations', 'marketplace')
ORDER BY n.nspname, c.relname;

SELECT schemaname, tablename, policyname, permissive, roles, cmd
FROM pg_policies
WHERE schemaname IN ('public', 'auth', 'storage', 'evidence', 'product_ai',
                     'market_evidence', 'regulatory_evidence', 'app_access',
                     'gallery', 'operations', 'marketplace')
ORDER BY schemaname, tablename, policyname;

SELECT evtname, evtevent, evtenabled, evttags, evtfoid::regprocedure AS handler
FROM pg_event_trigger ORDER BY evtname;

-- Global defaults are additive with per-schema defaults. An absent row can
-- still imply built-in privileges, including PUBLIC EXECUTE on functions.
SELECT pg_get_userbyid(d.defaclrole) AS creator,
       COALESCE(n.nspname, '<global>') AS scope, d.defaclobjtype AS object_type,
       CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END AS grantee,
       a.privilege_type, a.is_grantable
FROM pg_default_acl d LEFT JOIN pg_namespace n ON n.oid = d.defaclnamespace
CROSS JOIN LATERAL aclexplode(d.defaclacl) a
WHERE d.defaclnamespace = 0 OR n.nspname IN (
    'public', 'evidence', 'product_ai', 'market_evidence', 'regulatory_evidence',
    'app_access', 'gallery', 'operations', 'marketplace'
)
ORDER BY creator, scope, object_type, grantee, a.privilege_type;

SELECT r.rolname, n.nspname, c.relname, c.relkind,
       has_schema_privilege(r.oid, n.oid, 'USAGE') AS schema_usage
FROM pg_roles r CROSS JOIN pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE r.rolname IN ('anon', 'authenticated', 'service_role', 'authenticator')
  AND n.nspname IN ('public', 'evidence', 'product_ai', 'market_evidence',
                   'regulatory_evidence', 'app_access', 'gallery', 'operations', 'marketplace')
  AND CASE WHEN c.relkind = 'S' THEN has_sequence_privilege(r.oid, c.oid, 'USAGE, SELECT, UPDATE')
           WHEN c.relkind IN ('r', 'p', 'v', 'm', 'f') THEN has_any_column_privilege(
                r.oid, c.oid, 'SELECT, INSERT, UPDATE, REFERENCES')
                OR has_table_privilege(r.oid, c.oid, 'DELETE, TRUNCATE, TRIGGER, MAINTAIN')
           ELSE false END
ORDER BY r.rolname, n.nspname, c.relname;

SELECT r.rolname, n.nspname, p.oid::regprocedure AS routine,
       has_schema_privilege(r.oid, n.oid, 'USAGE') AS schema_usage
FROM pg_roles r CROSS JOIN pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE r.rolname IN ('anon', 'authenticated', 'service_role', 'authenticator')
  AND n.nspname IN ('public', 'evidence', 'product_ai', 'market_evidence',
                   'regulatory_evidence', 'app_access', 'gallery', 'operations', 'marketplace')
  AND has_function_privilege(r.oid, p.oid, 'EXECUTE')
ORDER BY r.rolname, n.nspname, routine;

SELECT to_regclass('supabase_migrations.schema_migrations') IS NOT NULL AS history_exists
\gset
\if :history_exists
    SELECT count(*) AS migration_count FROM supabase_migrations.schema_migrations;
    SELECT version FROM supabase_migrations.schema_migrations ORDER BY version;
\else
    \echo Migration ledger relation is absent.
\endif

ROLLBACK;
