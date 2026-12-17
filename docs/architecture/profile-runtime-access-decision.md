# Architecture decision · Profile runtime grants and owner-bound RLS

**Status** · Developer A approved the design. Step 2.3.3.8.2 applied the approved runtime grants and policies locally. Developer A reported all 22 local authorization cases passed in Step 2.3.3.8.3 with exit code `0`. Independent read-only checks reconfirmed the final state. Step 2.3.3.9 is ready for review. Production integration remains pending. [Closed-profile access decision](closed-profile-access-decision.md) · [Restricted database access decision](restricted-database-access-decision.md)

## Verified local baseline

The checkout started clean on `feature/auth-backend` at `b7c848a`. The verified `supabase_db_Ceylon-Global-AI` container publishes PostgreSQL only on `127.0.0.1:54322` and `[::1]:54322`. PostgreSQL 17.12 has migrations `20261206075129` and `20261206131708` applied. The profile table has RLS enabled, zero policies and zero rows. Three designated synthetic Auth fixtures are confirmed. The closed-profile catalog assertions and restricted-role verifier passed. The capability is `NOLOGIN`, and its only application membership is inherited by the SCRAM-provisioned login with `INHERIT TRUE, SET FALSE, ADMIN FALSE`. [Closed migration](../../supabase/migrations/20261206075129_create_profiles_closed.sql) · [Restricted role migration](../../supabase/migrations/20261206131708_create_profile_runtime_roles.sql) · [Restricted-role verifier](../../supabase/verification/verify_profile_runtime_roles.sql)

## Privilege and trust boundaries

| Principal or operation | Proposed effective profile access |
| --- | --- |
| `cgai_profile_runtime` SELECT | Column grants on `id`, `full_name`, `created_at`, `updated_at`, filtered to the bound UUID. |
| `cgai_profile_runtime` INSERT | Column grants on `id`, `full_name`. Owner match required. Timestamp columns use the existing defaults. |
| `cgai_profile_login` | Same column access solely through approved inheritance. Zero direct profile ACLs. |
| Both restricted roles | Zero table-wide grants, grant options, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN, schema CREATE, Auth schema access, and privileged role assumption. |
| `PUBLIC`, `anon`, `authenticated`, `service_role`, `authenticator` | Zero profile table or column grants and no capability path via inheritance or `SET ROLE`. Browser JWTs and PostgREST keep the existing denial boundary. |
| Approved infrastructure principals | The owner, provider superuser, provider readers and predefined capability roles retain their existing privileges and RLS behavior. |

