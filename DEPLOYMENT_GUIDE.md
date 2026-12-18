# Lotus Bloom staging deployment

Use a public-link Vercel Preview, one Render API service and a dedicated Supabase Cloud project with fictional data. The owner approved Singapore staging project `xxclfpqjyhyocwzxswtt` as the managed migration target. Use only Free hosting. Private workspace access requires application authentication and actor authorization. Request approval before committing or pushing further deployment changes. The existing local database and existing hosted development project are outside this rollout.

## 1. Supabase Cloud

1. The owner reports the dedicated `ceylon-global-ai-staging` project is healthy in Singapore on the Free plan. Independently match the Dashboard project identity before connecting, using the [Singapore staging runbook](docs/deployment/staging-supabase-migrations.md). In **Settings → API Keys**, obtain the modern publishable key and a dedicated server-only secret key for Storage when provisioning is approved. Give the secret only to the Render service. The hosted project reference must be identical in all three services.
2. Open **Connect → Session pooler** and copy the exact host from the IPv4 connection details. Use port `5432`, database `postgres` and the username form `<role>.<project-ref>`. Under **Database → Settings → SSL Configuration** download the appropriate CA certificate and enforce SSL after verifying compatibility. Confirm the pooler certificate chain and hostname using `verify-full` from the intended runtime. Direct IPv6 is an option only after equivalent checks. The restricted connection depends on session state and cannot use transaction pooling. [Supabase database connections](https://supabase.com/docs/guides/database/connecting-to-postgres) · [SSL enforcement](https://supabase.com/docs/guides/platform/ssl-enforcement)
3. Follow the [owner's Singapore dashboard steps](docs/deployment/staging-supabase-migrations.md#owner-dashboard-changes-for-the-singapore-project) to enforce TLS on both connection legs and disable the unused Data API while keeping automatic table exposure off. Rerun the read-only preflight to confirm Auth permissions, extensions, the ledger, role graph, Auth and Storage counts, RLS and default grants. The [complete 24-migration order](docs/deployment/staging-supabase-migrations.md#3-ordered-sql-plan) ends at `20261218100000_create_sandbox_marketplace.sql`. The controlled migration runner provisions pgvector and applies the reviewed ACL hardening before the migration chain.
4. Follow the [controlled Singapore migration and recovery procedure](docs/deployment/staging-supabase-migrations.md#4-controlled-singapore-migration-and-recovery). The owner approved direct staging execution after the existing local rehearsal. Require a successful empty-target gate and stop on any failure.
5. Follow the [staging role and credential procedure](docs/deployment/staging-supabase-migrations.md#5-runtime-credentials-and-ownership) after approval. Keep private schemas out of **Integrations → Data API → Exposed schemas**. Verify denial for both ordinary Auth tokens and anonymous clients even if `public` remains exposed.
6. In **Storage → New bucket**, name the bucket `product-images`, leave **Public bucket** off, set maximum object size to 2 MiB and restrict MIME types to `image/webp`. Inspect **Storage → Policies** for overlapping grants, including policies for any authenticated user. Browser clients need zero direct object access in this bucket. The API authorizes private reads, exact-edition published reads and writes using the database before using the server-only Storage secret. Check anonymous and second-owner list/read/write denials, exact published asset reads and withdrawal. Keep object backups separate from the database snapshot. [Supabase Storage buckets](https://supabase.com/docs/guides/storage/buckets/fundamentals)

### Auth and fictional test accounts

1. In **Authentication → URL Configuration** set **Site URL** to the exact protected Preview alias, for example `https://<protected-preview>.vercel.app`. Keep the redirect allowlist empty for these code-only flows. The same-origin `POST /auth/callback` receives codes from application forms. The app has no provider GET callback. Keep localhost and wildcard redirects out of the staging project.
2. In **Authentication → Sign In / Providers → Email**, enable Email and **Confirm email**. Keep anonymous and unused providers and manual linking disabled. Adopt the approved [password and OTP settings](docs/deployment/supabase-auth-configuration.md), including six digits, 600-second expiration and at least 60 seconds between resends. In **Authentication → Emails → Templates**, use `{{ .Token }}` for **Confirm signup** and **Reset password**. For convenience, use ordinary links to the exact staging `/verify-email` and `/reset-password` pages with codes kept out of URLs.
3. Start with Supabase's built-in SMTP for the university demonstration using only authorized organization-member inboxes. Its current limit is two emails per hour across the project. Schedule the synthetic enrollments accordingly. If additional inboxes or faster delivery are required, configure a free custom SMTP account with an authorized sender. Keep email confirmation and the existing OTP safeguards enabled. [Auth SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
4. Allow new users to sign up during the authorized test window. Register separate Artisan and Buyer identities through `/register/artisan` and `/register/buyer`, complete OTP verification in the same browser and sign in again by password. Create two Artisan and two Buyer fixtures for isolation. Use fictional names and business details and deliver OTP only to team-controlled addresses. Closing **Allow new users to sign up** after the window limits further enrollment. The Supabase Auth endpoint is internet-reachable while signups are enabled, so verify that a direct provider signup can never acquire application actor access.
5. Provision Operator explicitly. Create its dedicated Auth identity with **Authentication → Users → Add user** and confirm control of the inbox before using its verified UUID. As the reviewed maintenance principal, execute `SELECT app_access.assign_reviewed_actor('<verified-operator-uuid>'::uuid, 'operator', 'trusted_provision');` on the verified Cloud target and require `true`. Set a unique password using the approved recovery flow and sign in afresh. Keep the maintenance principal off both applications. Local demo switching, local fixtures and shared passwords stay disabled.
6. Complete Artisan onboarding with fictional business details and create licensed/fictional textiles and images through the app. Publish only the approved fictional edition and approve a bounded offer. Keep fixture IDs and provenance in the owner’s private rollout record. Use optional market or trade evidence only after explicit rights and provenance review, with fictional observations labeled in UI and reports.

### Temporary password-only MVP registration

The signup mode defaults to email OTP. For the protected Singapore demonstration, the optional `CEYLON_STAGING_PASSWORD_SIGNUP=true` setting on both Render and the selected Vercel Preview permits Artisan and Buyer enrollment using a fresh password session. Operator enrollment remains an administrative operation. Migration `20261218110000_add_staging_password_enrolment.sql` records the unverified registration proof separately from OTP signup, and the app explicitly identifies the demonstration account's unverified email ownership.

Before activating this mode, obtain approval to apply the new forward-only migration to the existing Singapore ledger, commit/push the reviewed revision and redeploy both services. In the Singapore Dashboard only, turn off **Authentication / Email provider / Confirm email**, then set the flag on Render and the feature-branch Vercel Preview and deploy the reviewed code. Supabase implicitly confirms email addresses when confirmation is disabled. The application records `signup_password_unverified` for these actor enrollments. Keep email/password validation, existing provider rate limits, and the recovery OTP template and settings enabled. [Supabase Auth configuration](https://supabase.com/docs/guides/auth/general-configuration)

Only fictional test registrations and authorized team users should use this mode. Existing confirmed accounts keep their existing login behavior. To restore OTP signup, enable Confirm email and disable the flag on both services, then redeploy. Password-only accounts retain their initial unverified enrollment provenance. The recovery path always requires the provider's purpose-specific email recovery OTP, including in staging. The default team-only SMTP limits still apply to recovery.

Pending registrations begun under OTP mode retain their original proof requirement. Complete them in OTP mode or review them through the existing administrative process. The password-only path cannot consume an OTP enrollment intent, grant existing identities a different actor role, or provision Operators.

On Free Render, the authentication callback now permits a bounded 75-second request to the verified staging API origin and retains the short timeout for Supabase and local services. The Vercel callback has a 120-second limit, within Hobby Fluid Compute. This addresses the observed cold-start failure on the hosted registration request. [Render Free cold starts](https://render.com/docs/free) | [Vercel function duration](https://vercel.com/docs/functions/configuring-functions/duration)

For the approved university demonstration, the Singapore-only Preview is accessible to anyone with its URL, with Vercel Authentication disabled. The application still requires ordinary password sessions and the role-specific PostgreSQL authorization for private workspaces. Keep the gateway key server-side, the Storage bucket private, the Data API disabled, and public Operator enrollment closed. Do not add staging credentials to Production or change the `main` production branch. Use fictional demonstration information, including registration addresses that the tester is authorized to use.

**Forward migration and rollback.** Verify the Singapore ref, session-pooler username, certificate validation and both TLS legs. Compare the existing ledger with the original 24 migration filenames before applying only `20261218110000_add_staging_password_enrolment.sql`. Run its SQL and insert version `20261218110000` into `supabase_migrations.schema_migrations` in one transaction, stopping at the first failure. The new column defaults existing enrollment intent rows to `email_otp`, and its event constraint extends the accepted reasons. The migration replaces the original OTP functions with compatible signatures, introduces separate password-proof functions, and removes its temporary definer-role provisioning privileges. It does not delete account or application records. Retain the previous migration ledger and existing records if the transaction fails. After a successful migration, keep the additive schema and proof history during an application rollback. Restore Confirm email in Singapore and set `CEYLON_STAGING_PASSWORD_SIGNUP=false` on Render and Vercel Preview, then redeploy the reviewed revision with the corrected timeout. If that revision fails to start, redeploy the last working commit with the feature flag disabled. Do not reset staging, change other projects, remove proof-history rows, or re-enable Vercel Authentication. Keep recovery OTP verification enabled throughout.

## 2. Render

In the Render dashboard choose **New → Web Service**, connect the approved GitHub repository and select the reviewed staging branch. Set **Name** to `ceylon-global-ai-staging-api`, **Language** to **Python 3**, **Region** to **Singapore**, **Root Directory** to `backend`, **Build Command** to `python -m pip install --only-binary=Pillow -r requirements.txt && python -m pip check`, and **Start Command** to `python -m scripts.run_hosted_api`. Under **Advanced** set **Health Check Path** to `/health` and turn **Auto-Deploy** off. Select **Free** and allow for cold starts. The equivalent [review-only blueprint](render.staging.yaml) defaults to preview mode. Creating a service triggers an initial deployment, so configure the preview settings before clicking **Deploy Web Service**. [Render Python versions](https://render.com/docs/python-version) · [Render Free](https://render.com/docs/free)

Under **Environment**, set `PYTHON_VERSION=3.14.11`, `CEYLON_ENVIRONMENT=production`, `CEYLON_HOSTED_STAGING=false`, `CEYLON_DEBUG=false`, `CEYLON_CORS_ALLOWED_ORIGINS=[]` and `CEYLON_EXPORT_RESPONSE_PROVIDER=disabled`. Set `CEYLON_LOCAL_AUTH`, `CEYLON_LOCAL_ACTOR_ACCESS`, `CEYLON_LOCAL_DEMO_ACCOUNTS`, `CEYLON_LOCAL_VISION_ENABLED`, `CEYLON_LOCAL_CONSULTANT_ARTICLE1_ENABLED`, `CEYLON_LOCAL_CONSULTANT_ARTICLE1_HISTORY_ENABLED`, `CEYLON_LOCAL_PORTFOLIO_DESCRIPTION_ENABLED` and `CEYLON_PAYHERE_SANDBOX_ENABLED` to `false`. Leave local endpoints, model paths, provider merchant fields and payment DB credentials unset. Save the Render HTTPS origin and verify `GET /health` is 200.

After the successful migration and restricted-login setup, use **Environment → Secret Files** to add `staging-db-ca.pem`, and add the staging variables below. The settings must be applied together when activating the service. Save with `CEYLON_ENVIRONMENT=staging` and `CEYLON_HOSTED_STAGING=true` for the reviewed staging deployment. [Render environment variables and secret files](https://render.com/docs/configure-environment-variables)

| Render variable | Placeholder or mapped login |
| --- | --- |
| `SUPABASE_URL` | `https://xxclfpqjyhyocwzxswtt.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_<staging-key>` |
| `CEYLON_STAGING_PROJECT_REF` | `xxclfpqjyhyocwzxswtt` |
| `CEYLON_STAGING_WEB_ORIGIN` | `https://<protected-preview>.vercel.app` |
| `CEYLON_STAGING_DB_HOST` | `<dashboard-session-pooler-host>` |
| `CEYLON_STAGING_DB_CA` | `/etc/secrets/staging-db-ca.pem` |
| `CEYLON_STAGING_STORAGE_SECRET` | `sb_secret_<staging-key>` |
| `CEYLON_STAGING_GATEWAY_KEY` | `<random-base64url-key-shared-with-vercel>` |
| `CEYLON_ACTOR_ENROLMENT_KEY` | `<different-random-base64url-key-shared-with-vercel>` |
| `CEYLON_PUBLICATION_SIGNING_KEY` | `<third-random-base64url-key-render-only>` |
| `CEYLON_PROFILE_DB_PASSWORD` | `<cgai_profile_login-password>` |
| `CEYLON_ACTOR_LOOKUP_DB_PASSWORD` | `<cgai_actor_lookup_login-password>` |
| `CEYLON_ACTOR_ENROL_DB_PASSWORD` | `<cgai_actor_enrol_login-password>` |
| `CEYLON_PUBLICATION_DB_PASSWORD` | `<cgai_publication_login-password>` |
| `CEYLON_BUYER_DB_PASSWORD` | `<cgai_buyer_login-password>` |
| `CEYLON_OPERATOR_DB_PASSWORD` | `<cgai_operator_login-password>` |
| `CEYLON_MARKET_DB_PASSWORD` | Optional `<cgai_market_reader-password>` after evidence approval |
| `CEYLON_RETRIEVAL_DB_PASSWORD` | Optional `<cgai_retrieval_login-password>` for approved deterministic trade context |

Use 32 random bytes encoded as base64url for each shared/signing secret. For the approved target, run `python -m scripts.check_staging_runtime` in Render Shell if available, or from a clean authorized shell with explicitly supplied hosted variables and its own absolute CA path. Run provider-network verification from the intended service as part of acceptance. The check exercises each configured login twice and verifies both TLS legs, both SQL identities, clean session state, publication read-only mode and marketplace privilege denial. `/health` is liveness only. Check application requests after successful role verification to establish readiness. Render uses one worker and each enabled SQL pool has at most one application connection per worker. Budget six core and up to three optional SQL sessions per instance (including sandbox payment), plus admin and provider capacity.

The initial runtime credentials and the three application keys have already been generated. To copy a single value into the appropriate dashboard secret field without printing it, use an interactive PowerShell window at the repository root:

```powershell
$CgaiRuntime = ConvertTo-SecureString (Get-Content -LiteralPath .env.staging-runtime.dpapi -Raw).Trim()
$CgaiSecrets = [System.Net.NetworkCredential]::new('', $CgaiRuntime).Password | ConvertFrom-Json
$CgaiName = Read-Host 'Enter the exact environment variable name from the table'
if (-not $CgaiSecrets.PSObject.Properties[$CgaiName]) { throw 'Unknown generated variable' }
Set-Clipboard -Value $CgaiSecrets.$CgaiName
```

Paste that value into the named dashboard field. Repeat the last three lines for each generated variable needed by Render or Vercel. Clear the clipboard with `Set-Clipboard -Value ''` and close the PowerShell window after setup. The Supabase publishable key and server-only Storage secret are obtained separately from the verified Singapore Dashboard. Keep the payment login password unset in Render until sandbox checkout is enabled.

For PayHere sandbox checkout, use only authorized sandbox merchant credentials. After establishing the Render HTTPS origin and the protected Vercel alias, set `CEYLON_PAYHERE_SANDBOX_ENABLED=true`, `CEYLON_PAYHERE_MERCHANT_ID`, `CEYLON_PAYHERE_MERCHANT_SECRET`, `CEYLON_PAYMENT_DB_PASSWORD`, `CEYLON_PAYHERE_NOTIFY_URL=https://<staging-api>.onrender.com/marketplace/payhere/notify` and `CEYLON_PAYHERE_RETURN_ORIGIN=https://<protected-preview>.vercel.app`. The callback accepts only signed sandbox notifications and uses a separate restricted SQL login. All other API routes retain the gateway requirement. Disable the sandbox flag and leave its credentials unset until the sandbox account is ready. Payment checkout targets the PayHere sandbox endpoint exclusively.

## 3. Vercel

1. Use the existing dedicated `ceylon-global-ai-staging` project with Git connected to the approved repository, **Next.js**, **Root Directory** `frontend` and Node.js **22.x**. The checked-in [Vercel config](frontend/vercel.json) selects `sin1`, runs `npm ci --include=dev` and `npm run build`, and disables automatic Git deployments. Use the Vercel CLI's explicit Preview deployment mode.
2. For this approved public-link demonstration, keep Vercel Authentication disabled for the existing project. Scope staging variables to the selected Preview branch and use its branch alias as the canonical URL. Verify signed-out access to the landing and registration pages and application-level denial of private routes. Keep the production branch on `main` and deploy only to Preview.
3. Open **Settings → Environment Variables** and set these values for **Preview**, scoped to the staging branch. Keep secrets in server-side variables. Enable Vercel's system environment variables so the Chromium package can identify the provider runtime.

| Vercel variable | Placeholder or value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://xxclfpqjyhyocwzxswtt.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_<staging-key>` |
| `NEXT_PUBLIC_CEYLON_LOCAL_AUTH` | `0` |
| `NEXT_PUBLIC_CEYLON_VERCEL_UPLOAD_LIMIT` | `1` |
| `CEYLON_HOSTED_STAGING` | `true` after activation approval |
| `CEYLON_STAGING_PROJECT_REF` | `xxclfpqjyhyocwzxswtt` |
| `CEYLON_STAGING_WEB_ORIGIN` | `https://<protected-preview>.vercel.app` |
| `CEYLON_API_ORIGIN` | `https://<staging-api>.onrender.com` |
| `CEYLON_STAGING_GATEWAY_KEY` | `<same-gateway-key-as-render>` |
| `CEYLON_ACTOR_ENROLMENT_KEY` | `<same-enrolment-key-as-render>` |
| `CEYLON_PDF_CHROMIUM` | `serverless` for the protected PDF rehearsal |

4. In **Deployments → Create Deployment**, enter the approved GitHub SHA and choose its staging branch/Preview environment. Verify the target before clicking **Create Deployment**. Open the protected canonical alias after the build. Requests to alternate hostnames should fail the application's canonical-host check. Requests from the browser route through the Next.js server. The server alone presents the gateway key to Render on its configured HTTPS origin and refuses redirects. Render keeps browser CORS empty. [Vercel manual Git deployments](https://vercel.com/docs/git#creating-a-deployment-from-a-git-reference)

## 4. Hosting limits and qualification

| Service | Initial footprint and cost |
| --- | --- |
| Vercel | Hobby hosts the public-link university demonstration with application-level authorization for private workspaces. Start PDF rehearsal on Node 22 with 2 GB function memory and a 60-second route limit. Verify both function bundles, cold starts and memory before acceptance. [Vercel pricing](https://vercel.com/pricing) · [Function limits](https://vercel.com/docs/functions/limitations) |
| Render | Free provides 512 MB and spins down after 15 idle minutes. Cold starts can outlast frontend timeouts. Verify normal uploads and dashboards on Free and allow for cold starts. Base requirements exclude the optional inference stacks. [Render pricing](https://render.com/pricing) · [Free service limits](https://render.com/docs/free) |
| Supabase | Free includes a 500 MB database and 1 GB file storage and pauses inactive projects. Check connection, backup, egress and storage quotas. Use the built-in team-only mail service or a free SMTP provider. [Supabase pricing](https://supabase.com/pricing) |

The Vercel build allows up to 4 MiB per source image and 4.25 MiB per multipart body against the default 4.5 MB function limit. The API continues normalizing files to WebP and capping stored objects at 2 MiB. The larger paid beta is unnecessary for this configuration. Accept uploads at the boundary, verify localized oversize feedback, and confirm downloads remain within provider response limits. [Vercel payload limit](https://vercel.com/docs/errors/function_payload_too_large)

PDF routes trace bundled Chromium and all three fonts. Exercise both routes on the actual Vercel runtime. Confirm Unicode, embedded fonts, filenames, localized titles, page breaks, photo rendering, concurrent failure recovery and cold/warm timings. A successful Next.js build or Linux smoke test alone cannot establish actual Vercel compatibility. The local Playwright renderer remains the default. The [optional container](frontend/Dockerfile) bundles Playwright and system libraries for separate evaluation if Vercel PDF qualification fails.

The staging-configured production build traced about 91.5 MB per PDF route before provider packaging. An offline Amazon Linux 2023 Node 22 container with the Vercel runtime flag rendered all three languages through the application PDF generator, with Geist, Noto Sans Sinhala and Noto Sans Tamil confirmed in the corresponding PDF font dictionaries. Initial launch without the provider flag failed to locate the bundled NSS dependency. Keep Vercel system variables exposed for the rehearsal.

## 5. Acceptance before sharing

- **Access and credentials.** In a signed-out browser verify the canonical Preview landing and registration pages are accessible without Vercel Authentication and that private application routes redirect to login. Check the production environment has zero staging credentials. Check direct Render calls return 403 except liveness and the signature-verified sandbox callback when enabled. Verify both ordinary-session admission and actor selection after login. Check cookies are HTTPS, recovered sessions cannot access application data, and login works after password recovery.
- **Artisan.** Enroll, verify email, log in, complete onboarding, edit profile and business settings, create/edit a product, add and reorder private photos, approve and publish an edition and offer, withdraw it, and review Received Orders. Verify second-owner and anonymous denial for drafts, photos, orders and writes. Verify published assets stop resolving after withdrawal.
- **Buyer.** Enroll, verify, log in, open discovery and the published showcase, buy at the approved revision/price/currency/quantity, see a pending order in My Orders and download its confirmation in all three languages. Test stale price, insufficient stock and retry with the same request key. Attempt to read another Buyer's order and visit Artisan/Operator paths.
- **Operator.** Sign in using the separately provisioned identity. Check scoped dashboards, data quality and marketplace counts. Generate the Operator report in all three languages. Attempt unauthorized mutations and inspect the restricted SQL role's effective grants.
- **Payments.** Create fictional orders and confirm pending checkout, sandbox provider checkout when configured, verified callback processing, fulfillment transitions, and Operator totals. Use the dedicated sandbox account and test payment details only. Check that malformed and unsigned callbacks are denied and that cross-Buyer access is denied. Pending orders reserve in-stock units immediately. Use fictional stock for inventory tests and a made-to-order fixture for repeat demos.
- **Public presentation.** In the Preview, verify the six landing photographs, keyboard navigation and focus, English/Sinhala/Tamil content, light/dark/system persistence and phone, tablet and desktop layouts.
- **Unavailable features.** With no inference workers running, check manual catalog work, deterministic calculations and non-AI workflows. Unavailable Vision, retrieval, portfolio drafting and consultant features must show their existing unavailable or evidence-limited states. Verify approved evidence before enabling either optional reader credential.

## 6. Rollback and remaining dependencies

Remove team access while triaging. In Render set `CEYLON_HOSTED_STAGING=false` and `CEYLON_ENVIRONMENT=production` together to return the API to liveness-only preview. In Vercel disable staging in the Preview environment and rebuild or redeploy a reviewed disabled revision, then inspect every still-addressable Preview deployment and retire superseded deployments under the approved retention policy. If a key was exposed, revoke or rotate it and verify both services use the replacement. Closing the Supabase signup window does not revoke existing sessions. Follow the [Singapore staging recovery procedure](docs/deployment/staging-supabase-migrations.md#4-controlled-singapore-migration-and-recovery) for migration or data problems. Prefer an approved forward fix or isolated restore, keep the ledger intact and repeat the role, Auth, isolation and Storage checks before reopening.

Developer B's model and dataset qualifications remain independent. Hosted CLIP/vision execution and embedding writeback, E5 multilingual retrieval quality, rights-approved evidence and grounded multilingual consultant/portfolio generation still require their existing qualification and deployment decisions. Preserve the pinned models, evidence and thresholds. [Development roadmap](docs/architecture/development-roadmap.md)

## Local verification record

| Check | Result |
| --- | --- |
| Backend Pytest | 1,701 passed. Starlette emitted one TestClient dependency deprecation warning. |
| Frontend Vitest | 341 passed across 36 files. |
| Static and configuration checks | Frontend lint and typecheck, staging-configured production build, Ruff lint and format, pip check, Vercel JSON and Render YAML, both PDF dependency traces and native hosted-preview startup passed. The local production build returned 503 for missing gateway configuration, 200 on the configured hostname with synthetic settings and 404 on an alternate hostname. |
| Public Playwright | 129 passed, 24 failed and 33 skipped. The targeted `b0656b5` baseline run had 2 passes, 25 failures and 9 skips. It reproduced 23 failures in the same tests and viewport projects. The remaining contrast test stopped before measuring contrast because the document stayed dark when the test expected light. The baseline showed the same failure on tablet and desktop, and the staging tree showed it on mobile. |
| Actor Playwright with fictional responses | 21 passed and 6 failed. Marketplace purchase, multilingual order downloads, Received Orders, Operator monitoring and responsive marketplace controls passed across all three viewport projects. The Operator logout test used an isolated port outside the existing `http://localhost:3000` Auth origin. The Buyer test timed out looking for the public showcase link. The targeted mobile baseline reproduced both assertions. Browser assertions were preserved. |
| Cloud acceptance | Singapore pgvector, reviewed default ACL changes and all 24 migrations committed successfully. Exact ledger, application catalog, seven restricted SCRAM/TLS logins and rollback-only synthetic actor isolation passed. Service configuration and hosted Auth, Storage, cross-actor and payment checks remain pending. |
