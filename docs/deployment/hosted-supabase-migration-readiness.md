# Hosted Supabase migration readiness

**Decision · CONDITIONALLY READY — OPERATOR ACTION REQUIRED.** Developer A completed the native TLS and authenticated read-only recovery inventory. The targeted dependency review found no reported migration incompatibility. Deployment remains gated on verifying the backup destination and separately approving the scoped backup and isolated restore validation. Hosted deployment requires separate authorization.

For Phase 13.3, follow the [full 14-migration rollout plan](#phase-133-full-chain-rollout). The historical three-migration preflight and recovery evidence below supports that plan.

## Project identity and compatibility

The clean starting checkout was `feature/auth-backend` at `99601e8`, matching `origin/feature/auth-backend`. The backend and frontend environment files resolve to the same HTTPS origin under `<project-ref>.supabase.co`. The configured backend publishable key was used in memory for three read-only Auth GET requests. The local CLI project ID is `Ceylon-Global-AI`. The repository has no `supabase/.temp/project-ref` link marker, and its local branch metadata does not establish hosted identity. The pinned CLI project inventory required authentication. Confirm the display name `ceylon-global-ai`, organization and exact ref together in the Dashboard before any authenticated database connection.

The inspected environment file names were `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `NEXT_PUBLIC_API_BASE_URL`. No `SUPABASE_*` or `PG*` process overrides were present during initial inspection. A publishable key allows public metadata checks and supplies no management or database credentials.

Developer A observed `ceylon-global-ai` active in Tokyo (`ap-northeast-1`), on `main / production`, with Owner access. The authenticated preflight and subsequent dependency check matched the Dashboard reference against both configured HTTPS origins. The current plan is Free, with spend cap enabled, no payment methods or prior invoices, zero credit, and no scheduled recovery point displayed. PITR remains unconfirmed. This review preserves the Free plan.

### Dashboard evidence supplied in Step 2.3.3.10.2

| Area | Hosted observation and comparison |
| --- | --- |
| Email and passwords | Email, secure email change, and secure password change are enabled. Current-password requirement is disabled. The 12-character minimum and absence of composition rules match the local baseline. Leaked-password screening is disabled and was displayed as a Pro feature. Confirm Email was absent from the inspected panel. Earlier public endpoint evidence showed auto-confirm off. |
| Email codes and delivery | Magic links and OTP are enabled. Six digits, 600-second expiry and 60-second custom SMTP per-user interval match local durations. Hosted project email cap is 30/hour. Mailpit's separate local limits cannot establish hosted delivery or throttling. |
| Other limits | SMS 30/hour, refresh 150/5 minutes/IP, verification and signup/sign-in 30/5 minutes/IP, anonymous 30/hour/IP, Web3 signup/sign-in 30/5 minutes/IP. IP forwarding is disabled. Rate-limit entries do not establish that their corresponding providers are enabled. |
| Signing | Current ECC P-256/ES256 signer. Previous HS256 shared secret retained for verification, with no standby key. Local production admission design permits only the approved asymmetric verification path. Retained legacy verification needs hosted compatibility and exposure review, without automatically allowing HS256 at application admission. |
| Sessions | Access tokens expire in 3,600 seconds. Compromised-refresh-token detection and revocation are enabled and the reuse interval is 10 seconds. Single-session mode is off, time box and inactivity are zero. Rotation was not separately displayed. Hosted issuance, refresh, AMR and exact-bearer liveness still need live evidence. |
| TLS | Server-side SSL enforcement is disabled. Review before production release because other clients may connect without verified TLS. The preflight client independently requires certificate and hostname verification. |

The local downloaded CA is 1,367 bytes, outside Git, and its DER SHA-256 matched `807025AD50D4ED219D2C9C7D299C004F824EB00CF7F65AFEF607D07B72E6CAFA`. Developer A supplied the independently parsed subject and issuer `Supabase Root 2021 CA`, organization Supabase Inc., and validity April 28, 2021 through April 26, 2031. This validates the local CA file identity. Both operator runs used this CA with `verify-full` on the direct hosted hostname and negotiated TLS 1.3.

| Area | Evidence and remaining check |
| --- | --- |
| PostgreSQL version | The authenticated operator run confirmed hosted 17.12, UTF8 and both SQL identities `postgres`. PostgreSQL 17 supports the membership options and `MAINTAIN` privilege used by the reviewed checks. |
| Hosted Auth provider | Auth health returned HTTP `200` and advertised `v2.199.0`. This establishes the advertised version. Hosted feature flags and session behavior still need review. |
| Signing and JWKS | The HTTPS JWKS endpoint returned HTTP `200` with one public ES256 EC P-256 key. Active issuance, issuer and audience, rotation behavior, and any legacy signing modes remain unverified. |
| Email confirmation | Auth settings returned HTTP `200` with Email enabled, signup enabled and auto-confirm off. Review allowed providers and the actual delivery setup with the operator. |
| OTP and resend | The local evidence covers six digits, 600-second expiry, 60-second cooldown, purpose and replay. Confirm hosted values and delivery/rate limits in the Dashboard. A hosted live experiment needs separate approval. |
| Refresh, AMR and liveness | Locally verified. Review hosted JWT lifetime, refresh rotation and reuse window, session limits and custom access-token hooks. Signed password AMR, exact-bearer liveness after revoke, OTP isolation and refresh semantics require hosted evidence before application activation. |
| Migration execution | The operator verified `postgres` identity, public CREATE, Auth USAGE, REFERENCES on the UUID PK and CREATEROLE. Hosted role-creation hooks, resulting membership edges and full effective privilege behavior remain open. |
| Restricted roles | Supabase documents custom roles. Cluster roles, provider automation and actual role mapping are project-specific. Both migrations leave the login disabled until separately provisioned. Actual restricted TCP login and isolation checks remain pending. |
| Backup plan | The Dashboard confirms Free and shows no usable scheduled recovery point. The proposed logical backup and restore validation require separate approval. |

[Local and prior hosted evidence](local-supabase-development.md#verified-results) · [Auth settings runbook](supabase-auth-configuration.md) · [Hosted PostgreSQL roles](https://supabase.com/docs/guides/database/postgres/roles) · [PostgreSQL 17 role membership](https://www.postgresql.org/docs/17/role-membership.html)

## Step 2.3.3.10.2 operator checkpoint

Developer A completed the Dashboard steps and authenticated preflight below. Actual hosted password-origin AMR, OTP, refresh and session-liveness testing and production integration remain separate.

### Authenticated hosted findings

Developer A reported exit code `0`. The Dashboard reference matched both configured origins, and the pinned CA fingerprint matched. The direct IPv6 connection used `verify-full` and negotiated TLS 1.3. PostgreSQL reported 17.12, UTF8, database `postgres`, both SQL identities `postgres`, 60 maximum connections and three reserved connections. The former credential rejection is resolved. The earlier independent credential-free TLS and password-challenge probes are separate evidence.

The operator summary reports that the migration history relation and `public.profiles` are absent, and that no matching application roles or profile policies were reported. `postgres` has schema CREATE in `public`, USAGE in `auth` and REFERENCES on `auth.users.id`. The referenced column is UUID, NOT NULL and the validated primary key. The `public` schema is owned by `pg_database_owner`. The summary reports an enabled `ensure_rls` event trigger, one Auth user, one identity and zero Storage objects. Public application-table row counts remain unconfirmed. The subsequent dependency check added the Auth counts below.

Developer A then completed the targeted dependency check with exit code `0`, after matching both origins and the CA fingerprint and reconnecting to PostgreSQL 17.12 over direct IPv6 with `verify-full` and TLS 1.3. It checked transitive role inheritance and role assumption, effective provider privileges, the `ensure_rls` definition, Auth dependencies and default ACLs. The returned FK edges were visible to the operator but are absent from the supplied summary. Retain the sanitized relation and constraint evidence or obtain it with the count-only follow-up below. The targeted check does not need to be repeated.

1. Open [Supabase Dashboard](https://supabase.com/dashboard/projects), select the intended organization, and open `ceylon-global-ai`. Confirm the project is active on **Project Overview**. Read the reference in **Project Settings → General**. Open **Connect → Direct connection** and verify its hostname has that exact ref. Run the [PowerShell target guard](#1-guard-the-target-and-check-verified-tls) to compare the ref against both local application origins before entering a database password. Stop on a mismatch or unavailable project.
2. In the organization, open **Billing → Subscription** and record the current plan. Return to the project and open **Database → Backups**. Inspect backup availability and latest usable timestamp, access to point-in-time recovery if shown, and restore scope. Record the recovery evidence or report that recovery remains unconfirmed. Inspect controls without restoring, enabling paid features, or exporting data.
3. Review Auth using the table below. Record visible values or `not shown`. For a difference, note its impact on the approved flow and leave the setting as found. Download the **Database → Settings → SSL Configuration → Download Certificate** root CA for this project to a location outside the repository. View TLS enforcement status without changing it. [Supabase database TLS guidance](https://supabase.com/docs/guides/database/connecting-to-postgres#ssl)
4. Run the guarded direct TLS check, then the catalog SQL below and the history query if its table exists. Use the authenticated PostgreSQL version as the authoritative version. The **SQL Editor** in the verified project is an alternative for catalog views, and its connection does not establish operator TLS. A missing table or privilege error is an unresolved precondition. Share only sanitized catalog findings and status, with account data, secrets and raw setting payloads omitted.

| Dashboard navigation | Approved local comparison and impact of drift |
| --- | --- |
| **Authentication → Sign In / Providers → Email** | Email and signup enabled, **Confirm Email** on, minimum password length 12 and no mandatory composition rules. Record secure password change, leaked-password protection if shown, six-digit OTP length, expiry of 600 seconds and the minimum resend interval of 60 seconds where shown. Auto-confirm would invalidate the expected signup gate. Password or code differences affect validation and expiry UX. |
| **Authentication → Rate Limits** and **Authentication → Email → SMTP Settings** | Check resend interval if shown and distinguish it from project-wide email quotas. Record delivery mode and rate summaries without SMTP settings that contain credentials. A different quota affects hosted evidence collection and retry behavior. |
| **Project Settings → JWT Keys → JWT Signing Keys** | Inspect the current signer, key algorithm, and legacy mode status. The local strategy verifies ES256 P-256 via pinned project JWKS. A different active signer needs verifier review. |
| **Authentication → Sessions** | Compare access-token expiry to 3,600 seconds, rotation enabled and reuse interval of 10 seconds. Record any visible time-box, inactivity, or single-session limits. Session drift affects refresh and revocation assumptions. Mark controls that are absent as unconfirmed. |

[Auth Dashboard paths](supabase-auth-configuration.md#13-manual-dashboard-inspection) · [Signing keys](https://supabase.com/docs/guides/auth/signing-keys) · [Sessions](https://supabase.com/docs/guides/auth/sessions)

Dashboard verification and the explicit PostgreSQL URL need no CLI management login. If the operator needs the management inventory as independent identity evidence, run the official browser login from an interactive terminal, finish its prompts locally, and compare just the target row. The CLI stores its authentication through its normal local credential mechanism. This procedure requires no project linking. [Supabase CLI login](https://supabase.com/docs/reference/cli/supabase-login)

```powershell
npx.cmd --offline --no-install supabase@3.5.0 login
if ($LASTEXITCODE -ne 0) { throw 'Supabase CLI login did not complete' }
npx.cmd --offline --no-install supabase@3.5.0 projects list
```

### Read-only catalog SQL

Run the main block. If the history relation exists, run the second block. Use the catalog and Git inventory as preview evidence when no history relation exists. Avoid a CLI action that could initialize migration history during review.

```sql
BEGIN READ ONLY;
SET LOCAL statement_timeout = '15s';
SELECT current_database(), current_user, session_user,
       current_setting('server_version') AS postgres_version,
       current_setting('server_encoding') AS encoding,
       current_setting('max_connections') AS max_connections,
       current_setting('superuser_reserved_connections') AS reserved_connections;

SELECT to_regclass('supabase_migrations.schema_migrations') AS migration_history,
       to_regclass('public.profiles') AS profile_table,
       has_schema_privilege(current_user, 'public', 'CREATE') AS can_create_profile,
       has_schema_privilege(current_user, 'auth', 'USAGE') AS has_auth_usage,
       has_column_privilege(current_user, 'auth.users', 'id', 'REFERENCES') AS can_reference_auth_id;

SELECT n.nspname, c.relname, c.relkind, c.relowner::regrole, c.relrowsecurity,
       c.relforcerowsecurity, c.relacl
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' OR (n.nspname = 'auth' AND c.relname = 'users')
ORDER BY 1, 2;
SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS arguments,
       p.proowner::regrole, p.prosecdef, p.proacl
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' ORDER BY 1, 2;
SELECT schemaname, tablename, policyname, roles, cmd,
       qual IS NOT NULL AS has_using, with_check IS NOT NULL AS has_check
FROM pg_policies WHERE schemaname = 'public' ORDER BY tablename, policyname;
SELECT c.relname, a.attname, format_type(a.atttypid, a.atttypmod) AS type,
       a.attnotnull, a.attacl
FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid
WHERE a.attnum > 0 AND NOT a.attisdropped
  AND ((c.relnamespace = to_regnamespace('public') AND a.attacl IS NOT NULL)
       OR (c.oid = to_regclass('public.profiles'))
       OR (c.oid = to_regclass('auth.users') AND a.attname = 'id'))
ORDER BY c.relname, a.attnum;
SELECT conrelid::regclass, contype, convalidated, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conrelid = to_regclass('public.profiles')
   OR (conrelid = to_regclass('auth.users') AND contype = 'p');

SELECT nspname, nspowner::regrole, nspacl
FROM pg_namespace WHERE nspname IN ('public', 'auth', 'graphql_public', 'extensions', 'storage');
SELECT defaclrole::regrole, defaclnamespace::regnamespace, defaclobjtype, defaclacl
FROM pg_default_acl ORDER BY 1, 2, 3;
SELECT rolname, rolcanlogin, rolsuper, rolcreaterole, rolcreatedb, rolreplication,
       rolbypassrls, rolinherit, rolconnlimit FROM pg_roles ORDER BY rolname;
SELECT member::regrole, roleid::regrole, grantor::regrole, inherit_option, set_option, admin_option
FROM pg_auth_members ORDER BY 1, 2, 3;
SELECT a.rolname AS actor, t.rolname AS target,
       pg_has_role(a.oid, t.oid, 'USAGE') AS inherits,
       pg_has_role(a.oid, t.oid, 'SET') AS can_assume
FROM pg_roles a CROSS JOIN pg_roles t
WHERE a.oid <> t.oid
  AND a.rolname IN ('anon','authenticated','service_role','authenticator',
                    'cgai_profile_login','cgai_profile_runtime')
  AND (pg_has_role(a.oid,t.oid,'USAGE') OR pg_has_role(a.oid,t.oid,'SET'))
ORDER BY 1, 2;
SELECT extname, extversion, extnamespace::regnamespace FROM pg_extension ORDER BY extname;
SELECT evtname, evtevent, evtenabled, evtfoid::regprocedure, evtowner::regrole
FROM pg_event_trigger ORDER BY evtname;
ROLLBACK;
```

```sql
BEGIN READ ONLY;
SELECT version, name FROM supabase_migrations.schema_migrations ORDER BY version;
ROLLBACK;
```

Confirm no conflicting relation, type, function, policy or role names, no conflicting or divergent migration history, and a UUID primary key on `auth.users.id`. The reported table and role inventory, FK, version and encoding pass the checks above. Inspect the remaining detail for default and ambient grants, Auth schema access, provider role membership, profiles access via views or callable privileged routines, and any path that would widen the planned boundary. Review unrelated application objects and dependencies before excluding them from backup. Stop on conflict, unexpected access or insufficient catalog visibility.

## Database connection and TLS strategy

| Method | Use |
| --- | --- |
| Direct `db.<ref>.supabase.co:5432` | Preferred for migrations and persistent workers. This review saw AAAA only and successful TCP from the current Windows environment. TCP did not establish certificate trust or database authentication. Direct credentials use the exact database role name. IPv4 for the direct endpoint generally requires the add-on. |
| Shared session pooler `:5432` | Fallback if the operator or deployment network lacks IPv6. Take the exact host from **Connect → Session pooler**. The documented custom-role username is `cgai_profile_login.<ref>`. Verify the certificate chain and hostname for the pooler, the true SQL session identity, SCRAM behavior, reset and cancellation on that route. |
| Shared transaction pooler `:6543` | Deferred. A backend can change between transactions and shared transaction mode restricts prepared statements and pipelining. Transaction-local settings alone do not prove the existing Psycopg reset and physical-connection checks survive pooling. Dedicated transaction pooler availability and semantics are a separate plan-dependent assessment. |

Download the endpoint-appropriate CA certificate from the approved project's database settings. Use the DNS hostname and `sslmode=verify-full` with that CA. An HTTPS success or PostgreSQL `sslmode=require` cannot establish database hostname verification. Verify direct or pooler TLS on the intended operator and application networks, and prove invalid trust or hostname is rejected in a safe client-side test. Require the approved hosted SCRAM behavior when provisioning the login. Do not relax local-only connection guards. The existing Psycopg 3.3.9 and psycopg_pool 3.3.3 implementation was verified on local Windows. Hosted TLS configuration, Linux behavior, reset, cancellation, connection budget and PostgreSQL backend identity require specific tests. Budget peak worker connections against the login's limit of four, provider reservations, and plan or pooler limits. [Supabase connection modes and TLS](https://supabase.com/docs/guides/database/connecting-to-postgres) · [PostgreSQL certificate verification](https://www.postgresql.org/docs/17/libpq-ssl.html)

## Migration safety and recovery

| Order | Migration | Hosted checks and failure behavior |
| --- | --- | --- |
| 1 | `20261206075129_create_profiles_closed.sql` | Creates the UUID/FK-backed table, enables RLS, and removes direct table grants from PUBLIC and API roles. Requires table creation and REFERENCES authority. Uses PostgreSQL built-ins and no extension. Check privileges from hosted defaults, event triggers, and transitive roles before exposing the relation. The FK uses `ON DELETE CASCADE` for future Auth user removal. Migration creation itself changes no Auth rows. Keep CREATE, RLS and revocation together within the migration transaction. |
| 2 | `20261206131708_create_profile_runtime_roles.sql` | Fails on existing role names. One DO block creates two cluster-wide NOLOGIN roles and grants one membership with explicit `INHERIT TRUE`, `SET FALSE`, `ADMIN FALSE`. Requires `CREATEROLE` and effective membership administration. PostgreSQL can create administrative edges for a non-superuser role creator. Verify the actual hosted grantor and edge options separately. |
| 3 | `20261206143030_grant_profile_runtime_access.sql` | Requires `current_user = postgres` and a postgres-owned regular RLS table, empty policy and column ACL baselines, usable `public`, and inaccessible `auth`. The single DO block takes `ACCESS EXCLUSIVE` with a five-second lock timeout, adds two policies and six capability column grants, and asserts the ACLs. Inherited access is through the login only after provisioning. The migration contains no profile DML. |

Each migration is a separate deployment boundary. A later failure can leave earlier versions applied. Confirm per-file transactions during rehearsal, especially the CREATE/RLS/revoke sequence. If migration 1 commits and migration 2 fails, leave the RLS table closed and review the role conflict or privilege issue. If migration 2 commits and migration 3 fails, preserve the closed table and NOLOGIN roles, then review the failed assertion before resuming. If migration 3 commits and subsequent verification fails, keep the login disabled and review the forward withdrawal below. Never drop user data as routine recovery.

PostgreSQL 17.12 supports the migration syntax. Hosted `postgres` is a non-superuser with CREATEROLE, CREATEDB, REPLICATION and BYPASSRLS. The reported CREATE and REFERENCES privileges meet migration 1's prerequisites. CREATEROLE supports creating the two nonprivileged roles and administering membership as their creator in vanilla PostgreSQL. Hosted hooks and actual grants need verification. The migration creates NOLOGIN roles with `INHERIT TRUE, SET FALSE, ADMIN FALSE` on the single runtime membership. Role attributes such as BYPASSRLS do not inherit as object privileges do. A transitive SET path to a privileged role is a separate risk. [PostgreSQL CREATE ROLE](https://www.postgresql.org/docs/17/sql-createrole.html) · [Role membership](https://www.postgresql.org/docs/17/role-membership.html)

The local role graph is a comparison point. It included `supabase_privileged_role` through the provider ETL reader. On hosted, trace the actual member, grantor, inherit, set and admin options through every edge and inspect effective relation and schema privileges. Record which provider principals can bypass RLS. Require zero browser/API-role routes to the new capabilities or other privileged principals, apart from the designed authenticator switches to API roles. RLS does not substitute for grants checks on operations such as TRUNCATE and MAINTAIN.

The supplied hosted `public` ACL grants USAGE to PUBLIC, matching the local capability assumption. `postgres` table defaults give `anon`, `authenticated` and `service_role` `Dxtm` (TRUNCATE, REFERENCES, TRIGGER, MAINTAIN). The owner has `arwdDxtm`, including DELETE. Migration 1's `REVOKE ALL PRIVILEGES ON TABLE` covers DELETE, TRUNCATE, REFERENCES, TRIGGER and MAINTAIN, as well as SELECT, INSERT and UPDATE, for PUBLIC and the four named API roles. The reported API-role defaults grant no DELETE for a postgres-created table. Any direct DELETE grant to those grantees would also be revoked. The owner keeps its authority. The verification must fail if there is an additional table grantee, unexpected column grants, or another effective path.

The `supabase_admin` defaults grant the listed API roles broad table `arwdDxtm`, sequence `rwU` and function `X`. These do not apply when `current_user` is `postgres`. Executing migration 1 under a different role would change the ownership and default-grant assumptions. Neither migration creates a sequence or an application function. Review global defaults and provider-owned routines separately. The enabled `ensure_rls` trigger listens for `CREATE TABLE`, `CREATE TABLE AS` and `SELECT INTO`. Its handler `public.rls_auto_enable()` is owned by `postgres`, runs as `SECURITY DEFINER` with `search_path` fixed to `pg_catalog`, and filters to ordinary and partitioned tables created in `public`. It quotes identifiers, enables RLS and logs success or failure. The retrieved body creates no policies and issues no grants. The trigger is compatible with migration 1, which explicitly enables RLS and revokes grants in its own transaction. Verify the final flags and ACLs after application. The other reported event triggers include PostgREST DDL/drop notifications and provider extension or GraphQL hooks. Review any unexpected effect on the proposed DDL. [PostgreSQL privileges](https://www.postgresql.org/docs/17/ddl-priv.html) · [Default privilege rules](https://www.postgresql.org/docs/17/sql-alterdefaultprivileges.html)

Both `postgres` and `supabase_etl_admin` inherit and can assume `supabase_privileged_role`, with ADMIN false and `supabase_admin` as grantor. That target has no LOGIN or BYPASSRLS. Its name does not establish its effective privileges. The ETL role itself retains BYPASSRLS and inherited `pg_read_all_data`. The provider read-only role also retains those two capabilities. No reported edge leads from an API role to `supabase_privileged_role`. `authenticator` can switch to the three API roles but does not inherit them. Storage and Realtime administration have the reported provider switches into API roles, which must remain profile-denied. The reported transitive check found no API-role inheritance or SET path to `supabase_privileged_role`. That role has USAGE and no CREATE in `information_schema`, `pg_catalog` and `public`. Its schema- and table-level relation-privilege query returned no rows for the checked `public`, `auth` and `storage` relations. These results satisfy the baseline checks for this role. The probe did not cover column-only privileges or callable routines, and `profiles` does not yet exist. Preserve provider memberships and run the hosted post-migration verifier to check actual table and column grants, provider exceptions, and effective access paths on the resulting schema. Review accessible views and callable routines as part of that catalog review.

The closed verifier combines local infrastructure assertions with temporary fixtures, so it is unsuitable for this read-only hosted baseline. The original role verifier reads `pg_authid` and assumes local creator-grantor edges. The runtime verifier is designed for the provisioned LOGIN phase with the local graph. Hosted `postgres` access to each verifier's dependencies has not been proven. Prepare hosted catalog assertions for both NOLOGIN and provisioned phases using `pg_roles`, `pg_auth_members`, ACLs, policy predicates and effective paths without reading password verifiers. Exercise authenticated SCRAM, ownership, and Data API denial separately after authorization. Preserve all existing verifiers.

### Completed dependency check and post-migration operator commands

The following command records how Developer A ran the completed read-only supplement. Reuse it for a material catalog change. It reports the effective role graph, `ensure_rls` definition and tags, default ACLs including global rows, Auth foreign-key dependencies, selected exact Auth counts, and catalog row estimates. Estimates can guide follow-up but cannot prove a table empty. Use the narrower follow-up in the recovery section for the missing scope evidence. [Targeted SQL](../../supabase/verification/review_hosted_profile_dependencies.sql)

```powershell
Push-Location backend
try {
    .\.venv\Scripts\python.exe -m scripts.check_hosted_migration_preflight --checks dependencies
    "Hosted dependency check exit code: $LASTEXITCODE"
} finally {
    Pop-Location
}
```

The [hosted runtime catalog verifier](../../supabase/verification/verify_hosted_profile_runtime_access.sql) is a post-migration draft. It expects the exact grants, predicates and membership options, checks the two role states separately, and fails on unexpected paths. It uses `pg_roles`, `pg_auth_members` and object catalogs instead of reading `pg_authid` rows. The expected creator edges and infrastructure exceptions are explicit. Differences require review before updating expectations. This verifier cannot establish a working password or successful runtime authorization by itself.

```powershell
Push-Location backend
try {
    # After separately approved migrations, before credential provisioning.
    .\.venv\Scripts\python.exe -m scripts.check_hosted_migration_preflight --checks nologin
    if ($LASTEXITCODE -ne 0) { throw 'Hosted NOLOGIN catalog verification failed' }
    # Run only after the later, separately approved provisioning.
    # .\.venv\Scripts\python.exe -m scripts.check_hosted_migration_preflight --checks provisioned
} finally {
    Pop-Location
}
```

Confirm the current plan, last recoverable point, retention, restore target and who can authorize recovery. Free was previously reported, so budget for an approved export unless actual recovery availability is demonstrated. Back up schema and migration history first with only approved scope, then cover relevant application and Auth data using an approved protected recovery mechanism. Document encrypted storage, authorized access, restoration validation and acceptable recovery point/time. A regular schema-only export does not preserve Auth users or application data. Storage objects and custom-role passwords have separate recovery requirements. No backup or dump was created during this review. [Supabase backup scope and plan coverage](https://supabase.com/docs/guides/platform/backups)

The draft withdrawal removes just the runtime policies and column grants, keeping profiles, Auth identities, and RLS. Use a reviewed forward migration for recovery where possible. Preserve whatever already committed. Keep roles NOLOGIN on a partial deployment and leave credentials unprovisioned. Do not drop profiles, delete Auth users, reset the database or rewrite migration history as a routine rollback. [Forward withdrawal SQL](../architecture/profile-runtime-access-decision.md#forward-withdrawal-and-remaining-gates)

### Proposed Free Plan recovery procedure

#### Close the count-only inventory

| Inventory | Evidence |
| --- | --- |
| `auth.users`, `auth.identities` | Exact counts of one each. These are the two data archive entries. |
| Other inspected Auth relations | Exact zero, except `auth.schema_migrations`. This includes sessions, refresh tokens, MFA factors, one-time tokens and flow state. |
| Auth migration metadata | Exact 85 rows and latest version `20261116120000`. Record for compatibility. Let the restore target initialize its own provider-managed migration history. |
| Storage | Exact zero buckets and zero objects. |
| Application baseline | Candidate schemas `public` and `pgbouncer`. No reported application relations or application table triggers. `pgbouncer.get_auth` and `public.rls_auto_enable` are provider-managed. Application migration history is absent. |
| Foreign keys | All 29 reported constraints were validated. The supplied summary contains the aggregate result. The backup-window query records the individual edges and checks Auth identity parent linkage. |

Developer A reported authenticated native Windows `psql` access to PostgreSQL 17.12 over TLS 1.3 using the guarded direct `verify-full` target. The Step C run completed with `ROLLBACK` and exit code `0`. The exact results supersede catalog estimates. No additional durable row-bearing dependency is indicated by the reported inventory. The application baseline is a metadata manifest because no application objects were reported. The archive excludes both provider-managed routines and provider migration history.

Run the following PowerShell block from the repository root in the same terminal as [the credential-free check](#test-native-client-tls-without-a-password). It rechecks both configured origins and the CA fingerprint, then rebuilds the direct `verify-full` connection target. Enter the database password only at the hidden `psql` prompt. The temporary file contains only the SQL shown below and is removed after execution.

```powershell
& {
    if (Get-ChildItem Env: | Where-Object Name -Match '^(PG|SUPABASE_|SSL_CERT_|OPENSSL_)') {
        throw 'Start without connection or trust overrides'
    }
    if ($ref -cnotmatch '^[a-z0-9]{20}$') { throw 'Missing verified Step B project reference' }
    if (-not $psql -or -not (Test-Path -LiteralPath $psql -PathType Leaf)) {
        throw 'Missing verified native psql client'
    }
    $origin = "https://$ref.supabase.co"
    foreach ($entry in @('backend/.env|SUPABASE_URL', 'frontend/.env.local|NEXT_PUBLIC_SUPABASE_URL')) {
        $file, $setting = $entry.Split('|')
        $lines = @(Get-Content -LiteralPath $file -ErrorAction Stop | Where-Object { $_ -match "^\s*$setting\s*=" })
        if ($lines.Count -ne 1 -or ($lines[0] -split '=', 2)[1].Trim().Trim('"').Trim("'") -cne $origin) {
            throw 'Dashboard reference differs from configured origin'
        }
    }
    $ca = (Resolve-Path -LiteralPath 'C:\Users\3ddev\Downloads\prod-ca-2021.crt' -ErrorAction Stop).Path
    $cert = [System.Security.Cryptography.X509Certificates.X509Certificate2]::new($ca)
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try { $caHash = [BitConverter]::ToString($sha.ComputeHash($cert.RawData)).Replace('-', '') }
    finally { $sha.Dispose(); $cert.Dispose() }
    if ($caHash -cne '807025AD50D4ED219D2C9C7D299C004F824EB00CF7F65AFEF607D07B72E6CAFA') {
        throw 'CA fingerprint mismatch'
    }
    $caEncoded = [uri]::EscapeDataString($ca.Replace('\', '/'))
    $noPassfile = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString() + '.unused')
    if (Test-Path -LiteralPath $noPassfile) { throw 'Expected no passfile' }
    $passfileEncoded = [uri]::EscapeDataString($noPassfile.Replace('\', '/'))
    $target = "postgresql://postgres@db.${ref}.supabase.co:5432/postgres?sslmode=verify-full&sslrootcert=$caEncoded&sslcertmode=disable&gssencmode=disable&connect_timeout=10&passfile=$passfileEncoded&options=-c%20default_transaction_read_only%3Don"
    $runbook = Get-Content -Raw -Encoding UTF8 -LiteralPath 'docs/deployment/hosted-supabase-migration-readiness.md' -ErrorAction Stop
    $block = [regex]::Matches($runbook, '(?ms)^<!-- step-c-inventory -->\r?\n\x60{3}text\r?\n(.*?)\r?\n\x60{3}[ \t]*\r?$')
    if ($block.Count -ne 1) { throw 'Expected one Step C inventory script' }
    $sqlFile = [IO.Path]::GetTempFileName()
    try {
        [IO.File]::WriteAllText($sqlFile, $block[0].Groups[1].Value, [Text.UTF8Encoding]::new($false))
        & $psql -X -W -v ON_ERROR_STOP=1 -v VERBOSITY=sqlstate -P pager=off -d $target -f $sqlFile
        $inventoryExit = $LASTEXITCODE
    } finally {
        Remove-Item -LiteralPath $sqlFile
    }
    "Hosted dependency inventory exit code: $inventoryExit"
    if ($inventoryExit -ne 0) { throw 'Hosted dependency inventory did not complete' }
}
```

The SQL runs in one repeatable-read, read-only transaction. Exact `count(*)` results cover ordinary tables in the selected schemas, including individual partition leaves. Partitioned table definitions, views, materialized views, foreign tables and sequences are listed as metadata. `row_security = off` makes the query fail if RLS would silently filter a count. Run during a quiet window. Timeouts apply per statement.

<!-- step-c-inventory -->
```text
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '10s';
SET LOCAL lock_timeout = '2s';
SET LOCAL search_path = pg_catalog;
SET LOCAL row_security = off;
DO $guard$
BEGIN
    IF current_database() <> 'postgres' OR current_user <> 'postgres'
       OR session_user <> 'postgres' OR current_setting('transaction_read_only') <> 'on'
       OR NOT EXISTS (SELECT 1 FROM pg_stat_ssl WHERE pid = pg_backend_pid() AND ssl)
    THEN
        RAISE EXCEPTION 'Unexpected hosted inventory session';
    END IF;
END;
$guard$;

SELECT current_setting('server_version') AS postgresql_version,
       version AS tls_version,
       to_regclass('supabase_migrations.schema_migrations') IS NOT NULL AS app_history_exists
FROM pg_stat_ssl WHERE pid = pg_backend_pid();

SELECT coalesce(array_agg(nspname::text ORDER BY nspname), ARRAY[]::text[]) AS app_schemas
FROM pg_namespace
WHERE nspname !~ '^pg_' AND nspname NOT IN (
    'information_schema', 'auth', 'storage', 'extensions', 'graphql', 'graphql_public',
    'realtime', 'vault', 'net', 'cron', 'supabase_functions', 'supabase_migrations'
)
\gset
SELECT unnest(:'app_schemas'::text[]) AS candidate_application_schema;
SELECT n.nspname AS schema_name, c.relname AS relation, c.relkind AS kind,
       c.relispartition AS is_partition, c.relrowsecurity AS rls_enabled
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = ANY (:'app_schemas'::text[])
  AND c.relkind IN ('r', 'p', 'v', 'm', 'f', 'S')
ORDER BY 1, 2;
SELECT n.nspname AS schema_name, p.proname AS routine, p.prokind AS kind
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = ANY (:'app_schemas'::text[])
ORDER BY 1, 2, 3;
SELECT t.tgrelid::regclass AS relation, t.tgname AS trigger,
       t.tgfoid::regprocedure AS routine, t.tgenabled AS enabled
FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE NOT t.tgisinternal
  AND (n.nspname = 'auth' OR n.nspname = ANY (:'app_schemas'::text[]))
ORDER BY 1, 2;

WITH RECURSIVE fk AS (
    SELECT conrelid, confrelid, conname, convalidated, confdeltype
    FROM pg_constraint WHERE contype = 'f'
), edges AS (
    SELECT conrelid AS source, confrelid AS destination FROM fk
    UNION
    SELECT confrelid, conrelid FROM fk
), reachable(relation) AS (
    SELECT c.oid FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relkind IN ('r', 'p')
      AND (n.nspname = 'auth' OR n.nspname = ANY (:'app_schemas'::text[])
           OR (n.nspname = 'storage' AND c.relname IN ('buckets', 'objects')))
    UNION
    SELECT e.destination FROM reachable r JOIN edges e ON e.source = r.relation
)
SELECT f.conrelid::regclass AS dependent, f.confrelid::regclass AS referenced,
       f.conname, f.convalidated, f.confdeltype
FROM fk f JOIN reachable r ON r.relation = f.conrelid
ORDER BY 1, 2, 3;
\set inventory_fk_count :ROW_COUNT

SELECT format('SELECT %L AS relation, count(*) AS exact_rows FROM ONLY %I.%I',
              format('%I.%I', n.nspname, c.relname), n.nspname, c.relname)
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE c.relkind = 'r'
  AND (n.nspname = 'auth' OR n.nspname = ANY (:'app_schemas'::text[])
       OR (n.nspname = 'storage' AND c.relname IN ('buckets', 'objects')))
ORDER BY n.nspname, c.relname
\gexec
SELECT count(*) AS auth_schema_versions, max(version) AS latest_auth_schema_version
FROM auth.schema_migrations;
ROLLBACK;
```

Share the exit code, exact counts, relation and schema names, FK metadata and Auth schema version. The older estimates remain historical evidence. Review FK endpoints outside the counted schemas and any reported triggers, routines, views or foreign tables for logical dependencies before approving exclusions. Treat Auth schema history as compatibility evidence and let a matching Supabase Auth installation initialize its own managed schema. Review durable MFA, OAuth or SSO configuration and user-linked data if present. The plan requires fresh sign-in and fresh recovery requests after restore. Use the results to finalize the `auth.users` and `auth.identities` candidate allowlist and any additional required dependencies. Backup execution requires separate approval.

#### Recovery scope and acceptance

The recovery set consists of one data-only archive for auth.users and auth.identities, the sanitized recovery and repository manifests, an archive listing and SHA-256 checksums. The manifest records the empty application schema baseline and absent application migration history. No schema archive is needed for this baseline. A change in inventory, Auth schema version or dependency scope stops the proposed export for review. Store the recovery key separately in the approved secret store.

Provider-managed schemas, hooks, email settings, SMTP credentials, signing keys and Storage object bytes have separate recovery paths. Reconstruct settings from the reviewed manifest and secrets from the approved secret store. An Auth data export preserves rows only. It cannot establish the recoverability of the complete managed project. Retain the per-migration failure decisions and forward withdrawal above. [Supabase logical backup and restore](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore) · [PostgreSQL logical dump](https://www.postgresql.org/docs/17/app-pgdump.html)

### Native Windows backup client

The Windows host reached the direct IPv6 endpoint. The cached `public.ecr.aws/supabase/postgres:17.12.0.006` image has `pg_dump` and `pg_restore`, but its direct IPv6 probe failed with no route. It can still list archives offline. Targeted checks on the x64 Windows host found no installed native clients in PATH or the usual directories, so Developer A extracted the EDB PostgreSQL **17.12** Windows x64 binary ZIP. PostgreSQL 17 `pg_dump` supports the hosted server's major version. Keep the extracted DLL layout. No Windows service registration, `initdb`, server launch or PATH change is needed. [PostgreSQL Windows download](https://www.postgresql.org/download/windows/) · [EDB binary archives](https://www.enterprisedb.com/download-postgresql-binaries?lang=en) · [EDB SHA-256](https://get.enterprisedb.com/postgresql/postgresql-17.12-3-windows-x64-binaries.zip.sha256)

#### Download and extract the verified client archive

Download the EDB Windows x86-64 binary archive for **17.12** and save `postgresql-17.12-3-windows-x64-binaries.zip` in Downloads. Run the following from the repository root. Stop if the vendor artifact or local checksum differs. If signer verification is required, also confirm the EDB Authenticode signatures before running the clients. [EDB PostgreSQL 17.12 Windows binary ZIP](https://get.enterprisedb.com/postgresql/postgresql-17.12-3-windows-x64-binaries.zip)

The archive contains client executables in both `pgsql\bin` and `pgsql\pgAdmin 4\runtime`. Select the standard clients from `pgsql\bin`. Developer A confirmed the vendor checksum and verified that `psql`, `pg_dump` and `pg_restore` in that directory all report PostgreSQL 17.12.

```powershell
$zip = Join-Path $env:USERPROFILE 'Downloads\postgresql-17.12-3-windows-x64-binaries.zip'
$expectedZipHash = '6AE2465747D38647B156AD2465B16A3E463E88E4B22BD8E154333144C7B04EF4'
if ((Get-FileHash -Algorithm SHA256 -LiteralPath $zip -ErrorAction Stop).Hash -cne $expectedZipHash) {
    throw 'EDB archive checksum mismatch'
}
$toolsDir = Join-Path $env:LOCALAPPDATA 'CeylonGlobalAI\pgsql-tools-17.12-3'
if (Test-Path -LiteralPath $toolsDir) { throw 'Use a fresh extraction directory' }
Expand-Archive -LiteralPath $zip -DestinationPath $toolsDir -ErrorAction Stop
$bin = Join-Path $toolsDir 'pgsql\bin'
$psql = Join-Path $bin 'psql.exe'
$pgDump = Join-Path $bin 'pg_dump.exe'
$pgRestore = Join-Path $bin 'pg_restore.exe'
foreach ($client in @($psql, $pgDump, $pgRestore)) {
    if (-not (Test-Path -LiteralPath $client -PathType Leaf)) { throw 'Expected client is missing' }
    $version = & $client --version
    if ($LASTEXITCODE -ne 0 -or $version -notmatch '\(PostgreSQL\) 17\.12(?:\s|$)') {
        throw 'Expected PostgreSQL 17.12 Windows client'
    }
    $version
}
```

#### Test native client TLS without a password

Developer A ran this probe from the extracted Windows `psql` 17.12 and reported `Native PostgreSQL 17.12 psql reached the password challenge with verified TLS (exit 2).` This is the expected credential-free result after the project and CA guards passed. It establishes direct native reachability and certificate-chain and hostname verification with `verify-full`. Developer A later completed the [authenticated native inventory](#close-the-count-only-inventory) with exit code `0`. The earlier authenticated Psycopg run is separate evidence. Hosted migration, backup execution and restore validation are deferred.

Use the same terminal from the repository root. This native `psql` probe disables GSS encryption and implicit client certificates, uses the pinned CA and exact hostname, and supplies neither a password nor a password file with credentials. Expect the server to reach the password challenge after certificate-chain and hostname verification. The expected native `psql` exit code is `2`. The probe runs no SQL. Any other outcome requires investigation before backup. [PostgreSQL connection settings](https://www.postgresql.org/docs/17/libpq-connect.html) · [psql exit status](https://www.postgresql.org/docs/17/app-psql.html#APP-PSQL-EXIT-STATUS)

```powershell
if (Get-ChildItem Env: | Where-Object Name -Match '^(PG|SUPABASE_|SSL_CERT_|OPENSSL_)') {
    throw 'Start a terminal without connection or trust overrides'
}
$ref = Read-Host 'Dashboard project reference for ceylon-global-ai'
if ($ref -cnotmatch '^[a-z0-9]{20}$') { throw 'Invalid hosted ref' }
$origin = "https://$ref.supabase.co"
foreach ($entry in @('backend/.env|SUPABASE_URL', 'frontend/.env.local|NEXT_PUBLIC_SUPABASE_URL')) {
    $file, $setting = $entry.Split('|')
    $lines = @(Get-Content -LiteralPath $file -ErrorAction Stop | Where-Object { $_ -match "^\s*$setting\s*=" })
    if ($lines.Count -ne 1 -or ($lines[0] -split '=', 2)[1].Trim().Trim('"').Trim("'") -cne $origin) {
        throw 'Dashboard reference differs from configured origin'
    }
}
$ca = (Resolve-Path -LiteralPath 'C:\Users\3ddev\Downloads\prod-ca-2021.crt' -ErrorAction Stop).Path
$caCert = [System.Security.Cryptography.X509Certificates.X509Certificate2]::new($ca)
$sha = [System.Security.Cryptography.SHA256]::Create()
try { $caHash = [BitConverter]::ToString($sha.ComputeHash($caCert.RawData)).Replace('-', '') }
finally { $sha.Dispose(); $caCert.Dispose() }
if ($caHash -cne '807025AD50D4ED219D2C9C7D299C004F824EB00CF7F65AFEF607D07B72E6CAFA') {
    throw 'CA fingerprint mismatch'
}
$caEncoded = [uri]::EscapeDataString($ca.Replace('\', '/'))
$unusedPassfile = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString() + '.unused')
$passfileEncoded = [uri]::EscapeDataString($unusedPassfile.Replace('\', '/'))
$target = "postgresql://postgres@db.${ref}.supabase.co:5432/postgres?sslmode=verify-full&sslrootcert=$caEncoded&sslcertmode=disable&gssencmode=disable&connect_timeout=10&passfile=$passfileEncoded&options=-c%20default_transaction_read_only%3Don"
if (Test-Path -LiteralPath $unusedPassfile) { throw 'Expected no passfile' }
$probeOutput = & $psql -X -w -d $target -c '\q' 2>&1
$probeExit = $LASTEXITCODE
if ($probeExit -ne 2 -or ($probeOutput -join "`n") -notmatch 'fe_sendauth: no password supplied') {
    throw 'Native verify-full TLS probe did not reach the expected password challenge'
}
"Native PostgreSQL 17.12 psql reached the password challenge with verified TLS (exit $probeExit)."
```

#### Verify the Windows backup destination

**Destination blocker.** Developer A checked the proposed `C:` destination in Administrator PowerShell and reported `VolumeStatus = FullyDecrypted`, `ProtectionStatus = Off`, and `EncryptionPercentage = 0`. The folder on `C:` fails the encryption check. Destination verification and backup execution remain pending.

Choose an existing private directory on a local fixed NTFS drive outside Git, shared folders and cloud sync. Run in a PowerShell session authorized to read BitLocker status. Review the reported permissions locally. The allowed principals are the operator, SYSTEM and local Administrators. Confirm that the device administrators are authorized recovery administrators. The proposed free-space floor is 1 GiB for this two-row archive and its manifests. [Microsoft BitLocker status reference](https://learn.microsoft.com/en-us/powershell/module/bitlocker/get-bitlockervolume)

```powershell
function Confirm-BackupDirectory([string]$path) {
    $item = Get-Item -LiteralPath $path -Force -ErrorAction Stop
    if (-not ($item -is [IO.DirectoryInfo]) -or $item.FullName -notmatch '^[A-Za-z]:\\') {
        throw 'Use a local drive directory'
    }
    for ($ancestor = $item; $null -ne $ancestor; $ancestor = $ancestor.Parent) {
        if ($ancestor.Attributes -band [IO.FileAttributes]::ReparsePoint) {
            throw 'Backup path must not traverse a reparse point'
        }
    }
    $repo = git rev-parse --show-toplevel
    if ($LASTEXITCODE -ne 0) { throw 'Run from the repository root' }
    $repo = [IO.Path]::GetFullPath($repo).TrimEnd('\')
    $directory = $item.FullName.TrimEnd('\')
    if ($directory -ieq $repo -or $directory.StartsWith("$repo\", [StringComparison]::OrdinalIgnoreCase)) {
        throw 'Backup directory must be outside Git'
    }
    $drive = [IO.DriveInfo]::new($item.Root.FullName)
    if ($drive.DriveType -ne 'Fixed' -or $drive.DriveFormat -ne 'NTFS' -or $drive.AvailableFreeSpace -lt 1GB) {
        throw 'Use a fixed NTFS volume with at least 1 GiB free'
    }
    $volume = Get-BitLockerVolume -MountPoint ($item.Root.Name.TrimEnd('\')) -ErrorAction Stop
    if ($volume.VolumeStatus -ne 'FullyEncrypted' -or $volume.ProtectionStatus -ne 'On' -or $volume.EncryptionPercentage -ne 100) {
        throw 'Active BitLocker protection could not be verified'
    }
    $sidType = [System.Security.Principal.SecurityIdentifier]
    $allowed = @([System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value, 'S-1-5-18', 'S-1-5-32-544')
    $acl = Get-Acl -LiteralPath $item.FullName -ErrorAction Stop
    if ($acl.GetOwner($sidType).Value -notin $allowed) { throw 'Unexpected directory owner' }
    $rules = @($acl.GetAccessRules($true, $true, $sidType))
    if ($rules | Where-Object { $_.AccessControlType -eq 'Allow' -and $_.IdentityReference.Value -notin $allowed }) {
        throw 'Unexpected principal in destination ACL'
    }
    $volume | Select-Object MountPoint, VolumeStatus, ProtectionStatus, EncryptionPercentage | Out-Host
    "Available bytes: $($drive.AvailableFreeSpace)" | Out-Host
    $rules | Select-Object IdentityReference, FileSystemRights, AccessControlType, IsInherited | Out-Host
    $item.FullName
}
$backupRoot = Confirm-BackupDirectory (Read-Host 'Existing private encrypted backup directory')
```

#### Proposed alternative · BitLocker-encrypted data VHDX

Windows 11 Enterprise includes BitLocker and Disk Management. Microsoft supports BitLocker on data-volume VHDs, including the password-protector path without TPM. Disk Management can create and attach a `.vhdx` as a data disk without installing Hyper-V or a separate encryption tool. This proposal uses a data disk with its own NTFS volume and drive letter. Local device policy may restrict data-drive passwords, recovery key storage or mounting. Confirm the available options in the approved setup and stop if policy prevents them. No changes to the device policy or `C:` encryption are part of this proposal. [Windows BitLocker support](https://learn.microsoft.com/en-us/windows/security/operating-system-security/data-protection/bitlocker/index) · [BitLocker on virtual disks](https://learn.microsoft.com/en-us/windows/security/operating-system-security/data-protection/bitlocker/faq) · [Windows virtual disk management](https://learn.microsoft.com/en-us/windows-server/storage/disk-management/manage-virtual-hard-disks)

If separately approved, prepare the empty destination in this order.

1. In Administrator Disk Management, select **Action → Create VHD**. Place the image in a private local folder outside Git, cloud sync and shared directories. Choose **VHDX**, **Fixed size**, and **4 GiB**. Identify the new virtual disk by its size and backing file before initializing it. Initialize only that disk as GPT, create one simple NTFS volume and assign an unused drive letter and a recognizable label, such as `CGAI-RECOVERY`.
2. In **Control Panel → BitLocker Drive Encryption**, turn on BitLocker for the new data volume only. Use a unique, strong unlock password if permitted by device policy. Keep automatic unlock off. Where the wizard offers a choice, select encryption of the entire virtual volume and wait for completion. Keep the 48-digit recovery password in the approved separate secret store or approved offline custody. Keep it off `C:`, out of the VHDX and away from any copy of the image. Record the recovery key ID and custodian separately from the secret. Verify normal unlock and an approved recovery unlock with the empty volume before relying on it. [Microsoft recovery planning](https://learn.microsoft.com/en-us/windows/security/information-protection/bitlocker/bitlocker-recovery-guide-plan)
3. Review both access boundaries. Restrict the host folder and VHDX file ACLs, and the NTFS backup directory inside the attached volume, to the operator, SYSTEM and authorized recovery administrators. Confirm the host image file and mounted contents are outside sync and sharing tools. Confirm host free space separately. The verifier's 1 GiB threshold applies to the mounted volume. Use the backup directory inside the mounted drive as its input.
4. On subsequent use, attach the known VHDX through Disk Management, verify which drive letter belongs to it, and unlock it interactively. The read-only PowerShell below maps the image to its disk and partitions and reports BitLocker status. Expect an attached image, the intended drive letter, a fixed NTFS volume, `FullyEncrypted`, `On`, `100`, `Unlocked` and automatic unlock disabled. Run the existing directory verifier each time. Windows drive type must be verified on the mounted volume. The VHDX allocation choice alone does not establish it. If the verifier rejects the volume, stop for review.
5. After authorized use, close programs using the mounted drive and move terminal working directories off it. Lock only that confirmed data volume with `manage-bde -lock <drive>:` or the available Windows UI, then detach the image in Disk Management. Avoid forcing dismount while files are open. Confirm the image reports `Attached = False` and the mapped volume is gone. Keep the image detached when idle. [Disk image mapping](https://learn.microsoft.com/powershell/module/storage/get-diskimage) · [BitLocker volume lock](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/manage-bde-lock)

```powershell
$imagePath = (Resolve-Path -LiteralPath (Read-Host 'Approved VHDX path') -ErrorAction Stop).Path
$image = Get-DiskImage -ImagePath $imagePath -ErrorAction Stop
$image | Select-Object Attached, ImagePath
if (-not $image.Attached) { throw 'The approved image is detached' }
$disk = $image | Get-Disk -ErrorAction Stop
$partitions = @($disk | Get-Partition -ErrorAction Stop | Where-Object DriveLetter)
if ($partitions.Count -ne 1) { throw 'Expected one mapped VHDX data volume' }
$mount = '{0}:' -f $partitions[0].DriveLetter
$volume = Get-Volume -DriveLetter $partitions[0].DriveLetter -ErrorAction Stop
$volume | Select-Object DriveLetter, FileSystemLabel, DriveType, FileSystem, SizeRemaining
Get-BitLockerVolume -MountPoint $mount -ErrorAction Stop |
    Select-Object MountPoint, VolumeStatus, ProtectionStatus, EncryptionPercentage, LockStatus, AutoUnlockEnabled
```

Plan for about **4 GiB allocated on the host** for one fixed image, plus overhead. Allow at least **5–6 GiB host free space** before creation, and about **4 GiB more** for each full image copy. The backup directory still requires at least **1 GiB free inside** the mounted volume. Budget **15–30 minutes** for creation, encryption and an empty unlock/detach check on a healthy SSD. These are planning estimates. Local policy, storage speed and recovery key escrow can extend the work.

The encrypted VHDX protects data inside it when locked or detached. The unencrypted host still exposes the image filename and filesystem metadata, and may retain plaintext through paging, crash dumps, or applications writing outside the mounted volume. Write sensitive output directly to the verified mounted path. An unlocked volume remains accessible to permitted processes, administrators and malware running with sufficient privileges. Host ACLs also matter because a user with host access could delete or replace the image. An image on `C:` alone shares the laptop's disk-failure and loss risk. A second detached encrypted copy on a separately approved device addresses a different failure mode.

Full-drive BitLocker protects the operating-system volume at rest, including ordinary host-side files and spill locations. It covers more of this workstation, requires separate approval and may involve device-management and recovery planning. A dedicated VHDX limits the change to the backup volume and lets the operator keep that volume independently locked between uses. Both approaches have an unlocked-state exposure. The VHDX is the proposed narrow, built-in option for this backup. The workstation-wide protection decision remains separate. [Windows BitLocker overview](https://learn.microsoft.com/en-us/windows/security/operating-system-security/data-protection/bitlocker/index)

#### Backup commands for separate approval

Use two PowerShell windows at the repository root. In each window, set the client paths with the block below, then run the [native TLS guard](#test-native-client-tls-without-a-password) and the destination check above. Require the expected password challenge. Proceed only after separate approval of the project, allowlist, destination and quiet window. Both database connections use the same PostgreSQL snapshot, so the baseline check and dump see the same data. [PostgreSQL synchronized snapshots](https://www.postgresql.org/docs/17/app-pgdump.html)

```powershell
$bin = Join-Path $env:LOCALAPPDATA 'CeylonGlobalAI\pgsql-tools-17.12-3\pgsql\bin'
$psql = Join-Path $bin 'psql.exe'
$pgDump = Join-Path $bin 'pg_dump.exe'
$pgRestore = Join-Path $bin 'pg_restore.exe'
foreach ($client in $psql, $pgDump, $pgRestore) {
    if (-not (Test-Path -LiteralPath $client -PathType Leaf)) { throw 'Expected client is missing' }
    $version = & $client --version
    if ($LASTEXITCODE -ne 0 -or $version -notmatch '\(PostgreSQL\) 17\.12(?:\s|$)') {
        throw 'Expected PostgreSQL 17.12 Windows client'
    }
}
```

**Window 1 · Baseline and snapshot.** The following runs the Step C inventory, rechecks the approved baseline and writes sanitized metadata to a new backup directory. The temporary file contains SQL only. The UTC timestamp and GUID create a unique run directory. The database password is entered at the hidden prompt. Leave the resulting `psql` session open until Window 2 finishes.

```powershell
& {
    if ((Read-Host 'Confirm separate approval and quiet window. Type APPROVED-BACKUP') -cne 'APPROVED-BACKUP') {
        throw 'Backup not approved'
    }
    $runId = [DateTime]::UtcNow.ToString('yyyyMMddTHHmmssZ') + '-' + [guid]::NewGuid().ToString('N')
    $backupDir = (New-Item -Path (Join-Path $backupRoot $runId) -ItemType Directory -ErrorAction Stop).FullName
    $backupDir = Confirm-BackupDirectory $backupDir
    if (Get-ChildItem -LiteralPath $backupDir -Force) { throw 'Backup directory is not empty' }
    $manifest = Join-Path $backupDir 'recovery-manifest.txt'
    $runbook = Get-Content -Raw -Encoding UTF8 -LiteralPath 'docs/deployment/hosted-supabase-migration-readiness.md' -ErrorAction Stop
    $parts = foreach ($marker in 'step-c-inventory', 'backup-snapshot-guard') {
        $matchesFound = [regex]::Matches($runbook, "(?ms)^<!-- $marker -->\r?\n\x60{3}text\r?\n(.*?)\r?\n\x60{3}[ \t]*\r?$")
        if ($matchesFound.Count -ne 1) { throw 'Expected one reviewed SQL block per marker' }
        $matchesFound[0].Groups[1].Value
    }
    if ($parts[0] -notmatch 'ROLLBACK;\s*$') { throw 'Expected Step C rollback' }
    $sqlFile = [IO.Path]::GetTempFileName()
    try {
        $sql = ($parts[0] -replace 'ROLLBACK;\s*$', '') + [Environment]::NewLine + $parts[1]
        [IO.File]::WriteAllText($sqlFile, $sql, [Text.UTF8Encoding]::new($false))
        "Run directory: $runId"
        & $psql -X -W -v ON_ERROR_STOP=1 -v VERBOSITY=sqlstate -P pager=off -d $target -o $manifest -f $sqlFile -f -
        $baselineExit = $LASTEXITCODE
    } finally {
        Remove-Item -LiteralPath $sqlFile
    }
    "Baseline psql exit code: $baselineExit"
    if ($baselineExit -ne 0) { throw 'Baseline verification failed' }
}
```

Proceed to Window 2 only after the snapshot identifier appears. Once Window 2 has finished, type `ROLLBACK;`, then `\q` in Window 1. On failure, close the snapshot the same way and keep any partial output private. The SQL below is consumed by the Window 1 command.

<!-- backup-snapshot-guard -->
```text
DO $guard$
DECLARE
    rel record;
    actual bigint;
    expected bigint;
BEGIN
    IF current_setting('server_version_num') <> '170012'
       OR to_regclass('supabase_migrations.schema_migrations') IS NOT NULL
       OR to_regclass('auth.users') IS NULL
       OR to_regclass('auth.identities') IS NULL
       OR to_regclass('storage.buckets') IS NULL
       OR to_regclass('storage.objects') IS NULL
       OR (SELECT max(version) FROM auth.schema_migrations) IS DISTINCT FROM '20261116120000'
    THEN
        RAISE EXCEPTION 'Hosted version or relation baseline changed';
    END IF;
    FOR rel IN
        SELECT n.nspname, c.relname, c.relkind, c.relispartition
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE (n.nspname = 'auth' AND c.relkind IN ('r', 'p', 'f', 'm'))
           OR (n.nspname = 'storage' AND c.relname IN ('buckets', 'objects'))
    LOOP
        IF rel.relkind <> 'r' OR rel.relispartition THEN
            RAISE EXCEPTION 'Unexpected relation kind in backup inventory';
        END IF;
        expected := CASE
            WHEN rel.nspname = 'auth' AND rel.relname IN ('users', 'identities') THEN 1
            WHEN rel.nspname = 'auth' AND rel.relname = 'schema_migrations' THEN 85
            ELSE 0
        END;
        EXECUTE format('SELECT count(*) FROM ONLY %I.%I', rel.nspname, rel.relname) INTO actual;
        IF actual <> expected THEN RAISE EXCEPTION 'Hosted row-count baseline changed'; END IF;
    END LOOP;
    IF EXISTS (
        SELECT 1 FROM auth.identities i
        WHERE NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = i.user_id)
    ) OR NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE contype = 'f' AND convalidated
          AND conrelid = 'auth.identities'::regclass AND confrelid = 'auth.users'::regclass
          AND conkey = ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid = conrelid AND attname = 'user_id')]
          AND confkey = ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid = confrelid AND attname = 'id')]
    ) THEN
        RAISE EXCEPTION 'Auth identity parent baseline changed';
    END IF;
END;
$guard$;

SELECT (
    :'app_schemas'::text[] = ARRAY['pgbouncer', 'public']
    AND :'inventory_fk_count'::int = 29
    AND NOT EXISTS (
        SELECT 1 FROM pg_constraint k
        JOIN pg_class child ON child.oid = k.conrelid
        JOIN pg_namespace child_schema ON child_schema.oid = child.relnamespace
        JOIN pg_class parent ON parent.oid = k.confrelid
        JOIN pg_namespace parent_schema ON parent_schema.oid = parent.relnamespace
        WHERE k.contype = 'f' AND NOT k.convalidated
          AND (child_schema.nspname IN ('auth', 'storage') OR parent_schema.nspname IN ('auth', 'storage'))
    )
    AND NOT EXISTS (
        SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = ANY (:'app_schemas'::text[]) AND c.relkind IN ('r', 'p', 'v', 'm', 'f', 'S')
    )
    AND (SELECT array_agg(format('%s.%s', n.nspname, p.proname) ORDER BY n.nspname, p.proname)
         FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = ANY (:'app_schemas'::text[]))
        = ARRAY['pgbouncer.get_auth', 'public.rls_auto_enable']
) IS TRUE AS app_baseline_ok
\gset
\if :app_baseline_ok
\else
DO $$ BEGIN RAISE EXCEPTION 'Application schema baseline changed'; END; $$;
\endif

SELECT now() AT TIME ZONE 'UTC' AS snapshot_utc, current_setting('server_version') AS source_version,
       'auth.users, auth.identities' AS archive_allowlist;
SELECT nspname, nspowner::regrole AS owner, nspacl
FROM pg_namespace WHERE nspname IN ('auth', 'public', 'pgbouncer');
SELECT oid::regclass AS relation, relowner::regrole AS owner, relacl, relrowsecurity
FROM pg_class WHERE oid IN ('auth.users'::regclass, 'auth.identities'::regclass);
SELECT attrelid::regclass AS relation, attname, attacl
FROM pg_attribute WHERE attrelid IN ('auth.users'::regclass, 'auth.identities'::regclass)
  AND attnum > 0 AND NOT attisdropped AND attacl IS NOT NULL;
SELECT attrelid::regclass AS relation, attname, format_type(atttypid, atttypmod) AS data_type,
       attnotnull, attidentity, attgenerated
FROM pg_attribute WHERE attrelid IN ('auth.users'::regclass, 'auth.identities'::regclass)
  AND attnum > 0 AND NOT attisdropped ORDER BY attrelid, attnum;
SELECT rolname, rolcanlogin, rolinherit, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb, rolreplication
FROM pg_roles ORDER BY rolname;
SELECT member::regrole AS member, roleid::regrole AS role, grantor::regrole AS grantor,
       inherit_option, set_option, admin_option
FROM pg_auth_members ORDER BY 1, 2, 3;
SELECT defaclrole::regrole AS creator, defaclnamespace::regnamespace AS schema,
       defaclobjtype, defaclacl
FROM pg_default_acl WHERE defaclnamespace IN (0, 'public'::regnamespace, 'auth'::regnamespace);

SELECT pg_export_snapshot() AS backup_snapshot
\gset
\o
\echo Baseline and manifest queries passed. Keep this session open.
\echo Backup snapshot :backup_snapshot
```

**Window 2 · Scoped export and archive verification.** Wait for Window 1 to print `Backup snapshot`. Enter the run directory name and snapshot identifier printed in Window 1. The identifier carries no credentials and is valid only while that transaction remains open. Enter the database password only at the hidden `pg_dump` prompt.

```powershell
& {
    $runId = Read-Host 'Run directory name from Window 1'
    $snapshot = Read-Host 'Backup snapshot identifier from Window 1'
    if ($runId -cnotmatch '^\d{8}T\d{6}Z-[0-9a-f]{32}$' -or $snapshot -cnotmatch '^[0-9A-Fa-f]+-[0-9A-Fa-f]+-[0-9]+$') {
        throw 'Unexpected run directory or snapshot identifier'
    }
    $backupDir = Confirm-BackupDirectory (Join-Path $backupRoot $runId)
    $manifest = Join-Path $backupDir 'recovery-manifest.txt'
    $files = @(Get-ChildItem -LiteralPath $backupDir -Force)
    if ($files.Count -ne 1 -or $files[0].Name -cne 'recovery-manifest.txt' -or
        $files[0].PSIsContainer -or ($files[0].Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw 'Expected only the new baseline manifest'
    }
    $archive = Join-Path $backupDir 'auth-users-and-identities.dump'
    $list = "$archive.list"
    $hashFile = Join-Path $backupDir 'SHA256SUMS.txt'
    $gitManifest = Join-Path $backupDir 'repository-manifest.txt'

    $dumpArgs = @('-W', '--strict-names', '--data-only', '--no-large-objects',
        '--table=auth.users', '--table=auth.identities', "--snapshot=$snapshot",
        '--lock-wait-timeout=5s', '--format=custom', "--file=$archive", "--dbname=$target")
    New-Item -Path $archive -ItemType File -ErrorAction Stop | Out-Null
    & $pgDump @dumpArgs
    $dumpExit = $LASTEXITCODE
    "pg_dump exit code: $dumpExit"
    if ($dumpExit -ne 0) { throw 'Scoped Auth archive failed' }

    & $pgRestore --list --file=$list $archive
    $listExit = $LASTEXITCODE
    "pg_restore listing exit code: $listExit"
    if ($listExit -ne 0) { throw 'Archive listing failed' }

    $entries = @(Get-Content -LiteralPath $list -ErrorAction Stop | Where-Object { $_ -match '^\d+;' })
    $tables = @($entries | ForEach-Object {
        if ($_ -match '^\d+;\s+\d+\s+\d+\s+TABLE DATA auth (users|identities)\s+\S+$') { $Matches[1] }
        elseif ($_ -notmatch '^\d+;\s+0\s+0\s+(ENCODING|STDSTRINGS|SEARCHPATH)\s+-\s+\1\s*$') {
            throw 'Unexpected archive entry'
        }
    } | Sort-Object)
    if (($tables -join ',') -cne 'identities,users') { throw 'Archive allowlist mismatch' }

    $head = git rev-parse HEAD
    if ($LASTEXITCODE -ne 0) { throw 'Could not identify repository baseline' }
    $record = @("Git HEAD: $head", "Hosted reference: $ref", (& $pgDump --version), (& $pgRestore --version))
    $record += Get-ChildItem -LiteralPath supabase/migrations -Filter '*.sql' -File | Sort-Object Name | ForEach-Object {
        '{0}  {1}' -f (Get-FileHash -Algorithm SHA256 -LiteralPath $_.FullName -ErrorAction Stop).Hash, $_.Name
    }
    New-Item -Path $gitManifest -ItemType File -ErrorAction Stop | Out-Null
    Set-Content -LiteralPath $gitManifest -Value $record -Encoding ASCII -ErrorAction Stop
    New-Item -Path $hashFile -ItemType File -ErrorAction Stop | Out-Null
    $checksums = foreach ($file in $archive, $list, $manifest, $gitManifest) {
        '{0}  {1}' -f (Get-FileHash -Algorithm SHA256 -LiteralPath $file -ErrorAction Stop).Hash, (Split-Path -Leaf $file)
    }
    Set-Content -LiteralPath $hashFile -Value $checksums -Encoding ASCII -ErrorAction Stop
    'Archive scope and checksums recorded. Close the snapshot in Window 1.'
}
```

Require both tool exit codes and Window 1's final exit code to be `0`. Keep all artifacts on the encrypted volume. For an approved retry, use a fresh run directory. Archive listing verifies the table of contents. Isolated restoration verifies whether the stored data can actually be loaded. [PostgreSQL archive listing and restore](https://www.postgresql.org/docs/17/app-pgrestore.html)

#### Isolated restore validation for separate approval

1. Provision a disposable Supabase-compatible stack on a separate Docker project with a fresh volume, separate secrets and unpublished database ports. Use an isolated network with egress blocked before loading any data. Disable SMTP delivery, Auth hooks, webhooks, jobs and external integrations. Keep a synthetic-only initial rehearsal. Verify the exact restore target by container identity, fresh volume identity and SQL database identity before opening any archive. Keep the hosted database and the current local development stack outside this procedure.
2. Initialize the provider schemas using a compatible PostgreSQL 17 and Auth build. Verify the staging database has Auth migration count `85` and latest version `20261116120000`, matching table shape, validated FKs, and empty `auth.users` and `auth.identities`. Compare source and target schema metadata and inspect enabled triggers before proceeding. Capture target provider routine, table and ACL fingerprints for comparison. A version or schema mismatch stops the drill. Preserve the target's Auth migration history and managed definitions.
3. Compare every SHA-256 in `SHA256SUMS.txt` against its file and verify the archive TOC again. Prepare a private TOC list containing only `TABLE DATA auth users` followed by `TABLE DATA auth identities`. Using an independently verified isolated target connection, the restore invocation is `pg_restore --data-only --exit-on-error --single-transaction --use-list=<reviewed-list> --dbname=<isolated-target> <archive>`. Keep constraints and triggers enabled. Do not supply a production target, replay role/grant manifests or restore provider objects. A drill using the actual Auth data requires additional approval beyond synthetic rehearsal.
4. Require restore exit `0`. Check exact counts of one user and one identity for the actual-data drill, zero orphan identities, a validated `auth.identities.user_id → auth.users.id` FK, and unchanged Auth schema history and provider object fingerprints. Confirm the expected outbound isolation is still in force. Use aggregate results in the drill report. Remove the disposable stack and its volumes after approved validation, and retain archive artifacts only for the approved period in encrypted, access-restricted storage. Record ownership, retention expiry and secure disposal.

The archive preserves the selected rows from both Auth tables, including sensitive identity data and any stored password verifier. The separate manifest preserves the empty application baseline, pending repository migrations, source Auth schema compatibility and role/ACL metadata. It has no managed-project restore point, provider settings or secrets, signing keys, Storage object bytes, or session and OTP state. Rebuild provider configuration from approved metadata and secret storage, and require fresh sign-in or recovery after a restore. See the per-migration failure and forward-withdrawal plan above. [Supabase logical backup and restore](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)

## Guarded terminal sequence

### 1. Guard the target and check verified TLS

Use the existing Psycopg 3.3.9 installation from the repository root. This command checks the Dashboard ref against both local origins, checks the CA fingerprint and rejects ambient `PG*` options before asking for the password. One explicit read-only direct connection then checks TLS, SQL identity, PostgreSQL version, catalog, history and count-only backup inventory. It stops on a connection or catalog failure. Review the results for conflicts before preview. [Preflight utility](../../backend/scripts/check_hosted_migration_preflight.py)

```powershell
Set-Location 'C:\Users\3ddev\onnxenv\Desktop\Ceylon-Global-AI'
Push-Location backend
try {
    .\.venv\Scripts\python.exe -m scripts.check_hosted_migration_preflight
    $preflightExit = $LASTEXITCODE
    "Hosted read-only preflight exit code: $preflightExit"
} finally {
    Pop-Location
}
```

At the prompts enter the Dashboard reference, `C:\Users\3ddev\Downloads\prod-ca-2021.crt`, and `ceylon-global-ai` only after confirming the direct host in the Dashboard. Use the existing administrative database password at the hidden prompt. A successful exit establishes TLS and query execution. Human review still determines whether the catalog and recovery evidence meet the migration requirements. On certificate failure or unavailable direct IPv6, stop before considering a separately reviewed pooler path.

#### Direct connection diagnostics

Developer A's first authenticated attempt exited `1` after the origin and CA fingerprint checks. The original message grouped transport, TLS and login failures together. Developer A confirmed direct IPv6 TCP reachability on port 5432 using `Test-NetConnection`. An independent credential-free PostgreSQL SSL negotiation then verified the chain against the pinned CA and the exact hostname over TLS 1.3. A separate no-password Psycopg probe using `verify-full` reached the server's password challenge without issuing SQL. Windows Python 3.10.6 loaded Psycopg 3.3.9 with binary libpq 18.4. No PostgreSQL, Supabase or OpenSSL environment overrides were observed in that diagnostic process.

The preflight disables implicit client-certificate use to avoid relying on a default libpq client certificate. Server chain and hostname checks remain mandatory. Startup errors use SQLSTATE when available and known diagnostic phrases otherwise. Developer A resolved the credential rejection and subsequently completed authenticated SQL with exit code `0`. Keep any future diagnostics sanitized. [PostgreSQL TLS negotiation](https://www.postgresql.org/docs/17/protocol-flow.html#PROTOCOL-FLOW-SSL) · [Psycopg error information](https://www.psycopg.org/psycopg3/docs/api/errors.html)

The [native Windows client probe](#test-native-client-tls-without-a-password) established verified TLS through the password challenge. The completed Psycopg runs separately established authenticated hosted database access. Developer A then completed the [read-only inventory](#close-the-count-only-inventory) using native `psql` against the same verified direct target.

### 2. Preview only

The operator reported absent history. The safe preview for that state is the verified read-only history result plus the guarded local inventory below. It issues no hosted command and creates no hosted metadata. CLI 3.5.0 documents `db push --dry-run`, but the exact absent-history initialization behavior was not established. Keep it unexecuted in this review. Rehearse that path off-target or obtain separate authorization if a metadata change is needed. Stop if the next read-only inspection shows an existing history version or incompatible catalogs. [Supabase CLI v3 target syntax](https://supabase.com/docs/guides/local-development/cli/migrating-to-v3) · [CLI preview flags](https://supabase.com/docs/reference/cli/supabase-db-remote)

```powershell
$expected = @(
    '20261206075129_create_profiles_closed.sql'
    '20261206131708_create_profile_runtime_roles.sql'
    '20261206143030_grant_profile_runtime_access.sql'
)
$actual = @(Get-ChildItem -LiteralPath supabase/migrations -File -Filter '*.sql' |
    Sort-Object Name | Select-Object -ExpandProperty Name)
if (($actual -join ',') -cne ($expected -join ',')) { throw 'Unexpected migration inventory' }
git diff --quiet 99601e8 -- supabase/migrations supabase/verification
if ($LASTEXITCODE -ne 0) { throw 'Migration or verifier differs from reviewed baseline' }
$actual
```

Require the pending list to match the approved order exactly. For later deployment planning, the proposed apply command is `npx.cmd --offline --no-install supabase@3.5.0 db push --workdir . "--remote=$target" --skip-vault`. It belongs to the separately approved deployment step. Verify runner TLS and identity in an isolated rehearsal, keep the password out of command arguments, and review the CLI prompt for the expected migration-only actions.

### 3. Post-migration and restricted login gates

Immediately after application, rerun the catalog review against the same approved target. The history must show all three approved versions. Check the table, FK, RLS and exact policy bodies, grants and unexpected role or routine paths. Confirm both new roles are still NOLOGIN. Inspect effective privileges for the API roles and restricted principals, including inheritance and grant options, and verify direct Data API denial using separately approved hosted inputs. The local verifiers document the expected boundary and require an independently reviewed hosted equivalent for the applicable phase.

For a separately approved credential provisioning operation, connect to the same verified administrative target with `psql -X -W -v ON_ERROR_STOP=1 -d $target`. Review hosted password encryption, audit behavior and role privileges before using the hidden `\password cgai_profile_login` prompt and enabling only that role. The local privileged socket provisioning procedure requires provider privileges that may be unavailable on hosted. Before activation, use the configured custom-role path to verify TLS, actual SCRAM authentication, current/session user, denied role assumption, own and cross-user RLS, rollback and pool reuse. Use only separately approved hosted synthetic fixtures. Keep backend and browser application activation gated on hosted provider compatibility and production admission.

## Review disposition

Authenticated project identity, TLS, PostgreSQL version, absent history and baseline FK prerequisites passed. The targeted hosted role, ACL and event-trigger review satisfies the observed baseline. The hosted runtime verifier is prepared for the resulting schema. Steps A, B and C passed. The proposed archive scope is `auth.users` and `auth.identities` data only. Destination verification, separate approval, the guarded backup-window baseline check and isolated recovery validation still gate deployment. Treat server-side SSL enforcement being off as a production release finding. Hosted restricted-login authentication, Linux compatibility, FastAPI and Next.js integration, and hosted Auth behavior remain separate release checks. No observed evidence requires editing the migration chain. [Consolidated security evidence](../architecture/authentication-security-verification.md)

## Phase 13.3 full-chain rollout

The current release plan covers fourteen versions through `20261210110000`. The earlier [authenticated project inventory](#authenticated-hosted-findings) recorded Tokyo, Free, PostgreSQL 17.12, one user, one identity, zero Storage objects, and no reported profile relation or migration ledger. These are historical operator findings. Preserve that account as genuine hosted data with unknown demo authorization. Confirm the current baseline in the actual migration window before relying on it. A difference in counts, roles, Auth dependencies, migration versions, Storage or application rows requires review and may change recovery scope.

### Inventory and recovery prerequisites

1. Separately authorize the operator's read-only inventory. Confirm organization, exact project ref and production database against both application origins and the Dashboard. Use the existing target guard, `verify-full`, an endpoint-appropriate CA, a short read-only transaction and a restricted output destination. Inventory actual Postgres/extension versions and schema, roles and transitive membership options, provider triggers and default ACLs, migration ledger versions, Auth/user/identity/session/recovery counts and FK validation, application schema/table counts, exposed Data API schemas, policies and buckets with object counts. Inspect settings, recovery availability, TLS enforcement, network rules, signing algorithms and Auth limits using the Dashboard. Omit row identifiers, email addresses, tokens, secrets and definitions containing private values from shared reports.
2. Compare every ledger version with the Git-reviewed chain below, check schema drift directly, and record SHA-256 per source migration from the approved revision. Investigate gaps, collisions, unexpected roles, manual objects and applied SQL differences before moving ahead. The earlier preflight utility and guarded preview list cover a three-version baseline. Use the full table below as the expected order and review the exact pinned CLI plan on an isolated target before any hosted dry-run. Use a verified project-specific session/direct connection and an operator-only credential path. Keep passwords out of arguments and saved terminal history. Avoid schema-history repairs as a substitute for matching DDL. [Supabase CLI migration commands](https://supabase.com/docs/reference/cli/supabase-migration-list)
3. Before DDL, agree a maintenance window, write freeze, acceptable rollback data loss (RPO) and outage (RTO), backup scope, approver, retention and disposal date. If the prior inventory holds, the narrow Auth dump and catalog manifest in this runbook are the scope to review. If application data or objects exist, separately approve capture of affected data, relevant Auth and FK rows, schema/ledger, grants and object bytes with integrity manifests. Capture provider configuration and signing/SMTP recovery references through restricted operator records. Keep encryption keys outside the archive. Database backups alone exclude Storage object bytes and cannot recover custom-role passwords. Define which session data can be restored and plan fresh sign-in if session state is outside scope. [Supabase backups](https://supabase.com/docs/guides/platform/backups)
4. Use the approved encrypted destination, least-privilege file ACLs, independently controlled recovery keys, redacted command output and an encrypted second copy only if its location and access are approved. Prefer the already described native client and verified recovery destination. Validate schema/ledger and restore with fictional data in an isolated Supabase-compatible stack, no outbound email, jobs or webhooks. A drill using a real archive needs separate approval. Record restoration time, expected Auth/foreign-key counts, restricted grants and object-byte checks if in scope. Free has no evidenced usable managed restore point in this project. Even if Pro is separately approved, verify available retention and migration-window coverage before substituting a managed backup.

### Migration order and dependencies

Each row identifies the exact migration version in [supabase/migrations](../../supabase/migrations). Rehearse on a disposable target with equivalent provider prerequisites. Check transaction boundaries in the pinned runner and reconcile the ledger after each committed version. Historical SQL remains byte-for-byte intact.

| Version | Creates or changes | Preconditions and checks |
| --- | --- | --- |
| `20261206075129` | Closed `public.profiles`, RLS and revoked API-role access | `auth.users` UUID PK, REFERENCES permission and expected table owner. Existing Auth users remain present without automatic profile inserts. |
| `20261206131708` | `cgai_profile_login` and `cgai_profile_runtime` | Role names absent. Both start NOLOGIN. Verify inherit-only runtime edge with SET and ADMIN false, and inspect creator/provider edges. |
| `20261206143030` | Profile owner-bound policies and minimal columns | Profiles and role graph from prior two files. Requires `postgres`, expected RLS/ACL baseline, `public` usage and closed Auth access. Observe lock timeout and post-DDL ACL assertions. |
| `20261207185000` | Owner-scoped `business_profiles` | Profiles and restricted runtime role. Check FK, owner/uniqueness, column allowlists and protected onboarding transition. |
| `20261208100000` | Products, image reservations and lifecycle | Business profile and runtime role. Check owner-scoped joins, expected grants, image/object mapping and private bucket readiness as its own step. |
| `20261208120000` | Portfolio drafts, product selections and image pointers | Product, image, business and owner relationships. Verify composite FKs, draft visibility and product/archive lifecycle triggers. |
| `20261208140000` | Approved editions and asset mappings, publication roles and withdrawal hooks | Private portfolios/products/images. This migration defines `cgai_publication_login` as LOGIN without provisioning a password. Check verifier state, effective membership options, read-only session defaults and exact public projection grants before provisioning. Verify draft and unauthorized media remain private. |
| `20261208160000` | Private `evidence` schema, source registry, ingestion, market and knowledge tables, views and capability roles | Role/schema creation authority. Check registry seed scope and dataset authorization independently. Keep Data API and ordinary runtime roles outside the raw schema. |
| `20261209130000` | Trade indicator amount precision/scale | Evidence foundation. Record row counts/nulls and exact decimal values before and after type change if rows exist. |
| `20261209160000` | `extensions.vector`, evidence embedding rights/profiles, bounded search and guarded vectors | Evidence schema and `extensions` available. Confirm enabled `vector` is installed in `extensions` even if it already exists. Verify vector operators/functions, model/version/dimension matching and function privileges. |
| `20261209173000` | Owner-bound AI analyses and state transitions | Assets, products, businesses and runtime role. Check lifecycle restrictions and current revision/image associations with execution still disabled. |
| `20261210100000` | Frozen CLIP profile, paired 512-dimensional vectors and current-vector view | AI analyses and pgvector extension. Verify profile metadata, constraints, trigger and security-invoker view. Existing profile definition supplies metadata, not vector data. |
| `20261210100500` | Runtime extension-schema usage | Existing pgvector schema and runtime role. Verify the narrow USAGE grant and review effective function privileges. |
| `20261210110000` | Separate market reader and security-barrier observation projection | Evidence foundation and the current evidence/permission relations. Starts NOLOGIN. Verify absence of private raw evidence or product-data grants and preserve observed/fictional classification. |

### Activation, acceptance and rollback

- Apply the approved forward chain with the reviewed migration identity during the write freeze. Stop on a ledger, privilege, extension or schema mismatch and keep application connections closed. Check named roles, ownership, column/table/schema/function ACLs, RLS flags and policy predicates, FK validation, constraints and version count. Use [hosted profile verifier](../../supabase/verification/verify_hosted_profile_runtime_access.sql) and adapt the broader [catalog verifiers](../../supabase/verification) to hosted provider privileges before execution. Testing privileges as `postgres` does not establish runtime permissions.
- Separately approve SCRAM provisioning. Use distinct profile, publication, market and retrieval credentials with their existing least-privilege capabilities. Scope `cgai_retrieval_login` to the approved evidence reader and `cgai_ingestion_login` to the writer only if each is needed. Neither operational login is created by the historical chain. Verify actual login/session identity, role graph, default read-only where applicable, transaction-local owner scope, cancellation/reset, and denial of unrelated columns, writes and role/data paths. For the session pooler, prove these properties on the real hostname and port before activation. Test app/data-API roles and two synthetic owners under the intended runtime. [Restricted access design](../architecture/restricted-database-access-decision.md)
- Configure `product-images` separately from SQL, private with `image/webp` and a 2 MiB stored-object limit. Check bucket-scoped policy and the owner-scoped server authorization for each object access. Exercise approved normalized uploads, unauthenticated list/read/write denial, second-owner denial and exact edition/asset delivery and revocation using separately authorized fictional uploads. Restore object bytes through the Storage API under an approved credential scope. Preserve exact object digests and DB mapping. [Product and portfolio storage boundary](../architecture/product-portfolio-architecture.md#private-media-and-storage)
- Separate the existing genuine hosted Auth data from any newly enrolled owner accounts, source-authorized evidence with edition/license/revision and ingestion manifest, and labeled fictional competition fixtures. Use clean synthetic identities and original fictional assets in an isolated rehearsal. Import only source-authorized evidence after checking scope, rights, units and provenance. No wholesale transfer of local identities, products, research data, objects or vectors belongs in the standard rollout. Preserve E5 384-dimensional and CLIP 512-dimensional lanes and require exact model revision, preprocessing, normalized vector shape and rights checks before any authorized rebuild. Compare Auth counts and FK integrity from before/after and reconcile any legitimate changes.
- If a migration stops mid-chain, inventory the committed prefix and resume only after an approved fix that matches the ledger. Keep unprovisioned capabilities closed. Prefer a reviewed forward correction to restore safe policy/grant behavior while preserving records. If integrity cannot be repaired, isolate traffic and execute the approved restore to a verified target at the agreed RPO. Reconcile subsequent writes, restore object bytes/settings separately, review credential exposure and recheck TLS, Auth, synthetic owner isolation, published/withdrawn behavior and scope before opening traffic. Historical migration files and the ledger remain recovery evidence.
