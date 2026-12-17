\set ON_ERROR_STOP on

-- Run against the approved local database after applying the closed migration.
BEGIN;
SET LOCAL search_path = pg_catalog, pg_temp;

DO $verify_catalog$
DECLARE
    profile_oid regclass := 'public.profiles'::regclass;
    auth_users_oid regclass := 'auth.users'::regclass;
    application_roles constant name[] := ARRAY['anon', 'authenticated', 'service_role', 'authenticator'];
    infrastructure_roles constant name[] := ARRAY[
        'postgres', 'supabase_admin', 'supabase_etl_admin', 'supabase_read_only_user'
    ];
    capability_roles constant name[] := ARRAY['pg_read_all_data', 'pg_maintain', 'pg_write_all_data'];
    server_access_roles constant name[] := ARRAY[
        'pg_read_server_files', 'pg_write_server_files', 'pg_execute_server_program'
    ];
    table_privileges constant text := 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN';
    table_nonread_privileges constant text := 'INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN';
    column_privileges constant text := 'SELECT, INSERT, UPDATE, REFERENCES';
    expected_reader record;
    reader record;
    expected_capability record;
    capability record;
    unexpected_path record;
BEGIN
    -- A. Profile schema, constraints, RLS and indirect dependencies.
    IF current_setting('server_encoding') <> 'UTF8' THEN
        RAISE EXCEPTION 'Profile name validation requires a UTF-8 database';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_class
        WHERE oid = profile_oid AND relkind = 'r' AND relrowsecurity
          AND relowner = 'postgres'::regrole
    ) OR EXISTS (
        SELECT 1 FROM pg_policy WHERE polrelid = profile_oid
    ) THEN
        RAISE EXCEPTION 'Profiles must be a postgres-owned regular table with RLS enabled and no policies';
    END IF;

    IF ARRAY(
        SELECT ARRAY[
            a.attname::text, format_type(a.atttypid, a.atttypmod),
            a.attnotnull::text, coalesce(pg_get_expr(d.adbin, d.adrelid), '')
        ]
        FROM pg_attribute a
        LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
        WHERE a.attrelid = profile_oid AND a.attnum > 0 AND NOT a.attisdropped
        ORDER BY a.attnum
    ) IS DISTINCT FROM ARRAY[
        ARRAY['id', 'uuid', 'true', ''],
        ARRAY['full_name', 'text', 'true', ''],
        ARRAY['created_at', 'timestamp with time zone', 'true', 'now()'],
        ARRAY['updated_at', 'timestamp with time zone', 'true', 'now()']
    ] OR EXISTS (
        SELECT 1 FROM pg_attribute
        WHERE attrelid = profile_oid AND (attidentity <> '' OR attgenerated <> '')
    ) THEN
        RAISE EXCEPTION 'Unexpected profile column definitions';
    END IF;

    IF (SELECT count(*) FROM pg_constraint WHERE conrelid = profile_oid) <> 3
        OR NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conrelid = profile_oid AND contype = 'p'
              AND conkey = ARRAY[1]::smallint[] AND convalidated
        )
        OR NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conrelid = profile_oid AND contype = 'f'
              AND conkey = ARRAY[1]::smallint[] AND confrelid = auth_users_oid
              AND confkey = ARRAY[(
                  SELECT attnum FROM pg_attribute
                  WHERE attrelid = auth_users_oid AND attname = 'id'
              )]
              AND confdeltype = 'c' AND convalidated
        )
        OR NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conrelid = profile_oid AND conname = 'profiles_full_name_canonical_check'
              AND contype = 'c' AND conkey = ARRAY[2]::smallint[] AND convalidated
        )
    THEN
        RAISE EXCEPTION 'Unexpected profile primary key, cascading foreign key or name constraint';
    END IF;

    IF (SELECT count(*) FROM pg_index WHERE indrelid = profile_oid) <> 1
        OR EXISTS (
            SELECT 1 FROM pg_trigger WHERE tgrelid = profile_oid AND NOT tgisinternal
        )
        OR EXISTS (
            SELECT 1 FROM pg_depend d JOIN pg_class c ON c.oid = profile_oid
            WHERE (
                d.refclassid = 'pg_class'::regclass AND d.refobjid = profile_oid
                AND d.classid IN ('pg_rewrite'::regclass, 'pg_proc'::regclass)
            ) OR (
                d.refclassid = 'pg_type'::regclass AND d.refobjid = c.reltype
                AND d.classid = 'pg_proc'::regclass
            )
        )
        OR EXISTS (
            SELECT 1 FROM pg_proc p
            JOIN pg_namespace n ON n.oid = p.pronamespace
            CROSS JOIN pg_roles r
            WHERE n.nspname IN ('public', 'graphql_public') AND p.prosecdef
              AND r.rolname = ANY(application_roles)
              AND has_function_privilege(r.oid, p.oid, 'EXECUTE')
        )
    THEN
        RAISE EXCEPTION 'Unexpected profile indexes, user triggers, dependent views or routines';
    END IF;

    -- B. Direct object ACLs.
    IF EXISTS (
        SELECT 1 FROM pg_class c
        CROSS JOIN LATERAL aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) acl
        WHERE c.oid = profile_oid AND acl.grantee <> c.relowner
    ) OR EXISTS (
        SELECT 1 FROM pg_attribute a CROSS JOIN LATERAL aclexplode(a.attacl)
        WHERE a.attrelid = profile_oid
    ) THEN
        RAISE EXCEPTION 'Profiles has an explicit non-owner table grant or a column grant';
    END IF;

    -- C. Approved provider infrastructure.
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_admin' AND rolsuper)
        OR NOT EXISTS (
            SELECT 1 FROM pg_roles
            WHERE rolname = 'postgres' AND rolcanlogin AND rolbypassrls AND NOT rolsuper
        )
    THEN
        RAISE EXCEPTION 'Unexpected profile owner or provider superuser attributes';
    END IF;

    FOR expected_reader IN
        SELECT * FROM (VALUES
            ('supabase_etl_admin'::name, true,
                ARRAY['pg_monitor', 'pg_read_all_data', 'supabase_privileged_role']::name[]),
            ('supabase_read_only_user'::name, false,
                ARRAY['pg_monitor', 'pg_read_all_data']::name[])
        ) AS expected(role_name, replication, direct_roles)
    LOOP
        SELECT * INTO reader FROM pg_roles WHERE rolname = expected_reader.role_name;
        IF NOT FOUND OR NOT (reader.rolcanlogin AND reader.rolinherit AND reader.rolbypassrls)
            OR reader.rolsuper OR reader.rolcreaterole OR reader.rolcreatedb
            OR reader.rolreplication IS DISTINCT FROM expected_reader.replication
            OR NOT has_database_privilege(reader.oid, current_database(), 'CONNECT')
            OR has_database_privilege(reader.oid, current_database(), 'CREATE')
                IS DISTINCT FROM expected_reader.replication
            OR NOT has_schema_privilege(reader.oid, 'public', 'USAGE')
            OR has_schema_privilege(reader.oid, 'public', 'CREATE')
        THEN
            RAISE EXCEPTION 'Unexpected provider reader attributes for %', expected_reader.role_name;
        END IF;

        IF ARRAY(
            SELECT r.rolname FROM pg_auth_members m JOIN pg_roles r ON r.oid = m.roleid
            WHERE m.member = reader.oid AND m.grantor = 'supabase_admin'::regrole
              AND m.inherit_option AND m.set_option AND NOT m.admin_option
            ORDER BY r.rolname
        ) IS DISTINCT FROM expected_reader.direct_roles
            OR (SELECT count(*) FROM pg_auth_members WHERE member = reader.oid)
                <> cardinality(expected_reader.direct_roles)
            OR NOT pg_has_role(reader.oid, 'pg_read_all_data', 'USAGE')
            OR NOT pg_has_role(reader.oid, 'pg_read_all_data', 'SET')
            OR EXISTS (
                SELECT 1 FROM pg_roles r
                WHERE r.rolname NOT IN (reader.rolname, 'supabase_admin')
                  AND (pg_has_role(r.oid, reader.oid, 'USAGE') OR pg_has_role(r.oid, reader.oid, 'SET'))
            )
            OR EXISTS (
                SELECT 1 FROM pg_roles r
                WHERE r.rolname NOT IN (reader.rolname, 'pg_read_all_settings', 'pg_read_all_stats', 'pg_stat_scan_tables')
                  AND r.rolname <> ALL(expected_reader.direct_roles)
                  AND pg_has_role(reader.oid, r.oid, 'MEMBER')
            )
        THEN
            RAISE EXCEPTION 'Unexpected provider reader membership or role path for %', reader.rolname;
        END IF;

        IF NOT has_table_privilege(reader.oid, profile_oid, 'SELECT')
            OR has_table_privilege(reader.oid, profile_oid, table_nonread_privileges)
            OR has_any_column_privilege(reader.oid, profile_oid, 'INSERT, UPDATE, REFERENCES')
            OR EXISTS (
                SELECT 1 FROM pg_attribute a
                WHERE a.attrelid = profile_oid AND a.attnum > 0 AND NOT a.attisdropped
                  AND NOT has_column_privilege(reader.oid, profile_oid, a.attnum, 'SELECT')
            )
        THEN
            RAISE EXCEPTION 'Unexpected effective profile privileges for provider reader %', reader.rolname;
        END IF;
    END LOOP;

    -- D. Exact predefined capabilities. Membership checks include paths through
    -- other groups. A superuser's implicit authority is separate from grants.
    FOR expected_capability IN
        SELECT * FROM (VALUES
            ('pg_read_all_data'::name, ARRAY['SELECT'], ARRAY['SELECT'],
                ARRAY['postgres', 'supabase_etl_admin', 'supabase_read_only_user']::name[]),
            ('pg_maintain'::name, ARRAY['MAINTAIN'], ARRAY[]::text[], ARRAY[]::name[]),
            ('pg_write_all_data'::name, ARRAY['DELETE', 'INSERT', 'UPDATE'],
                ARRAY['INSERT', 'UPDATE'], ARRAY[]::name[])
        ) AS expected(role_name, table_acl, column_acl, member_roles)
    LOOP
        SELECT * INTO capability FROM pg_roles WHERE rolname = expected_capability.role_name;
        -- The catalog check already established RLS, no policies and separate ownership.
        IF NOT FOUND OR capability.rolcanlogin OR NOT capability.rolinherit
            OR capability.rolsuper OR capability.rolbypassrls OR capability.rolreplication
            OR capability.rolcreaterole OR capability.rolcreatedb
            OR NOT has_schema_privilege(capability.oid, 'public', 'USAGE')
            OR has_schema_privilege(capability.oid, 'public', 'CREATE')
        THEN
            RAISE EXCEPTION 'Unexpected predefined capability attributes for %', expected_capability.role_name;
        END IF;

        IF ARRAY(
            SELECT privilege FROM unnest(string_to_array(table_privileges, ', ')) AS p(privilege)
            WHERE has_table_privilege(capability.oid, profile_oid, privilege)
            ORDER BY privilege
        ) IS DISTINCT FROM expected_capability.table_acl OR EXISTS (
            SELECT 1 FROM pg_attribute a
            WHERE a.attrelid = profile_oid AND a.attnum > 0 AND NOT a.attisdropped
              AND ARRAY(
                  SELECT privilege FROM unnest(string_to_array(column_privileges, ', ')) AS p(privilege)
                  WHERE has_column_privilege(capability.oid, profile_oid, a.attnum, privilege)
                  ORDER BY privilege
              ) IS DISTINCT FROM expected_capability.column_acl
        ) THEN
            RAISE EXCEPTION 'Unexpected effective profile privileges for %', capability.rolname;
        END IF;

        IF EXISTS (SELECT 1 FROM pg_auth_members WHERE member = capability.oid)
            OR ARRAY(
                SELECT r.rolname FROM pg_auth_members m JOIN pg_roles r ON r.oid = m.member
                WHERE m.roleid = capability.oid AND m.grantor = 'supabase_admin'::regrole
                  AND m.inherit_option AND m.set_option AND m.admin_option = (r.rolname = 'postgres')
                ORDER BY r.rolname
            ) IS DISTINCT FROM expected_capability.member_roles
            OR (SELECT count(*) FROM pg_auth_members WHERE roleid = capability.oid)
                <> cardinality(expected_capability.member_roles)
            OR EXISTS (
                SELECT 1 FROM pg_roles r
                WHERE r.oid <> capability.oid
                  AND pg_has_role(capability.oid, r.oid, 'MEMBER')
            )
            OR EXISTS (
                SELECT 1 FROM pg_roles r
                WHERE r.oid <> capability.oid AND r.rolname <> 'supabase_admin'
                  AND r.rolname <> ALL(expected_capability.member_roles)
                  AND (pg_has_role(r.oid, capability.oid, 'MEMBER')
                       OR pg_has_role(r.oid, capability.oid, 'USAGE')
                       OR pg_has_role(r.oid, capability.oid, 'SET'))
            )
        THEN
            RAISE EXCEPTION 'Unexpected predefined capability membership or role path for %', capability.rolname;
        END IF;

        RAISE NOTICE '%: table privileges %, column privileges %, subject to RLS.',
            capability.rolname, expected_capability.table_acl, expected_capability.column_acl;
    END LOOP;

    -- E. Application access and the three approved PostgREST role switches.
    IF (SELECT count(*) FROM pg_roles WHERE rolname = ANY(application_roles)) <> cardinality(application_roles)
        OR (
            SELECT count(*) FROM pg_auth_members m JOIN pg_roles r ON r.oid = m.roleid
            WHERE m.member = 'authenticator'::regrole
              AND r.rolname IN ('anon', 'authenticated', 'service_role')
              AND m.grantor = 'supabase_admin'::regrole
              AND m.set_option AND NOT m.inherit_option AND NOT m.admin_option
        ) <> 3
    THEN
        RAISE EXCEPTION 'Expected application roles or authenticator memberships are missing or changed';
    END IF;

    SELECT a.rolname AS actor INTO unexpected_path
    FROM pg_roles a WHERE a.rolname = ANY(application_roles)
      AND (a.rolsuper OR a.rolcreaterole OR a.rolreplication
           OR has_table_privilege(a.oid, profile_oid, table_privileges)
           OR has_any_column_privilege(a.oid, profile_oid, column_privileges))
    ORDER BY a.rolname LIMIT 1;
    IF FOUND THEN
        RAISE EXCEPTION 'Unexpected effective profile privilege or administrative capability for %',
            unexpected_path.actor;
    END IF;

    SELECT actor.rolname AS actor, target.rolname AS target INTO unexpected_path
    FROM pg_roles actor CROSS JOIN pg_roles target
    WHERE actor.rolname = ANY(application_roles) AND actor.oid <> target.oid
      AND (pg_has_role(actor.oid, target.oid, 'MEMBER') OR pg_has_role(actor.oid, target.oid, 'USAGE')
           OR pg_has_role(actor.oid, target.oid, 'SET'))
      AND NOT (actor.rolname = 'authenticator' AND target.rolname IN ('anon', 'authenticated', 'service_role')
               AND NOT pg_has_role(actor.oid, target.oid, 'USAGE'))
    ORDER BY actor.rolname, target.rolname LIMIT 1;
    IF FOUND THEN
        RAISE EXCEPTION 'Unexpected application role path from % to %', unexpected_path.actor, unexpected_path.target;
    END IF;
    RAISE NOTICE 'Application access denied for anon, authenticated, service_role and authenticator.';

    -- F. Detect other effective access and privileged role paths. Approved
    -- infrastructure and capability roles remain forbidden targets.
    SELECT actor.rolname AS actor, target.rolname AS target INTO unexpected_path
    FROM pg_roles actor
    CROSS JOIN pg_roles target
    WHERE actor.rolname <> ALL(infrastructure_roles || capability_roles)
      AND (actor.oid = target.oid OR pg_has_role(actor.oid, target.oid, 'MEMBER')
           OR pg_has_role(actor.oid, target.oid, 'USAGE')
           OR pg_has_role(actor.oid, target.oid, 'SET'))
      AND (
          target.rolname = ANY(infrastructure_roles || capability_roles)
          OR (actor.oid <> target.oid AND target.rolname = ANY(server_access_roles))
          OR target.rolsuper
          OR has_table_privilege(target.oid, profile_oid, table_privileges)
          OR has_any_column_privilege(target.oid, profile_oid, column_privileges)
      )
    ORDER BY actor.rolname, target.rolname
    LIMIT 1;

    IF FOUND THEN
        RAISE EXCEPTION 'Unexpected effective profile access for role % through %',
            unexpected_path.actor, unexpected_path.target;
    END IF;
