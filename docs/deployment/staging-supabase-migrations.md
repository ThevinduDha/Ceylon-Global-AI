# Singapore staging Supabase migration runbook

This procedure is for **Ceylon Global AI → ceylon-global-ai-staging** in **Southeast Asia (Singapore)**, Free plan, Nano compute, ref `xxclfpqjyhyocwzxswtt`. The operator reported an empty application migration ledger and a successful PostgreSQL 17.12 preflight. The client-to-pooler leg passed `verify-full` and PostgreSQL reported the backend leg unencrypted. The Git baseline before the compatibility corrections is `db2a5fe582a56c0d402622329b1745c1f3b126a8` on `feature/premium-marketplace-checkout`.

The owner approved this empty Singapore project as the first controlled managed migration target, including pgvector, the reviewed default ACL changes and all 24 migrations. The existing isolated local replay is the preparation evidence. The Tokyo project and existing local Supabase stack are outside this procedure.

## Managed execution record

On 2026-12-18 the managed runner connected to `aws-1-ap-southeast-1.pooler.supabase.com:5432` with the project-specific username. The empty-target preflight and both TLS legs passed. Pgvector in `extensions`, the reviewed postgres default ACL changes and all 24 migrations committed successfully, with the exact version ledger and essential application catalog assertions passing. No migration failed.

Seven unique restricted role passwords were then provisioned using SCRAM verifiers. Each role authenticated through the session pooler with its expected SQL identity, restricted role attributes, SCRAM and both TLS legs. The six core logins and the dedicated sandbox payment login passed. Generated secrets are stored locally in `.env.staging-runtime.dpapi`, encrypted for the owner's Windows account and excluded from Git.

A rollback-only transaction on Singapore used five synthetic Auth identities and their actor assignments to exercise the actual restricted SQL roles. Both Artisans could see only their own profile, both Buyers could see only their own saved item, the Operator could read marketplace monitoring, cross-role guards denied mismatched actors and actor lookup returned only the bound subject. All synthetic rows and temporary role grants were rolled back. Hosted Auth, Storage and application-level checkout and isolation remain part of acceptance.

## 1. Verify the local inventory

Run each block in order from an interactive PowerShell terminal at the repository root. The commands in this section never connect to Supabase.

```powershell
git branch --show-current
git rev-parse HEAD
git diff --exit-code db2a5fe582a56c0d402622329b1745c1f3b126a8 -- supabase/migrations `
    ':(exclude)supabase/migrations/20261217140000_create_actor_access.sql' `
    ':(exclude)supabase/migrations/20261217150000_create_buyer_gallery.sql' `
    ':(exclude)supabase/migrations/20261217151000_create_operator_evidence_projection.sql'
if ($LASTEXITCODE -ne 0) { throw 'Unexpected changes outside the three reviewed compatibility migrations.' }
$CgaiMigrations = @(Get-ChildItem -LiteralPath .\supabase\migrations -File -Filter '*.sql' | Sort-Object Name)
if ($CgaiMigrations.Count -ne 24) { throw 'Expected exactly 24 SQL migrations.' }
$CgaiMigrations | Select-Object -ExpandProperty Name