Both restricted roles already receive `public` schema `USAGE` from `PUBLIC`. Use that existing privilege and stop on schema ACL drift. Leave `PUBLIC CONNECT` on `postgres`, `_supabase`, and `template1`, `TEMPORARY` in `postgres` and `_supabase`, and ordinary system catalog visibility as reviewed. Preserve the seven existing infrastructure exceptions. Keep the profile owner and provider superuser outside the application request path. Provider readers that bypass RLS retain their verified read access. [Local privilege boundary](../deployment/local-supabase-development.md#approved-local-privilege-boundary)

FastAPI must verify the access token, strict signed password-origin AMR, the current provider session using the exact bearer, and operation authorization before checkout. The verified subject alone supplies the UUID. Browsers and other untrusted clients must never receive the database credential. Database permissions constrain SQL operations and RLS constrains rows relative to the bound UUID. A party holding the credential or able to run arbitrary SQL as the login can supply a different valid UUID. Use fixed parameterized SQL and retain the pool's login, idle-state and identity checks. RLS cannot detect a stale but valid transaction identity or independently establish Supabase authentication. [Ordinary-session admission decision](ordinary-session-admission-decision.md) · [Existing pool and transaction code](../../backend/app/core/profile_database.py)

## Identity and policy design

The existing transaction wrapper binds `cgai.profile_user_id` using `SELECT pg_catalog.set_config(%s, %s, true)` with the fixed setting key and canonical nonzero UUID as parameters. A guarded `CASE` in each policy checks for lowercase, hyphenated ASCII UUID text under the `C` collation and rejects the zero UUID. Only the accepted branch casts. Missing, empty, malformed and noncanonical text yields SQL `NULL`. The comparison then filters SELECT rows and rejects INSERT. A different valid UUID sees only rows for that UUID and cannot insert a row with a mismatched ID. The indexed profile ID stays typed as UUID. No helper or definer function is needed. [PostgreSQL UUID input](https://www.postgresql.org/docs/17/datatype-uuid.html) · [PostgreSQL CASE evaluation](https://www.postgresql.org/docs/17/functions-conditional.html) · [PostgreSQL policy semantics](https://www.postgresql.org/docs/17/sql-createpolicy.html)

Commit and rollback must leave the setting missing or empty. The pool already verifies this before resetting a connection and discards it if cleanup is uncertain. The post-migration suite must recheck this behavior with row access enabled. If a pooled connection has a preexisting identity, the wrapper must discard it before running application SQL.

## Approved forward migration SQL

Use a separate UTC-timestamped `grant_profile_runtime_access` migration. Before applying, verify the checkout and local target, both predecessor versions and fingerprints, and the closed-profile and restricted-role catalogs. Complete the restricted checks in all reachable databases. Review the live local ordinary-session and restricted-pool evidence and obtain explicit migration approval. Stop on drift. Rehearse with the pinned CLI and the role owning the table. The single `DO` statement makes the preconditions, policy creation, grants and assertions atomic. Its bounded exclusive lock stabilizes the table ACL and policy checks. Run during an approved local maintenance window without concurrent role or privilege changes.

The executable migration matches this approved SQL. [Applied local migration](../../supabase/migrations/20261206143030_grant_profile_runtime_access.sql)

```sql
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
```

The migration postconditions check exact direct and effective column ACLs, policy commands and roles, an owner-only table ACL, and API-role denial. A new verifier for the runtime-enabled state must additionally check stored predicates, indirect views and routine paths, unchanged membership, ownership and approved infrastructure privileges. Reuse the closed schema and role checks with the expected runtime ACLs and policies accounted for. The existing verifiers intentionally enforce the closed baseline and should remain unchanged.

## Initial local verification

CLI 3.5.0 applied `20261206143030` to the verified local stack at `127.0.0.1:54322`. The migration and runtime catalog verifier each exited `0`. The new verifier checks the six direct column grants, effective grants for both restricted roles, exact stored expressions, role scope, membership, and unexpected profile access paths. Pre-existing provider routines remain outside the profile-specific routine checks where they have no identified profile dependency. SQL dependency checks and source review cannot prove arbitrary dynamic SQL safe. Review any new callable provider or application routine for profile access. [Runtime catalog verifier](../../supabase/verification/verify_profile_runtime_access.sql)

An administrative socket probe temporarily used the restricted session identity in a rollback-only transaction. It verified own-profile INSERT with `RETURNING` and own SELECT, unbound INSERT policy denial, and ACL denial for UPDATE, DELETE, TRUNCATE, Auth reads, and explicit INSERT of either timestamp. The anonymous local gateway SELECT still returned HTTP `401` and SQLSTATE `42501`. Each check exited `0`. Independent reads confirmed zero profile rows, two policies, and three confirmed synthetic fixtures. These checks did not exercise restricted TCP pooling, concurrent provisioning or authenticated direct Data API denial with the new policies.

## Retry-safe provisioning

Within one explicit `READ COMMITTED` transaction, bind the verified UUID and run the fixed parameterized statement:

```sql
INSERT INTO public.profiles (id, full_name)
VALUES (%s, %s)
ON CONFLICT (id) DO NOTHING
RETURNING id, full_name, created_at, updated_at;
```

`ON CONFLICT (id)` needs SELECT on `id`. `RETURNING` needs SELECT on all four returned columns. PostgreSQL applies the INSERT check and also applies the SELECT policy to the proposed row for an explicit conflict target. A mismatched proposed row raises `42501` even if the primary key already exists. The approved grants cover both checks and the returned values. [PostgreSQL INSERT privileges](https://www.postgresql.org/docs/17/sql-insert.html) · [PostgreSQL policy evaluation](https://www.postgresql.org/docs/17/sql-createpolicy.html)

If INSERT returns a row, return `201` after commit. If it returns no row, issue a new parameterized statement in the same transaction and return `200` with the existing profile after commit:

```sql
SELECT id, full_name, created_at, updated_at
FROM public.profiles
WHERE id = %s;
```

At `READ COMMITTED`, a concurrent INSERT can wait for the conflicting transaction and then return no row even if its initial snapshot could not see the winner. The subsequent statement uses a fresh snapshot and can read the committed winner. Keep these as separate statements. If the first transaction rolls back, a contender may insert. Successful contenders leave exactly one row and preserve the winner's name and timestamps. Bounded lock or statement timeouts can interrupt contention. Roll back and classify these as temporary failures under the API contract. [PostgreSQL Read Committed isolation](https://www.postgresql.org/docs/17/transaction-iso.html) · [Profile API contract](../api/authentication-contract.md#operation-ownership)

The existing FK enforces the Auth parent without a runtime grant on `auth.users`. Test that a valid owner UUID with no parent yields `23503`. A vanished parent or a no-row follow-up read is an inconsistent lifecycle outcome and never a success. Roll back and map through the API's sanitized error policy. Keep database details, names, UUIDs, credentials and raw SQL errors out of client responses. [Sanitized errors](../api/authentication-contract.md#sanitized-errors)

## Completed local verification matrix

Reuse two confirmed local synthetic identities, A and B. Verify both have no profile before a run. Use deterministic synthetic names and capture all four values for any committed fixture. Use rollback-only transactions and savepoints where possible. For concurrent committed tests, use two independent restricted physical connections and coordinate the winner's commit within the lock deadline. Perform guarded cleanup under the reviewed local administrative identity in a separate transaction, matching each created row's UUID, name and both timestamps. Assert the exact deletion count, roll back on drift, and independently confirm both profile rows are absent and all three Auth fixtures remain confirmed. Preserve all Auth accounts. Use a separate nonexistent UUID confirmed by an aggregate query for the FK check.

| # | Test | Expected result | Actual result and evidence |
| --- | --- | --- | --- |
| 1 | Own-profile SELECT | Exactly one matching row when seeded. Zero rows when absent. | Live restricted TCP ? Own row visible after provisioning and absent before INSERT. |
| 2 | Own-profile INSERT | One returned row, canonical name, expected owner ID and populated timestamp defaults. | Live restricted TCP ? INSERT returned one row with the expected UUID, name and timestamp defaults. |
| 3 | Missing identity | Direct SELECT sees zero rows. INSERT fails the policy with `42501`. The wrapper rejects missing identity before checkout. | Live restricted TCP ? SELECT filtered to zero rows and INSERT failed the RLS check with `42501`. Offline tests separately cover rejection before checkout. |
| 4 | Empty identity | Direct SELECT sees zero rows. INSERT fails the policy with `42501`. | Live restricted TCP ? SELECT filtered to zero rows and INSERT failed the RLS check with `42501`. |
| 5 | Malformed and noncanonical identity | Malformed text, uppercase, unhyphenated, braced, trailing newline and all-zero values filter SELECT and yield INSERT policy `42501`, without a UUID cast error. | Live restricted TCP ? All listed invalid forms filtered SELECT and failed the INSERT policy with `42501` without a cast error. |
| 6 | Cross-user SELECT | With A and B both seeded, A cannot see B, and B cannot see A. Targeted SELECT returns zero rows. | Live restricted TCP ? A and B each saw only their own row. Cross-user SELECT returned zero rows. |
| 7 | Cross-user INSERT | Under A, inserting B's ID fails with policy `42501`, both with and without a conflicting B row. | Live restricted TCP ? Cross-user INSERT failed the RLS check with `42501` both before and after the target profile existed. |
| 8 | UPDATE | ACL denial `42501` even with the correct bound UUID and an existing row. | Live restricted TCP ? UPDATE failed with ACL SQLSTATE `42501`. |
| 9 | DELETE | ACL denial `42501` even with the correct bound UUID and an existing row. | Live restricted TCP ? DELETE failed with ACL SQLSTATE `42501`. |
| 10 | Explicit timestamp INSERT | Supplying either timestamp separately is rejected by the column ACL with `42501`, even for the correct UUID. | Live restricted TCP ? Explicit insertion of either timestamp failed with ACL SQLSTATE `42501`. |
| 11 | Unauthorized role assumption | Fresh restricted login cannot `SET ROLE` to the capability or to `postgres`. Expect `42501`. | Live restricted TCP ? Both role switches failed with `42501`. |
| 12 | Auth table access | Direct `auth.users` reads yield `42501`. Own-row INSERT backed by an existing Auth UUID succeeds. A matching bound UUID without an Auth parent yields `23503`. | Live restricted TCP ? Auth read failed with `42501`. A valid fixture parent allowed INSERT, and a missing parent returned `23503`. |
| 13 | Retry-safe provisioning | First INSERT returns one row, replay returns none, and the next statement returns the existing profile. Future API maps these to `201` and `200`. | Live restricted TCP ? Replay returned no inserted row. The subsequent SELECT returned the existing profile. |
| 14 | Concurrent same-user provisioning | Two connections provision different valid names for A. One INSERT wins, one returns no row, and the loser reads the winner on its next statement at `READ COMMITTED`. Test a separate winner rollback case. | Live restricted TCP ? Independent connections contended at `READ COMMITTED`. When the first committed, the contender read the single winner in a subsequent SELECT. When the first rolled back, the contender created the row. |
| 15 | Existing name and timestamp preservation | Both retry paths return and preserve the winner's exact four-column baseline. | Live restricted TCP ? Replay and contention preserved the stored name and both timestamps. |
| 16 | Commit cleanup | Same backend PID after commit and no bound UUID before any reset can hide a leak. Unbound SELECT sees no profiles. | Live restricted TCP ? Same backend PID after commit, no residual UUID and no unbound row visibility. |
| 17 | Rollback cleanup | Same PID after rollback where reusable, no surviving UUID or rolled-back row. | Live restricted TCP ? Rollback cleared identity on the same connection and removed the rolled-back row. |
| 18 | Exception and cancellation cleanup | An exception rolls back. Cancellation or uncertain cleanup discards the socket, with a clean replacement and absent identity. | Live restricted TCP ? Exception cleanup cleared identity. Cancellation discarded the socket and its replacement started clean. |
| 19 | Physical pooled reuse across users | One-slot pool reuses a PID for A then B. Unbound state between checkouts and B sees only B. A deliberately dirty connection is rejected before profile SQL. | Live restricted TCP ? A and B reused one backend PID with isolated rows. A dirty connection was discarded before profile SQL. |
| 20 | Continued direct Data API denial | Repeat the local 12-operation matrix with valid caller contexts and separate approval. Anonymous returns HTTP `401`, ordinary and recovery sessions `403`, all with SQLSTATE `42501`. Check sentinels after negative writes. | Live local HTTP ? All 12 requests returned `42501`. Anonymous returned HTTP `401`. Ordinary and recovery sessions returned HTTP `403`. Fixture checks and local sign-out acknowledgment passed. |
| 21 | Infrastructure exceptions unchanged | Compare approved role attributes, ACLs and paths to the closed baseline. Existing read, write-capability and maintenance exceptions retain their documented RLS behavior. | Operator and independent read-only catalog checks ? Approved infrastructure capabilities and role paths passed. |
| 22 | No unexpected paths | Compare exact ACL and policy inventory, role graph, schema ACL, views and routines. Only the two restricted principals gain the specified effective column privileges. Both lack grant options and all excluded operations. | Operator and independent read-only catalog checks ? Exact ACLs, policy predicates, role scope and effective privilege paths passed. |

Recognize SQL permission errors and RLS failures by the controlled command, SQLSTATE and sanitized diagnostic category. Both can use `42501`. An empty successful SQL SELECT demonstrates a filter only if a positive control establishes the row exists. HTTP request failures, invalid sessions, or successful empty Data API responses cannot substitute for direct denial evidence.

### Step 2.3.3.8.3 evidence and final state

Developer A ran the opt-in matrix and reported exit code `0`. Cases 1?19 and 20 are operator-observed live evidence. Cases 21?22 also passed independently in the final read-only catalog checks. The local Auth and REST preflight passed. All 12 direct Data API requests were denied and local Auth acknowledged sign-out. [Operator commands](../deployment/local-supabase-development.md#run-the-local-runtime-profile-authorization-matrix)

The concurrency test used independent physical connections, observed contention before releasing the first transaction, and exercised both commit and rollback. The one-slot pool reused the same backend across two users and discarded cancelled and dirty connections. Run-specific fixture matching and cleanup succeeded. Independent read-only checks reconfirmed PostgreSQL 17.12, three applied migrations, two exact RLS policies, six column ACLs, the approved restricted roles and membership, zero profile rows and three confirmed synthetic Auth fixtures.

The previously executed regression suite passed 256 backend pytest, 32 Vitest and 30 Playwright tests, for 318 automated tests. The final documentation review used these results and reran only read-only database and repository integrity checks. [Runtime authorization utility](../../backend/scripts/verify_local_profile_runtime_access.py)

## Forward withdrawal and remaining gates

If a deployment check fails after commit, stop and drain profile traffic. Where approved, apply a new forward withdrawal migration using one transaction and a bounded lock. This removes the two checked policies and their column privileges and preserves profile data, RLS, both roles and the membership. Review unexpected ACL drift separately.

```sql
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.profiles IN ACCESS EXCLUSIVE MODE;
REVOKE INSERT (id, full_name) ON public.profiles FROM cgai_profile_runtime;
REVOKE SELECT (id, full_name, created_at, updated_at)
    ON public.profiles FROM cgai_profile_runtime;
DROP POLICY profiles_runtime_insert_own ON public.profiles;
DROP POLICY profiles_runtime_select_own ON public.profiles;
COMMIT;
```

Recheck the original closed-profile and restricted-role catalogs after withdrawal and compare profile row counts and contents through the approved administrative procedure. An error during migration or withdrawal must abort the transaction. Avoid editing the applied migrations or deleting table data. The local runtime matrix is complete. Production FastAPI admission and route integration, Linux runtime behavior, and hosted TLS, restricted-role connectivity and pooler compatibility remain unverified.