END;
$verify_catalog$;

SELECT r.rolname AS provider_reader,
       has_table_privilege(r.oid, 'public.profiles', 'SELECT') AS table_select,
       (SELECT count(*) FROM pg_attribute a
        WHERE a.attrelid = 'public.profiles'::regclass AND a.attnum > 0 AND NOT a.attisdropped
          AND has_column_privilege(r.oid, a.attrelid, a.attnum, 'SELECT')) AS selectable_columns,
       has_table_privilege(r.oid, 'public.profiles', 'INSERT, UPDATE, DELETE') AS table_write,
       r.rolbypassrls AS bypass_rls, r.rolreplication AS replication
FROM pg_roles r
WHERE r.rolname IN ('supabase_etl_admin', 'supabase_read_only_user')
ORDER BY r.rolname;
-- G. Exercise the installed CHECK and defaults on a temporary copy. The copy has
-- no foreign key and needs no Auth fixture. No rows are written to profiles.
CREATE TEMP TABLE closed_profile_name_cases (
    LIKE public.profiles INCLUDING CONSTRAINTS INCLUDING DEFAULTS
) ON COMMIT DROP;

DO $verify_names$
DECLARE
    fixture_id constant uuid := '00000000-0000-0000-0000-000000000001';
    edge_codes constant integer[] := ARRAY[
        9, 10, 11, 12, 13, 32, 133, 160, 5760, 8192, 8193, 8194, 8195, 8196,
        8197, 8198, 8199, 8200, 8201, 8202, 8232, 8233, 8239, 8287, 12288
    ];
    edge_code integer;
    scalar text;
    fixture text;
    stored text;
    created timestamptz;
    updated timestamptz;
    violated_constraint text;
    accepted text[] := ARRAY[
        'A', 'A  B', U&'\00E9', U&'e\0301', U&'\FEFFA\200B', repeat(chr(128578), 100)
    ];
    rejected text[] := ARRAY['', repeat(chr(128578), 101)];