```

Compare the filenames against section 3. Use a native PostgreSQL client bundle with `psql.exe`, `pg_dump.exe` and `pg_restore.exe`, from a verified distribution. Use libpq 17 or later for the preflight, and match or exceed the target server major for dump and restore. The local migration diff verifies the inventory.

## 2. Dashboard confirmation and read-only preflight

### Owner dashboard changes for the Singapore project

1. In [Settings / General](https://supabase.com/dashboard/project/xxclfpqjyhyocwzxswtt/settings/general), confirm project name, ref, Singapore region and Free plan. Confirm no application migrations, Auth users or Storage objects. Use the **Connect / Session pooler** details, port 5432, username `postgres.xxclfpqjyhyocwzxswtt`. Direct connection is also supported with the exact `db.xxclfpqjyhyocwzxswtt.supabase.co` host and `postgres` username. Download the endpoint-appropriate CA certificate.
2. In **Database / Settings / SSL Configuration**, enable **Enforce SSL on incoming connections** and allow the restart to finish. The managed runner checks both TLS legs and uses `verify-full`. [Pooler TLS](https://supabase.com/kb/troubleshooting/pg_stat_ssl-shows-ssl-false-when-connecting-via-the-connection-pooler-59edc3)
3. In **Integrations / Data API**, disable automatic API grants and the unused Data API. Keep automatic RLS enabled for public tables and application schemas private. Auth and Storage use their own HTTP services. [Data API security](https://supabase.com/docs/guides/api/securing-your-api)
4. Run the managed runner's read-only gate from section 4. It requires the verified endpoint, the two TLS legs, PostgreSQL 17+, an empty application catalog, Auth and Storage, and the essential Auth and role creation privileges. The existing [catalog inventory SQL](staging-preflight.sql) is available if this gate finds an unexpected state. The run installs pgvector in `extensions` and applies the approved [postgres default ACL hardening](../../supabase/verification/harden_staging_postgres_defaults.sql). If managed extension installation is denied, stop and enable `vector` through the Singapore Dashboard before proceeding. The hardening applies to future postgres-created objects in `public` and preserves provider-owned defaults and existing objects.

## 3. Ordered SQL plan

Execute each immutable migration once through the reviewed runner and reconcile the committed ledger prefix before retrying any interruption. Migration names in this table are the version plus the suffix shown.

| # | Version and suffix | Main acceptance check |
| --- | --- | --- |
| 1 | `20261206075129_create_profiles_closed.sql` | Auth UUID FK, closed profile table, RLS and revoked API roles. |
| 2 | `20261206131708_create_profile_runtime_roles.sql` | Both roles start NOLOGIN; inherit-only capability edge, SET/ADMIN false. |
| 3 | `20261206143030_grant_profile_runtime_access.sql` | Owner, exact ACL and owner-bound SELECT/INSERT policies. |
| 4 | `20261207185000_create_business_profiles.sql` | Owner scope, narrow columns, one business per owner and revision trigger. |
| 5 | `20261208100000_create_products.sql` | Product and image RLS, reservations, lifecycle and private-object references. |
| 6 | `20261208120000_create_private_portfolios.sql` | Owner drafts, composite FKs and archive/image retirement triggers. |
| 7 | `20261208140000_create_portfolio_publications.sql` | Publication role, read-only projections, exact-edition assets and revocation. |
| 8 | `20261208160000_create_evidence_foundation.sql` | Private evidence, minimal writer/reader grants and source registry seeds. |
| 9 | `20261209130000_expand_trade_indicator_scale.sql` | Preserve decimal values and expected precision/constraint. |
| 10 | `20261209160000_create_knowledge_vector_retrieval.sql` | `extensions.vector`, eligible evidence, bounded search and embedding policies. |
| 11 | `20261209173000_create_product_ai_analyses.sql` | Owner analysis grants and permitted lifecycle transitions. |
| 12 | `20261210100000_create_product_embeddings.sql` | Frozen 512-dimensional profile, bound embeddings and enabled RLS where specified. |
| 13 | `20261210100500_grant_product_embedding_vector_usage.sql` | Narrow extension schema usage grant. |
| 14 | `20261210110000_create_market_evidence_reader.sql` | Market reader NOLOGIN; security-barrier projection and no raw evidence. |
| 15 | `20261213120000_project_approved_market_offers.sql` | Preserve reader grant and observed/fictional classification in the updated projection. |
| 16 | `20261214120000_create_regulatory_rule_grants.sql` | Separate read and maintenance capabilities, RLS and eligibility. |
| 17 | `20261215140000_create_consultation_history.sql` | Private owner-bound history and intended transaction behavior. |
| 18 | `20261215160000_add_portfolio_contact.sql` | Owner contact permissions and withdrawal of obsolete contact projection. |
| 19 | `20261215180000_add_portfolio_discovery.sql` | Discoverability defaults, restricted visibility and published directory index. |
| 20 | `20261217140000_create_actor_access.sql` | Both Auth triggers, FORCE RLS, private Boolean Auth proof and temporary function-owner provisioning. No Auth policy or runtime Auth column grants. |
| 21 | `20261217141000_prepare_reviewed_artisan_backfill.sql` | Closed backfill helpers. Leave them uncalled for a fresh database. |
| 22 | `20261217150000_create_buyer_gallery.sql` | Actor-bound favorites and gallery projection. Verify withdrawal, cross-Buyer denial and removal of temporary guard-owner privileges. |
| 23 | `20261217151000_create_operator_evidence_projection.sql` | Restricted aggregates and no raw evidence grants. The migration temporarily inherits the guard owner's privileges to grant execute, then removes that edge. |
| 24 | `20261218100000_create_sandbox_marketplace.sql` | Approved offers, private orders, restricted monitoring and denied payment callback privileges for application roles. |

## 4. Controlled Singapore migration and recovery

Use the approved Singapore endpoint only. The isolated local PostgreSQL replay already applied all 24 migrations and tested transaction rollback. Use the repository's [managed runner](../../backend/scripts/apply_singapore_staging.py), which follows its per-version transaction pattern. The migration body and ledger entry commit together, including the two explicitly wrapped migrations. The `supabase_migrations.schema_migrations` ledger retains the original version IDs. The three reviewed compatibility files keep their existing version IDs for the empty target.

1. Confirm the Singapore Dashboard identity and complete the SSL and Data API settings in section 2. Confirm the database, Auth, Storage and application ledger are empty. Use the endpoint CA and exact pooler hostname copied from that Dashboard. Keep application traffic closed.
2. From `backend/`, run the read-only gate using the verified host and absolute CA path. Password entry is hidden and no local environment file is loaded.

```powershell
.\.venv314\Scripts\python.exe -m scripts.apply_singapore_staging --host '<verified Singapore session pooler hostname>' --ca '<absolute verified CA path>'
```

3. Require the successful empty-target, identity and TLS result and the 24 ordered filenames. Run the same command with `--apply`. The runner repeats the gate on its live connection, installs vector in `extensions`, applies the reviewed default ACL SQL and creates the ledger before replaying the 24 migrations in order. It stops at the first error and prints only the migration stage and database error summary. Retain the output privately. Require the exact full migration ledger and the application RLS, actor and payment privilege assertions.
4. Run the remaining essential functional checks with the restricted logins. Provision synthetic Artisan, second Artisan, Buyer, second Buyer and Operator users during the protected deployment's test window. Follow the [hosted acceptance checklist](../../DEPLOYMENT_GUIDE.md#5-acceptance-before-sharing). Verify actual login, protected writes, cross-actor denial, private Storage access, publication withdrawal, marketplace order isolation and unauthorized payment callback denial.

### Recovery for this empty staging database

- Record the preflight results and the 24 local migration versions before applying. Keep the approved migration files in Git and record the final commit SHA. The database has no application or Auth records to recover before the first migration. Keep the Tokyo and local databases and their credentials outside the recovery procedure.
- If installation or ACL preparation fails, stop and inspect the exact SQL error and current extension, ACL and ledger state. If a migration fails, its transaction and ledger entry roll back together. Inspect the last committed version and the object catalog through the verified endpoint. Do not reset or blindly rerun the runner. Its empty-target guard deliberately refuses databases with a committed prefix.
- Resolve the failure with a reviewed forward correction. Reconcile the committed prefix and catalog against the versioned SQL before preparing a narrowly scoped continuation from the next pending migration. A destructive rebuild of Singapore requires explicit owner approval. Preserve the ledger and capture diagnostics before any rebuild. Never reset Tokyo or the local stack.
- If a rebuild is explicitly authorized while staging still contains only disposable synthetic data, reconstruct the Singapore project settings, pgvector, ACLs, migrations, restricted login credentials and private Storage bucket from this runbook. Re-enroll fictional accounts and rotate secrets as needed. Verify the new target identity before reconnecting services. Free-plan backup availability is limited. Once persistent data exists, capture a secured logical backup and separate private Storage objects and verify the recovery procedure before destructive changes. [Supabase backups](https://supabase.com/docs/guides/platform/backups)

## 5. Runtime credentials and ownership

The migrations define the role permissions. Preserve exact ACLs and memberships. Authenticate applications only with the six core logins below and the optional dedicated sandbox payment login. An administrative `postgres` password, migration principal, capability or definer-owner role never belongs in Render.

| Render variable | SQL login | Intended database boundary |
| --- | --- | --- |
| `CEYLON_PROFILE_DB_PASSWORD` | `cgai_profile_login` | Enable LOGIN after assigning a password. Inherits `cgai_profile_runtime` with SET/ADMIN false. Owner-scoped profiles, business, catalog, private portfolio, history and permitted Artisan marketplace functions. |
| `CEYLON_PUBLICATION_DB_PASSWORD` | `cgai_publication_login` | Inherits `cgai_publication_reader`. Read-only published projection, discovery, asset mapping and public offers. |
| `CEYLON_ACTOR_LOOKUP_DB_PASSWORD` | `cgai_actor_lookup_login` | Scoped SELECT of the actor identity, role, state and revision. |
| `CEYLON_ACTOR_ENROL_DB_PASSWORD` | `cgai_actor_enrol_login` | Execute only the scoped enrolment reservation/finalization routines. |
| `CEYLON_BUYER_DB_PASSWORD` | `cgai_buyer_login` | Gallery projection, owner-scoped saved items and permitted Buyer order functions. |
| `CEYLON_OPERATOR_DB_PASSWORD` | `cgai_operator_login` | Classified aggregate evidence and marketplace monitoring. |

`cgai_market_reader` starts NOLOGIN and can be approved separately for `CEYLON_MARKET_DB_PASSWORD`. `cgai_retrieval_login` is not created by the 24 migrations. If separately approved, provision it with only the approved `cgai_evidence_reader` capability, database CONNECT and its approved membership constraints before setting `CEYLON_RETRIEVAL_DB_PASSWORD`. Keep both optional variables unset for initial rehearsal unless explicitly in scope.

Keep `cgai_profile_runtime`, `cgai_publication_reader`, `cgai_evidence_writer`, `cgai_evidence_reader`, `cgai_regulatory_reader`, `cgai_regulatory_grant_admin`, `cgai_actor_enrol_owner`, `cgai_actor_bind_owner`, `cgai_actor_guard_owner`, `cgai_actor_maintenance_owner` and `cgai_actor_maintenance` as NOLOGIN capability/definer roles. Use a separately reviewed administrative membership path for maintenance. The chain creates `cgai_payment_login` for the sandbox handling contract but supplies no password. Provision it with a unique password only when PayHere sandbox credentials and the HTTPS callback are ready. Keep live payment credentials out of staging. Neither `cgai_ingestion_login` nor privileged provider credentials are staging application SQL logins.

The initial runtime logins are already provisioned. For future approved credential rotation, open a new verified session from PowerShell using the same Dashboard hostname and CA. Use the installed native PostgreSQL client. Enter the password at its hidden prompt.

```powershell
$CgaiDbHost = '<verified Singapore session pooler hostname>'
$CgaiCa = '<absolute verified CA path with forward slashes>'
$CgaiDsn = "host=$CgaiDbHost port=5432 dbname=postgres user=postgres.xxclfpqjyhyocwzxswtt sslmode=verify-full sslrootcert='$CgaiCa' sslcertmode=disable gssencmode=disable passfile=NUL connect_timeout=10"
& 'C:/Program Files/PostgreSQL/17/bin/psql.exe' -X -W -v ON_ERROR_STOP=1 -d $CgaiDsn
```

Check identity, backend TLS and `SHOW password_encryption;` in that session and require SCRAM. At the interactive `psql` prompt, run each approved command separately using a unique password supplied by your password manager. The new logins that start with LOGIN have no password from the migration. Exit with `\q`.

```text
\password cgai_profile_login
ALTER ROLE cgai_profile_login LOGIN;
\password cgai_publication_login
\password cgai_actor_lookup_login
\password cgai_actor_enrol_login
\password cgai_buyer_login
\password cgai_operator_login
\q
```

For sandbox checkout also run `\password cgai_payment_login` and supply its separate password as `CEYLON_PAYMENT_DB_PASSWORD`. Store only the approved role-specific passwords in the Render environment. Prefer the verified session pooler with `<role>.<ref>` and `verify-full`. Execute the existing runtime probe from the intended network after provisioning and use staged fictional tests to prove role identity, least privilege, RLS isolation, clean pooling, private Storage and email. [Runtime verification and service settings](../../DEPLOYMENT_GUIDE.md#2-render)

## Preparation verification

- The isolated PostgreSQL 17.12 run applied all 24 migrations as a non-superuser `postgres` with CREATEROLE and BYPASSRLS. An isolated administrator preinstalled pgvector. Injected failures in versions 17, 18, 20 and 22 rolled back the ledger entry and DDL. Each replay succeeded from the preceding committed prefix.
- Catalog checks covered the 19 explicitly RLS-enabled tables, three FORCE RLS actor tables, fixed definer search paths, API denies, six restricted TLS/SCRAM logins and removal of temporary owner and schema privileges. The Auth-owned table retained its original policy boundary. Signup triggers stripped the marker, unconfirmed enrollment was denied, and direct signup did not assign an actor. Storage accepted a private object with a service JWT and denied direct reads by the anonymous and Buyer clients. These tests ran without PostgREST, with synthetic transactions and no managed gateway.
- Pytest passed 1,701 tests in the current deployment tree, with one existing Starlette deprecation warning. Previous Vitest verification passed 341 tests. Ruff, frontend lint and type checking, and the staging production build passed. Browser results were 129 passed, 24 failed and 33 skipped for public tests, and 21 passed and six failed for actor tests. The same known failures remained. The theme assertion failed on tablet this time rather than mobile.
- PowerShell syntax and all 24 migration filenames were verified. The read-only preflight SQL ran against the isolated catalog. Cloud verification still needs both TLS legs, the managed migration role's Auth column access and ownership behavior, and the controlled Singapore migration result. Fixture signup uses automatic email confirmation. Real email delivery, hosted recovery and API gateway behavior remain hosted acceptance items.