BEGIN
    FOREACH edge_code IN ARRAY edge_codes LOOP
        scalar := chr(edge_code);
        accepted := array_append(accepted, 'A' || scalar || 'B');
        rejected := rejected || ARRAY[scalar || 'A', 'A' || scalar, scalar];
    END LOOP;

    FOREACH fixture IN ARRAY accepted LOOP
        INSERT INTO pg_temp.closed_profile_name_cases (id, full_name)
        VALUES (fixture_id, fixture)
        RETURNING full_name, created_at, updated_at INTO stored, created, updated;

        IF stored COLLATE pg_catalog."C" IS DISTINCT FROM fixture
            OR created IS DISTINCT FROM now() OR updated IS DISTINCT FROM now()
        THEN
            RAISE EXCEPTION 'Profile defaults or unchanged name storage failed';
        END IF;
    END LOOP;

    FOREACH fixture IN ARRAY rejected LOOP
        BEGIN
            INSERT INTO pg_temp.closed_profile_name_cases (id, full_name)
            VALUES (fixture_id, fixture);
            RAISE EXCEPTION 'Noncanonical or out-of-range profile name was accepted';
        EXCEPTION WHEN check_violation THEN
            GET STACKED DIAGNOSTICS violated_constraint = CONSTRAINT_NAME;
            IF violated_constraint IS DISTINCT FROM 'profiles_full_name_canonical_check' THEN
                RAISE;
            END IF;
        END;
    END LOOP;

    -- Test NUL and an encoded surrogate before either can be stored as text.
    FOREACH fixture IN ARRAY ARRAY['00', 'eda080'] LOOP
        BEGIN
            PERFORM convert_from(decode(fixture, 'hex'), 'UTF8');
            RAISE EXCEPTION 'Invalid UTF-8 text was accepted';
        EXCEPTION WHEN character_not_in_repertoire THEN
            NULL;
        END;
    END LOOP;
    RAISE NOTICE 'Name and timestamp fixtures passed: % accepted, % rejected, 2 invalid UTF-8 inputs rejected.',
        cardinality(accepted), cardinality(rejected);
END;
$verify_names$;

-- H. Confirm rollback removed the session's temporary table and fixture rows.
ROLLBACK;
DO $verify_cleanup$
BEGIN
    IF to_regclass('pg_temp.closed_profile_name_cases') IS NOT NULL THEN
        RAISE EXCEPTION 'Temporary profile verification table survived rollback';
    END IF;
END;
$verify_cleanup$;
\echo Closed profile catalog, privilege, name and rollback checks passed.
