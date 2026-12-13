# Local Supabase development

Step 2.3.3.3.10 records Developer A's successful local Auth and REST smoke tests, signup and recovery smoke test, and restart verification for the lightweight stack.

## Prerequisites and configuration

- Use PowerShell on Windows with Node.js 22.18.0, npm, WSL2, and Docker Desktop running Linux containers. Use `npx.cmd supabase@3.5.0` from the repository root.
- Run the API and local verification commands with the explicit Python 3.14.11 executable at `backend/.venv314/Scripts/python.exe`. Commands recorded in older verification steps use the interpreter paths from those runs. Use the current interpreter for new runs unless following a documented legacy rollback. [Backend setup](../../backend/README.md)
- Use the standard stack and `supabase/config.jsonc`. Leave the experimental stack disabled. Local and hosted PostgreSQL were both verified at 17.12. The local config selects major version 17 and the default storage engine.
- The local project ID is `Ceylon-Global-AI`. The Data API and migrations are enabled. New public objects created by `postgres` require explicit grants for Data API access. Seeding is disabled pending an approved dataset. Application schema, grants and RLS belong in reviewed migrations. [Database and migration conventions](../architecture/supabase.md)

## Start and stop

Start the lightweight stack from the repository root when it is stopped.

```powershell
npx.cmd --offline --no-install supabase@3.5.0 start --exclude 'realtime,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor'
npx.cmd --offline --no-install supabase@3.5.0 seed buckets --workdir .
```

The standard stack keeps PostgreSQL, GoTrue, PostgREST, Kong, Mailpit and Storage REST. GoTrue, PostgREST and Storage use PostgreSQL. Kong fronts the API services and serves local email templates to GoTrue. Mailpit SMTP and Storage remain internal to the Docker network. The pinned CLI seeds the `product-images` bucket explicitly after startup. Inspect the Storage container, configured bucket and published ports before live testing.

Realtime, Studio, Edge Runtime, Analytics, the connection pooler, Storage S3 and Storage vectors are disabled. Storage transformations remain off. The exclusions also cover their companion containers.

Stop this project and keep its local data volumes with the following command. Leave `--no-backup` off. Mailpit has no mounted inbox volume in this stack. Before stopping with an inbox to preserve, make and check a local SQLite backup using SQLite's backup API to include committed WAL records. After restart, restore it into the new empty inbox and compare the original message ID set. The Step 6.2 restart used a one-shot, network-disabled SQLite helper against the Mailpit filesystem, verified all 11 IDs after restore, and removed the temporary copy afterward. Keep inbox contents and CLI credential output private.

```powershell
npx.cmd supabase@3.5.0 stop --project-id Ceylon-Global-AI
```

## Phase 06 product backend and private Storage

Forward migration `20261208100000_create_products.sql` was rehearsed with rollback, then applied through CLI 3.5.0 to the established loopback database. It adds `products`, `product_images`, the owner-bound policies, column grants, constraints and listing indexes. Verify the local ledger with `npx.cmd --offline --no-install supabase@3.5.0 migration list --local --workdir .`. Run `supabase/verification/verify_product_runtime.sql` and `supabase/verification/verify_business_profiles.sql` against the local database container with `psql -X -v ON_ERROR_STOP=1`. The product verifier checks the new grants, existing restricted roles, image constraints and expected private bucket settings. The old policy-free and profile-only catalog verifiers describe earlier rollout states.

Docker Desktop `desktop-linux` ran Storage API `v1.103.0` behind the loopback gateway. The bucket is private, accepts `image/webp`, and caps objects at 2 MiB. Local Storage RLS provides default denial to browser roles in this setup. The dedicated FastAPI adapter uses only `product-images` and database-issued keys. Its privileged secret bypasses RLS and retains its full provider permissions. With the existing local account settings available to the backend process, run from `backend/`:

```powershell
.\.venv314\Scripts\python.exe -m scripts.run_local_api --product-storage
```

The runner gets the modern local secret from the verified pinned CLI in memory. Product JSON operations use the existing restricted database connection. Image requests validate actual bytes, normalize single-frame JPEG, PNG and WebP to a metadata-free WebP, and deliver authorized bytes through FastAPI with private no-store headers. Exact media limits are in the [API contract](../api/product-portfolio-contract.md#image-operations).

Image mutations reserve an immutable key before Storage upload. Definitive failures retire the candidate, uncertain results preserve pending state, and only a confirmed finalization makes an image visible. Replacement keeps the prior ready image until PostgreSQL commits the swap. Removal first retires metadata, so the file becomes inaccessible through the owner API even if bytes remain. The owner can refresh after uncertain results. Steps 6.5 and 6.6 must extend source withdrawal transactions to maintain draft references and revoke affected public editions before publication is enabled.

The local reconciler takes an exact disposable fixture email and business/product UUIDs. It is read-only by default and returns up to 25 age-qualified keys. It skips active or leased associations, other namespaces and the manual-review business. After separate cleanup approval, `--apply` retires expired reservations under the owner lock and removes only reviewed `--approved-key` values that still match the dry inventory. It keeps metadata tombstones for replay and retries uncertain deletions through later inventory. The 24-hour grace protects in-flight and late writes. Remove approved synthetic objects before deleting their parent Auth account so the namespace can still be verified.

```powershell
.\.venv\Scripts\python.exe -m scripts.verify_local_products --local-disposable
.\.venv\Scripts\python.exe -m scripts.reconcile_local_product_images --fixture-email $fixtureEmail --business-id $fixtureBusinessId --product-id $fixtureProductId
```

The live verifier retains exact synthetic records and compares unrelated Auth, profile, business, Mailpit and Storage fingerprints. It verifies two-owner access, product edits and lifecycle, literal case-insensitive English and accented Latin search, Sinhala and Tamil substring search, WebP normalization and delivery, ordering, replacement, removal, the six-image cap, and direct Data API and Storage denial. The local dry run verified that ready and recently retired objects were excluded. Failure injection and upload edge cases use offline Pytest. The Step 6.2 regression run passed dependency consistency, Ruff lint and format checks, 404 Pytest cases, frontend ESLint and TypeScript checks, 128 Vitest cases, and the frontend production build. Hosted rollout and Step 6.6 public projection and cache verification remain separate.

After approval, cleanup removed seven physical WebP objects through the Storage API, followed by two disposable Auth accounts, two display profiles, two businesses, two products, their seven image metadata rows, and two Mailpit messages. All seven objects existed before cleanup. Independent reads confirmed every approved target was absent afterward. Unrelated database records and Storage objects matched their starting fingerprints, all 11 original Mailpit messages matched, and the database volume and private bucket were preserved. Current catalog checks and the five-entry migration ledger passed again.

Search remains accent-sensitive. The backend suite reported the existing Starlette TestClient deprecation warning. The live Storage run verified successful operations and access denial. Partial-failure and concurrency coverage used injected tests.

### Phase 06 product catalogue visual review

With the Storage-enabled local stack running, follow the [process-only local Auth startup](#start-the-apps-for-manual-dashboard-review) and use `.\.venv314\Scripts\python.exe -m scripts.run_local_api --product-storage` for the backend command. Open `http://localhost:3000/login`, then choose Products or enter `/products` directly. Product links open `/products/[productId]`. Both pages verify ordinary-session admission and the authoritative display profile and business state before loading product information. The same-origin `/api/products/[productId]/images/[imageId]` route verifies account state and forwards only checked, private no-store WebP bytes. Product images skip the shared Next.js optimizer.

Run the browser verification from `backend/` with both applications running. It provisions two new synthetic owners through local Auth, seeds the first owner's catalogue through FastAPI, and keeps the other catalogue empty. It leaves the exact fixture IDs in `frontend/tests/products/test-results/visual/cleanup-candidates.json` and saves ignored PNGs in the same directory, outside the production browser run's output directory. Run it once per intended pair and obtain approval for exact fixture cleanup.

```powershell
.\.venv\Scripts\python.exe -m scripts.verify_local_product_browser --local-disposable
```

For a future review, use a disposable fixture from that run through the local login and Mailpit recovery flow. Review `/products` and the first product, combine search and filters, use Next page and browser Back, and verify the archived filter. Select gallery thumbnails by click and keyboard. Compare desktop and mobile in light and dark, switch English, Sinhala and Tamil while keeping the filtered URL, and check the long sample name and 200% text sizing. The empty fixture exercises the empty catalogue and cross-owner denial. The API supplies a page count and cursor. Prices appear on the detail page because the list response has no price field. Search uses literal, accent-sensitive matching. Native Sinhala and Tamil terminology review remains a release requirement.

Three live Chromium scenarios exercised Next.js, FastAPI, Supabase Auth, PostgreSQL and private Storage with two disposable owners. They verified the archive filter, cursor history, private no-store WebP delivery, keyboard gallery selection, empty and filtered states, cross-owner `404` responses, logout, English, Sinhala and Tamil preferences, and layout at 320, 375, 768, 1024 and 1440 px with 200% text resizing. Eleven screenshots were captured. Frontend lint, TypeScript, the 143-case Vitest suite, the production build, and 15 focused production Chromium regression cases passed.

Technical approval and all 14 manual visual checks passed. Controlled cleanup removed the four approved private objects through the Storage API. All four existed before cleanup. The exact account cleanup removed two Auth accounts, two display profiles, two businesses, 22 products, four image records and one disposable session. There were no pending image reservations. All six approved Mailpit messages were removed. Independent checks matched unrelated data against the immediate pre-cleanup fingerprints and preserved the 11 original messages, private bucket and five-entry migration ledger. The ignored screenshots and cleanup manifest remain as historical evidence.

The older full Auth-row fingerprint still differs. The original manual-review profile and business matched the Step 6.2 fingerprints. The manual-review account and all three designated fixtures remain confirmed with matching email identity links and password credentials present. Local audit events include ordinary manual-review sign-in, token refresh and revocation. Historical evidence lacks field-level values for an exact comparison, so it cannot establish which values explain the older difference. The investigation found no evidence of an unexpected identity, credential, confirmation or ownership change. The full unrelated Auth fingerprint matched immediately before and after cleanup.

### Phase 06 product management review

With both local applications running, use the Products destination to open the catalogue. Add Product opens `/products/new`. Save a draft with the three required fields. The confirmed draft opens at `/products/[productId]/edit#product-images`. Add a still JPEG, PNG or WebP and review the preview, photo description, private image read, reorder and primary selection. Check replacement and confirmed removal with disposable photos. Enter an exact price and a zero cost, then clear the cost and save. Review the latest saved values after making conflicting edits in two tabs. Check activation, archival and restore to draft on the details page. Activation changes the private catalogue state. Portfolio publication is a later step.

Run the focused Chromium scenario from `backend/` with the [Storage-enabled backend](#phase-06-product-backend-and-private-storage) and the process-only Next.js server.

```powershell
.\.venv\Scripts\python.exe -m scripts.verify_local_product_editor --local-disposable
```

For a new manual review, use a separate approved disposable fixture. Keep the retained cleanup inventory stable. The ignored `frontend/tests/products/test-results/editor/cleanup-candidates.json` records the original editor fixture IDs, and the same directory holds synthetic source files and screenshots.

The Step 6.4 live Chromium run confirmed a real draft write followed by replay of the same idempotency key after withholding the response. It also verified revision conflict recovery, exact decimal and optional-field persistence, owner-only WebP reads, upload, order, primary selection, replacement, removal, activation, archival and restoration. A second owner received generic `404` responses for the other owner's product edit, photo read and photo removal. Layout checks covered 320, 375, 768, 1024 and 1440 px. Follow-up checks confirmed the saved heading refresh, draft retention across language changes, and Sinhala and Tamil reflow at 200% text size.

That run retained two disposable accounts, two products, eight image metadata rows, eight private objects and eight fixture messages. Four image rows are retired and excluded from product responses. Unrelated Auth users, profiles, businesses, products, images and Storage records matched the immediate pre-test fingerprints, along with the private bucket, migration ledger and all 11 original Mailpit messages.

#### Artisan Atelier visual refinement

The product workspace uses warm stone and charcoal, jade for primary actions, champagne accents and the existing language-specific interface fonts. English display headings use the locally available Georgia face with a script-appropriate fallback. The desktop catalogue puts search, status, sorting and a native filter disclosure on one row where space permits. Applied filters show the current URL view. Photograph proportions, the definition lists on product details, and the section index and review controls in the editor adapt to the available space.

The local visual verifier can create a separate single-product and populated review catalogue from the existing fixture definitions. Its screenshots, source samples and exact retained fixture manifest are stored in the ignored `frontend/tests/products/test-results/atelier/` directory. Use the existing manifest for review while the pair is available. The verifier refuses to replace an existing manifest.

```powershell
.\.venv\Scripts\python.exe -m scripts.verify_local_product_editor --local-disposable --atelier
```

From Products, check More filters by keyboard, apply filters and follow a cursor link before using browser Back. Open a product to review its image, metadata and lifecycle controls. Check the desktop editor index, mobile form, photo picker, capacity and replacement flow with disposable data. Compare light and dark appearances and switch languages with an unsaved draft. The project owner gave final visual approval to Artisan Atelier and the catalogue and editor refinements on December 8, 2026. The approval covers visual design. [Workspace design standard](../architecture/design-system.md#artisan-atelier-workspace-standard)

Refinement verification passed ESLint, TypeScript, the production build and Ruff. Vitest passed 159 cases, with 31 overlapping cases in the final focused rerun. Production Chromium passed 32 cases. Two localization scenarios perform their own viewport loops from the desktop project, so their duplicate mobile and tablet projects account for the four skips. Three live Chromium scenarios covered the populated catalogue, the single-product catalogue and the two-owner editing workflow. Checks covered 320–1920 px, Sinhala and Tamil reflow at 200% text size, keyboard controls, and text and control contrast for the tested palette pairs. Existing image retirement and reconciliation behavior follows the [private Storage runbook](#phase-06-product-backend-and-private-storage).

The read-only check found the manually entered scarf under a confirmed local owner outside both disposable pairs, with one ready image and its matching private Storage record. The broad preservation fingerprint differed. Follow-up found ordinary token refresh and revocation for the scarf owner, the only pre-existing Auth user with a recent update. It found no recent confirmation or email-change activity and no recent changes to pre-existing profile, business, product, image or Storage records in the test window. The prior baseline did not include field-level Auth values, so the exact Auth-row difference remains unproven. All eight earlier fixture message IDs were present, and 11 messages remained outside the two pairs. The five migration versions and private bucket configuration matched the repository setup.

#### Step 6.4 final verification and cleanup status

The final frontend tree passed ESLint, TypeScript, all 159 Vitest cases and a production build. The full production Chromium suite passed 93 cases with 21 intentional skips, including fail-closed editor checks at mobile, tablet and desktop widths. Ruff lint and format checks passed for the local editor verification script. The final signed-in visual regression covered Products navigation on desktop and mobile, 4:5 catalogue frame containment, gallery keyboard navigation, editor section focus, localized reflow at 200% and one in-flow Save and Cancel group. The user supplied visual approval. A new manual functional walkthrough and native-speaker review were outside this verification run.

A fresh live Chromium regression reused two retained disposable owners. It passed creation replay against an exact existing key, revision conflict recovery, exact prices, zero cost and subsequent clearing, private photo reads, cross-owner `404` responses, photo ordering and primary selection, the photo removal confirmation and cancellation, and activation, archival and restoration. The edited disposable product returned to its original values, photo order and draft status, with a later revision and update timestamp. The rerun created no new fixtures or Mailpit messages. New draft creation, physical upload, replacement and confirmed removal are covered by the earlier live run. The final rerun avoided those writes to keep the approved cleanup inventory and retirement timestamps stable.

Step 6.4 implementation, verification and visual approval are complete. The project owner approved deferring fixture cleanup as local maintenance. Subsequent local development can proceed while the fixtures remain intact.

Keep the three existing `cleanup-candidates.json` manifests in the ignored `editor`, `atelier` and `polish` directories under `frontend/tests/products/test-results/`. Their exact approved scope is five disposable Auth accounts, five display profiles, five businesses, 30 products, 25 image metadata rows, 25 physical private WebP objects, 11 Mailpit messages, and the associated disposable sessions and refresh-token records. All targets were present during read-only verification. Ownership, image associations and message recipients matched, and no unrelated references or pending image reservations were found.

Eight retired objects were still inside the existing 24-hour grace period. The last recorded threshold was December 9, 2026, at 09:22:48 Sri Lanka time. Recheck actual eligibility and active operations before future cleanup. Capture immediate preservation fingerprints, apply the existing scoped Storage procedures to exact eligible keys, and independently verify deletion and preservation afterward. No fixture cleanup ran during finalization.

Read-only checks verified the manual-review account, display profile, business, Ceylon Indigo Batik Scarf and its ready private WebP. The three historical Auth fixtures remain confirmed with matching email identities and password credentials present, as does the manual-review owner. The existing database volume, private `product-images` bucket, five-entry migration ledger and all 11 original Mailpit messages were present. The latest Auth audit showed sign-in, sign-out, refresh and revocation activity on the manual-review account. The historical fingerprint difference remains unresolved at the field level. Unrelated data fingerprints matched immediately before and after the live runs. The two disposable sign-ins used fresh passwords set on those exact fixture accounts without Mailpit delivery.

Catalogue counts cover the current page, prices appear on the detail page, and search remains accent-sensitive. Creation replay state stays in the open editor. After a full reload following an uncertain creation response, check the catalogue for the saved draft before starting another. Retired objects require age-qualified scoped reconciliation. Native Sinhala and Tamil terminology review remains pending. Public publication and revocation belong to Step 6.6.

### Step 6.5 private portfolio

Step 6.5 is complete. The project owner granted technical and visual approval after reviewing the verification evidence and the saved private preview. Artisan Atelier remains the workspace design standard. The standalone buyer-facing showcase belongs to Step 6.6.

Forward migration `20261208120000_create_private_portfolios.sql` passed a rollback rehearsal and the focused `supabase/verification/verify_private_portfolios.sql` checks before and after application to the established loopback stack. It adds two owner-bound tables with restricted column grants and no Data API privileges. The five historical migration rows remain part of the six-entry ledger.

With the Storage-enabled local backend and Next.js development app running, sign in with a disposable portfolio review owner. The exact account is recorded in the ignored `frontend/tests/products/test-results/portfolio/cleanup-candidates.json`. Use the local recovery flow if a fresh password is needed. Open `/portfolio` to review the private draft, add active products, choose images, reorder, set the cover and save. Open `/portfolio/preview` to inspect the saved buyer-facing layout and readiness feedback. The preview uses the existing private image route. Public URLs, publication and revocation are pending Step 6.6. Native-speaker terminology review remains pending.

Live verification used two new disposable owners and real local API and Storage calls. It confirmed owner isolation, anonymous and ordinary-session Data API denial, revision and equivalent-write handling, atomic rejection of invalid selections, exact preview allowlisting, archival removal and retirement of selected image references. The signed-in Chromium run covered desktop and mobile navigation, selection, reordering, cover changes, saved preview, and Sinhala and Tamil reflow at 200% text size. Three production Chromium cases verified fail-closed portfolio and preview behavior. The focused suites passed 46 Pytest and 44 Vitest cases. Ruff lint and format, ESLint, TypeScript and the production build passed.

The final read-only inventory matched the ignored Step 6.5 manifest. It confirmed two Auth accounts, profiles, businesses and private drafts, four products, five image rows and five physical private objects, including one retired object, two sessions, two refresh-token records and zero fixture Mailpit messages. Step 6.4 and 6.5 fixture cleanup is deferred local maintenance. Retain the four ignored manifests and recheck exact eligibility under the existing scoped Storage grace period before future cleanup. Local development can proceed independently.

Finalization used a fresh read-only baseline for the manual-review account, profile, business, scarf status and attributes, image bytes, and the saved portfolio title, introduction, selection, cover and revision. It preserved the owner's legitimate review changes, the three historical fixtures, all 11 original Mailpit messages, the original volume and private bucket, and all six local migration ledger entries. The five historical ledger rows matched their prior fingerprint. The older Auth fingerprint discrepancy remains unresolved at field level. No fixture cleanup ran.

### Step 6.6 public showcase

Step 6.6 is complete. The project owner granted technical approval based on the recorded implementation verification and visual approval after reviewing screenshots. The screenshots showed Artisan Atelier publication management and the standalone buyer showcase in light and dark, a single-product editorial layout, portrait photography, the public appearance selector, and the published status and public link controls. Mobile layouts, Sinhala and Tamil, and security scenarios are covered by the automated evidence below.

The forward migration `20261208140000_create_portfolio_publications.sql` was rehearsed in a transaction that rolled back, then applied to the established loopback database. The local ledger contains seven entries, including the applied publication migration. The six historical rows matched the pre-migration fingerprint again at finalization. The read-only catalog checks passed for ownership constraints, restricted public reader grants, effective Data API denial and the private bucket. All Step 6.6 database verification used the established local stack. Run `supabase/verification/verify_portfolio_publications.sql` on that database to recheck RLS, effective Data API denial, reader grants, and the private image bucket.

Alongside the [process-only local Auth setup](#start-the-apps-for-manual-dashboard-review), configure the backend with `CEYLON_PUBLICATION_DB_PASSWORD` for the separate `cgai_publication_login` SCRAM login and `CEYLON_PUBLICATION_SIGNING_KEY` with at least 32 bytes of randomly generated secret material. Provision the database password through the hidden `\password cgai_publication_login` prompt on the verified loopback database and enter it into the backend process environment from a hidden prompt. Start the Windows-compatible API runner with `--product-storage`. Keep both secrets out of saved environment files, browser configuration and logs. Restarting with a fresh signing key expires outstanding previews and leaves current approved editions intact.

The public reader has a separate bounded read-only pool with select grants on the two publication tables. The owner runtime holds the business lock for approval, replacement, withdrawal and source lifecycle writes. A ready preview carries a 15-minute proof of the saved projection. Publishing validates it again, replaces the approved edition and its image mappings atomically, and retains the stable public slug. An exact lost-response retry returns the same current edition. Changes to the saved draft or its public source copy stay private until they are approved again. Archival or removal, retirement or replacement of an approved image withdraws the complete affected edition in the same transaction. Storage remains private and keeps its existing retirement grace and reconciliation procedures.

**Manual review on the running local services.** Sign in at `http://localhost:3000/login` and open `/portfolio`. Save any draft changes, choose **Review for publication**, and check the exact business name, title, introduction, product ordering, descriptions and photos. Choose **Approve and publish** and confirm. Use **Copy public link** and open that link in a private browser window. Try light, dark and system appearances or switch to Sinhala or Tamil. If you choose to test withdrawal, return to Portfolio and confirm **Unpublish**, then reload the buyer page and a previously loaded image URL. Both should be unavailable. A new edition needs a fresh approval. The signed-in review uses the shared buyer layout inside Artisan Atelier, and buyers receive the standalone page.

The showcase and its checked image route are dynamic and send no-store and noindex controls. Unavailable and revoked links share a generic page. Published URLs use the browser's actual local origin. Downloaded images, screenshots and external copies can outlive withdrawal. Native-speaker Sinhala and Tamil terminology review and hosted rollout remain pending. [Phase 06 final integration verification](#phase-06-final-integration-verification)

Focused verification passed 78 Pytest cases, 27 Vitest cases and three distinct live Chromium scenarios, along with Ruff lint and format, ESLint, TypeScript and a production build. The Pytest run reported one Starlette test-client deprecation warning. Finalization changed the completion documentation and retained the existing implementation, dependencies and test configuration. Three HTTP checks against the built app verified anonymous 404 status, no-store and robots headers. The browser covered explicit owner approval, copying the public link, anonymous media delivery, unpublication, browser Back and reload, 320–1920 px layouts, keyboard focus, light and dark appearance, and Sinhala and Tamil reflow at 200% text size. Live API checks covered stale and duplicate approval, immutable editions, cross-owner denial, eight direct Data API denials, and revocation from archival, replacement and removal. An independent PostgreSQL connection observed publication waiting for the business lock. A rollback probe verified that an uncommitted withdrawal was invisible to public readers and that rollback preserved the revision, projection and approved image URL.

The ignored `frontend/tests/products/test-results/publication/` directory contains 11 inspected screenshots and the exact deferred cleanup manifest. It records two disposable owners, display profiles, businesses and portfolio drafts, four products, six image rows and six private objects, including two retired images, two sessions and two refresh-token records. The Storage API returned all six exact objects. The fixtures ended with zero current editions, public mappings, pending reservations or fixture messages. The same exact inventory was verified read-only at finalization, including the six physical object versions and zero fixture messages. Step 6.4, 6.5 and 6.6 cleanup remains deferred under the existing Storage grace period. The five Step 6.4–6.6 manifests and the additional ignored visual manifest remain in place.

The earlier Step 6.6 before-and-after comparison matched the manual-review records, three historical fixtures, unrelated database and Storage records, original volume, private bucket, six historical ledger entries and four older manifests. The owner later published the existing portfolio during manual review. A fresh read-only baseline captured the account, display profile, business profile, active Ceylon Indigo Batik Scarf and its attributes, the original private image bytes, the saved title and introduction, selected product and cover, and the current published edition and approved image mapping. The draft is at revision 4 and the edition was approved from revision 3. It has one approved image mapping and retains the existing showcase slug. The private image SHA-256 matched the earlier baseline. The older Auth fingerprint difference remains unresolved at field level.

The 11 original Mailpit messages were already absent at the first readable Step 6.6 pre-migration baseline. The cause remains unknown. Step 6.6 sent and deleted zero messages according to the recorded verification, and Mailpit was empty at finalization. Step 6.7 verified current Mailpit delivery separately. [Final integration verification](#phase-06-final-integration-verification)

| Service | Local address |
| --- | --- |
| Application origin | `http://localhost:3000` |
| Kong API gateway | `http://127.0.0.1:54321` |
| GoTrue through Kong | `http://127.0.0.1:54321/auth/v1` |
| PostgREST through Kong | `http://127.0.0.1:54321/rest/v1` |
| PostgreSQL | `127.0.0.1:54322` |
| Shadow PostgreSQL, when a diff command needs it | `127.0.0.1:54320` |
| Mailpit inbox | `http://127.0.0.1:54324` |

Developer A verified that Docker published the gateway, database and Mailpit ports on IPv4 and IPv6 loopback addresses before and after restart. The CLI displays a generic network-accessibility warning. Check Docker's published host bindings for the actual listeners. Loopback bindings alone cannot establish complete network isolation.

## Auth and Mailpit

| Setting | Local configuration and hosted comparison |
| --- | --- |
| Providers | Auth and email signup enabled with email confirmation required. Anonymous sign-in, manual linking, SMS, external OAuth and third-party Auth are disabled, in line with the development baseline. |
| Password and email changes | Minimum 12 characters, no composition rules, secure password change enabled, current-password requirement disabled, and confirmation required at both email addresses for changes. |
| Codes and sessions | Six-digit email OTPs expire after 600 seconds. The resend interval is 60 seconds. JWTs expire after 3,600 seconds. Refresh rotation is enabled with a 10-second reuse interval. |
| Site and redirects | `http://localhost:3000` is the canonical browser origin. The additional Auth redirect allowlist is empty because the approved flows use same-origin form posts and plain links to the app. |
| Delivery and rate limits | Local Auth uses Mailpit. Hosted development uses custom Gmail SMTP and is subject to its configured Auth cap and Gmail quota. The exact hosted cap was not recorded. The local file retains `auth.rate_limit.email_sent = 2`, which the standard CLI applies only with custom SMTP. CLI 3.5.0 supplies `360000` emails per hour to GoTrue on the Mailpit path. The 60-second resend interval remains configured separately. The file also retains the generated refresh, signup/sign-in and OTP verification limits of 150, 30 and 30 per five minutes per IP, respectively. Verify effective throttling at runtime before relying on it. |

Keep local accounts, keys, signing material and data separate from hosted development. Mailpit captures messages locally, so leave external SMTP unconfigured and keep Gmail credentials out of local files. The existing frontend and backend Supabase clients require an HTTPS project origin. The smoke utility uses its own client for the local HTTP gateway. [Hosted Auth settings](supabase-auth-configuration.md)

## Run the smoke checks manually

From the repository root, run the read-only mode to check the gateway without creating an account or sending mail.

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m scripts.smoke_local_supabase_auth --check --cli-key
```

`--cli-key` is the recommended workflow for `--check` and `--live`, and is required for `--reset-existing`. It verifies that the running Kong container belongs to the `Ceylon-Global-AI` project and this checkout. From that checkout it runs `npx.cmd --offline --no-install supabase@3.5.0 status --workdir . -o json`, captures the result in memory, and uses only the publishable key if the reported API origin is exactly `http://127.0.0.1:54321`. Use a terminal with access to Docker Desktop and the cached CLI. A failed lookup stops the check without switching key sources. The utility rejects HTTP redirects, disables environment proxies, and uses no application environment credentials. [Supabase CLI status](https://supabase.com/docs/reference/cli/supabase-status)

To use the manual hidden prompt, omit `--cli-key` and paste only the local publishable key value from this stack's startup or status summary. Keep raw status output and keys out of shared logs.

| Read-only probe | Expected on the standard CLI 3.5.0 stack |
| --- | --- |
| `GET /auth/v1/health` | `200` without a key. |
| `GET /auth/v1/settings` | `200` with and without a key. Email is available, signup is enabled, and email auto-confirmation is off. |
| `GET /auth/v1/user` | `401` without a bearer. With only the local publishable key, Kong supplies an anonymous bearer and Auth responds with `403 bad_jwt` because the bearer has no user subject. |
| GET of the reserved missing relation under `/rest/v1/` | `404 PGRST205` with and without the publishable key. This identifies a response from PostgREST without an application table or row read. |

If manual key entry yields `401 no_authorization` on the keyed user probe, rerun with `--check --cli-key`. A synthetic nonmatching key reproduced the response, but the original interactive failures remain unexplained. Kong maps the matching local publishable key to an anonymous bearer, which GoTrue rejects with `403 bad_jwt` on the user endpoint. The script requires this exact response and fails on unexpected access. PostgREST reachability establishes neither table grants nor RLS behavior. [GoTrue bearer handling](https://github.com/supabase/auth/blob/v2.199.0/internal/api/auth.go) · [PostgREST response codes](https://docs.postgrest.org/en/stable/references/errors.html)

For approved signup and recovery, run the following from `backend/` in an interactive terminal. Type `RUN` to confirm account creation. The utility then retrieves the local key and runs the read-only preflight. Enter two distinct disposable passwords at the hidden prompts. The utility creates a unique `@example.test` account, checks unconfirmed login rejection, verifies signup, and signs in and out. It then uses a separate in-memory client to verify recovery and update the password. A fresh client checks replacement-password login and local sign-out.

```powershell
.\.venv\Scripts\python.exe -m scripts.smoke_local_supabase_auth --live --cli-key
```

### Mailpit checklist

1. Open `http://127.0.0.1:54324` when prompted. Match the newest message to the current operation and the synthetic `@example.test` recipient.
2. For signup, check the subject **Verify your Ceylon Global AI email**, the account verification copy, and the plain link to `http://localhost:3000/register`.
3. For recovery, check the subject **Your Ceylon Global AI password reset code**, the password reset copy, and the plain link to `http://localhost:3000/reset-password`.
4. Check the branding and confirm both bodies display six digits, including any leading zero. Inspect link destinations for the expected local path and the absence of any OTP or token parameter. Enter each code only at the matching hidden prompt. Keep codes, passwords and tokens out of screenshots, logs and traces.
5. Check that `auth.email.otp_expiry` is `600` and `auth.email.max_frequency` is `"60s"` in the local config. Both messages should describe the 10-minute expiry. This run sends one message per operation. Expiry, reuse and resend enforcement need separate runtime checks.

If delivery or password change fails, stop and review the local state before another run. Keep secure password change enabled if Auth asks for reauthentication. Any disposable account or Mailpit messages created during the run remain in the local stack. [Local templates and variables](https://supabase.com/docs/guides/local-development/customizing-email-templates)

### Reset an existing synthetic account

Use this mode only after the operator has approved a specific account and a read-only lookup on the local database has confirmed its email and Auth UUID. The email must match the smoke-test pattern `artisan-<32 lowercase hex digits>@example.test`. This mode uses the existing account and skips signup.

From the repository root in an interactive PowerShell terminal, run:

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m scripts.smoke_local_supabase_auth --reset-existing --cli-key
```

1. Type `RESET`. After the local preflight, enter the approved synthetic email and Auth UUID at the hidden prompts.
2. Enter and confirm a new disposable password of at least 12 characters and at most 72 UTF-8 bytes. The tool checks confirmation before requesting a recovery email.
3. Open Mailpit at `http://127.0.0.1:54324`. Find the newest password recovery message for that recipient and enter its six-digit code at the hidden prompt.
4. The utility checks the confirmed email and UUID returned by Auth before updating the password. It requests local-scope sign-out for the recovery session, closes that client, then verifies the new password using a fresh in-memory client and requests local-scope sign-out again.

If the tool reports a failure or is interrupted after the password update request, the password may already have changed. A sign-out failure leaves provider-side cleanup unconfirmed. Keep passwords, recovery codes and tokens out of command arguments, screenshots and logs. This procedure does not verify immediate access-token revocation or recovery-session authorization isolation.

## Resource checks and troubleshooting

Developer A measured 222.15 MiB of container memory, 4.56 GB available system RAM and 57.25 GB free disk space during local verification. Available resources change with Docker, WSL2 and other applications. Recheck host and Docker capacity before starting, especially if missing images need to be pulled and unpacked.

```powershell
docker version
docker system df
Get-CimInstance Win32_OperatingSystem | Select-Object FreePhysicalMemory, TotalVisibleMemorySize
Get-PSDrive -PSProvider FileSystem | Select-Object Name, Free
```

- If an image pull fails, check Docker Desktop status, registry connectivity, the Docker proxy or VPN configuration, and free space on Docker's storage drive. Retry the pinned startup command after resolving the reported error.
- If services are killed or health checks time out, free RAM by closing unused apps and stopping other workloads you own. Check Docker Desktop and WSL2 memory settings and the failing service's logs. Keep the lightweight exclusions and rerun with health checks enabled.
- If a port is busy, find the owning process with `Get-NetTCPConnection -LocalPort 54320,54321,54322,54324 -ErrorAction SilentlyContinue`. Resolve the conflict before retrying. Keep development ports on a trusted machine.
- When a later phase needs a deferred service, stop this project with data preservation, enable its config section and remove its exclusion. Re-enable Postgres Meta with Studio, Logflare and Vector with Analytics, and imgproxy if Storage image processing is needed. Start again and check service health. Set seed paths only after the dataset is approved.

## Reproduce the environment

1. Check out the reviewed configuration and set up the backend virtual environment. Run the following from the repository root to make the pinned CLI available and validate the JSONC config and template paths without resolving environment values. [Backend setup](../../backend/README.md)

   ```powershell
   npx.cmd supabase@3.5.0 --version
   npx.cmd supabase@3.5.0 config validate
   ```

2. Start Docker Desktop and run the lightweight startup command from the repository root. Confirm the five services and loopback bindings. Open Mailpit on port `54324` to check the UI.

   ```powershell
   docker ps --filter 'label=com.supabase.cli.project=Ceylon-Global-AI' --format '{{.Names}}  {{.Status}}  {{.Ports}}'
   ```

3. Run `--check --cli-key` for read-only verification. Use `--live --cli-key` and the Mailpit checklist only for an approved signup and recovery check. Use the documented stop command to preserve local data.

## Verified results

Developer A verified five running containers, PostgreSQL connectivity and 14 available schemas. Ports `54321`, `54322` and `54324` were reachable. Mailpit initially opened with an empty inbox.

- **Read-only smoke.** Automatic publishable key retrieval, Auth health and email signup settings, gateway key acceptance, the protected Auth endpoint's user-session requirement, and PostgREST reachability passed.
- **Signup and recovery.** A synthetic local account was created. Password login was rejected before confirmation. Signup OTP delivery through Mailpit, verification, confirmed password login and local sign-out passed. Recovery OTP delivery and verification, password update, fresh login with the replacement password and final local sign-out also passed. These observations cover delivery and flow behavior. Visual approval of the templates was not recorded.
- **Restart.** The safe stop command reported a backup to a Docker volume and no Supabase containers remained running. Startup reported restoration from the backup and completed health checks. PostgreSQL, Auth, Kong and Mailpit were healthy, PostgREST was running, and the read-only Auth and REST smoke test passed again.

| Persistence check | Before restart | After restart |
| --- | --- | --- |
| PostgreSQL version | 17.12 | 17.12 |
| Total Auth users | 1 | 1 |
| Confirmed Auth users | 1 | 1 |

The version and account counts matched across the restart. Complete record integrity and password login after restart were outside the verification.

### Pending runtime verification

- Hosted parity for the [verified local OTP lifecycle](../architecture/authentication-security-verification.md#local-otp-lifecycle-evidence).
- Recovery-session authorization isolation and server-side token revocation. The recovery client isolates its local in-memory session. Application authorization and provider revocation require independent checks.
- Anonymous and two-user RLS isolation, direct profile Data API denial, and transaction-local ownership through FastAPI after the relevant application work lands.

Local results cannot establish hosted security behavior. Repeat applicable checks in the separately approved hosted development environment. [Authentication testing strategy](../architecture/authentication-testing-strategy.md)

## Closed profile migration

Migration `20261206075129_create_profiles_closed.sql` is applied to the local database. It defines `public.profiles` with a UUID primary key referencing `auth.users(id)` with `ON DELETE CASCADE`, a required `full_name`, and two required `timestamptz` columns that default to `now()`. The primary key supplies the only index. Provisioning and timestamp updates remain application design work. [Approved profile model](../architecture/authentication-data-model.md)

The name check requires 1–100 code points and compares the original text to `btrim` with the approved Unicode whitespace set under PostgreSQL's `C` collation. Internal spacing and normalization form are preserved. PostgreSQL's UTF-8 text input rejects NUL and invalid scalar encodings before the check runs. The migration uses built-in functions. [PostgreSQL string functions](https://www.postgresql.org/docs/17/functions-string.html)

The migration enables RLS with no policies and revokes all table privileges from `PUBLIC`, `anon`, `authenticated`, `service_role`, and `authenticator`. This removes default grants such as `TRUNCATE`, `REFERENCES`, `TRIGGER`, and `MAINTAIN` without changing global defaults or provider roles. A role with `BYPASSRLS` still needs a privilege path to access the object. [PostgreSQL row security](https://www.postgresql.org/docs/17/ddl-rowsecurity.html)

### Approved local privilege boundary

The original verifier flagged `supabase_etl_admin` because it inherits `pg_read_all_data`. The inventory identified the same path for `supabase_read_only_user`. Both roles retain `BYPASSRLS`. A later run flagged the predefined `pg_maintain` role because PostgreSQL gives it `MAINTAIN` on all relations. The complete local inventory covered 30 roles and found seven with effective profile privileges or a qualifying role path. Developer A explicitly approved the three named predefined capabilities and the four infrastructure principals. The verifier checks privileges and paths dynamically, so the observed role count is not a requirement. [Pinned Supabase role initialization](https://github.com/supabase/postgres/blob/17.12.0.006/migrations/db/init-scripts/00000000000000-initial-schema.sql) · [PostgreSQL predefined roles](https://www.postgresql.org/docs/17/predefined-roles.html)

| Role | Verified local classification and privilege |
| --- | --- |
| `postgres` | Profile table owner and privileged administrator. |
| `supabase_admin` | Provider superuser with implicit authority over the table and other roles. |
| `supabase_etl_admin` | Pipelines and replication reader. Inherits table and all-column `SELECT` and bypasses RLS. |
| `supabase_read_only_user` | Privileged dashboard and management reader. Inherits table and all-column `SELECT` and bypasses RLS. |
| `pg_read_all_data` | Predefined non-login read capability. Its own access is subject to RLS. |
| `pg_maintain` | Predefined non-login `MAINTAIN` capability with no row or column privileges. No explicit incoming or outgoing memberships. |
| `pg_write_all_data` | Predefined non-login DML capability with table `INSERT`, `UPDATE` and `DELETE`, and column `INSERT` and `UPDATE`. No explicit incoming or outgoing memberships. Its DML remains subject to policy-free RLS. |

The table ACL contains the owner grant only, and all column ACLs are empty. Object-specific revocation cannot override inherited `pg_read_all_data`. Provider memberships were preserved because they support documented infrastructure functions and neither reader is reachable from an application role. Both readers retain actual profile read capability. [Supabase Postgres roles](https://supabase.com/docs/guides/database/postgres/roles#supabase_etl_admin) · [Supabase dashboard access controls](https://supabase.com/docs/guides/platform/access-control)

### Local verification

From the repository root, verify the running `Ceylon-Global-AI` project and confirm version `20261206075129` is already applied on the local target at `127.0.0.1:54322`. Run the verifier through the named Docker Desktop pipe and the database container's Unix socket. For a separately approved fresh local application, review the target and pending version, preserve needed data, and run `npx.cmd supabase@3.5.0 migration up --workdir .` before this verification. [Supabase migration commands](https://supabase.com/docs/reference/cli/supabase-migration-list)

```powershell
npx.cmd supabase@3.5.0 migration list --workdir .
if ($LASTEXITCODE -ne 0) { throw 'Migration history check failed.' }
Get-Content -Raw -Encoding ASCII supabase/verification/verify_profiles_closed.sql |
    docker --host npipe:////./pipe/docker_engine exec -i supabase_db_Ceylon-Global-AI psql -X -w -v ON_ERROR_STOP=1 -h /var/run/postgresql -p 5432 -U postgres -d postgres
if ($LASTEXITCODE -ne 0) { throw 'Closed profile verification failed.' }
```

Step 2.3.3.5.7.2 completed the verifier on local PostgreSQL 17.12 with exit code `0`. It verified the exact schema, the cascading foreign key definition, indexes, dependencies, policy-free RLS and the owner-only ACL. All four application-facing roles lacked table and column privileges and had no path to any approved privileged principal or capability. `authenticator` can still switch to the three API roles without inheriting them. No additional qualifying path was found by the catalog checks.

The temporary fixtures accepted 31 names, rejected 77 invalid names and rejected two invalid UTF-8 inputs. The accepted cases preserved internal spacing and the original representation, and both timestamp defaults returned the transaction timestamp. The transaction rolled back and the temporary table was gone. The verifier did not exercise actual cascading deletion. The applied migration's SHA-256 matched before and after: `3A163D4768702E0F5EE86564470E5B6B8C521D3C5E96CB171B400F4E63639BC3`.

### Deployment and recovery

Review schema, migration history, provider role and membership drift, creator defaults, effective privileges, UTF-8 compatibility, and a backup and restore plan before any separately approved hosted deployment. The catalog and fixture results apply to the local stack. Keep applied migrations immutable. If a correction is required after application, use a reviewed forward migration that preserves data. Use a separately approved restore plan if recovery requires restoring from backup.

### Direct local PostgREST profile denial

The approved boundary denies direct Data API access to `public.profiles` for all application session categories. The verifier uses the CLI's local publishable key, the fixed loopback gateway, and the `public` schema. Its default profile request is a bounded `GET` with a synthetic ID and a single selected column. The separate mutation mode requires approved fixtures and interactive confirmation.

| Caller | SELECT | INSERT | UPDATE | DELETE |
| --- | --- | --- | --- | --- |
| Anonymous, publishable key only | `401` / `42501` | `401` / `42501` | `401` / `42501` | `401` / `42501` |
| Ordinary password session | `403` / `42501` | Owner `403` / `42501` | Owner `403` / `42501` | Owner `403` / `42501` |
| Recovery OTP session | `403` / `42501` | Owner `403` / `42501` | Owner `403` / `42501` | Owner `403` / `42501` |

Developer A completed all 12 live local denial checks in the table. Each result shows the observed HTTP status and PostgreSQL SQLSTATE. All nine mutation requests left both fixtures unchanged. The authenticated checks used the relevant owner for mutations and received local-scope sign-out acknowledgment. Developer A also completed the controlled password reset of Fixture A and verified fresh login with the replacement password. Immediate access-token revocation remains unverified.

The verifier requires the appropriate HTTP status, SQLSTATE `42501`, and the diagnostic `permission denied for table profiles`. The SQL verifier independently confirmed application-facing table and column privileges are closed. For a user-session check, GoTrue must verify the exact bearer and confirmed synthetic identity. A `404 PGRST205` indicates schema cache unavailability. Successful responses, including empty `200` or `204` responses, foreign-key failures (`23503`), duplicate-key failures (`23505`), malformed requests, missing keys, invalid or expired sessions, redirects, network failures, and unexpected errors all fail verification. [PostgREST error mapping](https://docs.postgrest.org/en/stable/references/errors.html)

From `backend/`, run the approved anonymous check:

```powershell
.\.venv\Scripts\python.exe -m scripts.verify_local_profile_api_denial --anonymous
```

After Developer A separately approves live session tests, choose the applicable command in interactive PowerShell:

```powershell
.\.venv\Scripts\python.exe -m scripts.verify_local_profile_api_denial --password
.\.venv\Scripts\python.exe -m scripts.verify_local_profile_api_denial --recovery
```

Type `RUN` before any authentication request. Enter the existing confirmed synthetic `artisan-<uuid hex>@example.test` account email at the hidden prompt. For password mode, enter that account's password at the next hidden prompt. For recovery mode, confirm local Auth uses Mailpit, open the local inbox at port `54324`, and enter the six-digit recovery code at the hidden prompt. The recovery probe exchanges the OTP and leaves the password intact. Each invocation has its own in-memory client and session. After a bearer is received, the utility requests local-scope sign-out even when identity verification or the profile probe fails. Acknowledgment of sign-out is separate from proof that an already-issued access token has been revoked. If cleanup cannot be confirmed or the process exits before it receives a bearer, treat provider session state as unknown. Review it through an approved local administrative procedure. Keep all credentials out of logs and traces.

#### Prepare the two mutation fixtures after approval

In Step 2.3.3.5.8.6, Developer A completed Fixture B's signup, verified email confirmation and fresh password login, and received local-scope sign-out acknowledgment. Immediate access-token revocation remains unverified. The local database check confirmed both exact identities and found both profiles absent before initialization. The guarded transaction inserted one Fixture B row, verified both defaults against the transaction timestamp, and committed. The post-commit read-only check returned `baseline_ok = t`. The closed-profile verifier passed before and after initialization, and the read-only Auth and REST check passed.

| Fixture | Confirmed synthetic email | Auth UUID | Profile |
| --- | --- | --- | --- |
| A | `artisan-c49d2f72c64a4ff6b5bfc74fc2989a0e@example.test` | `4735c168-f3d6-4404-a80d-19c29c851ce6` | Absent |
| B | `artisan-e5791cbf17214cd2842774dde93e56de@example.test` | `9ba8e246-5ea9-4eb5-ab64-eff190bd0872` | `Synthetic verification baseline` |

The table records the baseline at the time of the live mutation checks. The B profile used B's Auth UUID as its primary key. Its `created_at` and `updated_at` values were both `2026-12-06 09:31:19.700385+00` (UTC).

The procedure below records how the fixtures were prepared. Both Auth accounts remain confirmed and both profile rows are now absent after cleanup. Run setup again only for a separately approved initialization. Each authenticated mode uses A for INSERT and B for UPDATE and DELETE. Use one operator terminal during fixture preparation.

From the repository root in interactive PowerShell, run the dedicated signup mode:

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m scripts.smoke_local_supabase_auth --signup-fixture --cli-key
```

Type `FIXTURE`, then enter and confirm a new disposable password at the hidden prompts. In Mailpit at `http://127.0.0.1:54324`, find the signup message for `artisan-e5791cbf17214cd2842774dde93e56de@example.test` and enter the six-digit signup OTP at the hidden prompt. The utility verifies confirmation, closes the OTP client after requesting local-scope sign-out, verifies fresh password login in a separate client, and requests local-scope sign-out again. Record the printed B Auth UUID after a successful run. Sign-out acknowledgment leaves immediate access-token revocation unverified.

For an interrupted attempt, repeat the same command and use the original B password. The mode checks the designated email through the verified local database before acting. If signup is pending, press Enter to use the latest code or type `RESEND` after the configured cooldown. If the account is already confirmed, the mode only verifies fresh password login and sign-out. Keep this fixed email for the entire fixture run. The general `--live` smoke command generates a new account on each run and is unsuitable for this fixture.

Wait for Developer A to confirm the printed B Auth UUID before initializing the profile. From the repository root, open the verified local administrative psql session. Run the closed profile SQL verifier first if the schema or role configuration has changed.

```powershell
$fixtureContainer = 'supabase_db_Ceylon-Global-AI'
$fixtureLabels = docker --host npipe:////./pipe/docker_engine container inspect --format '{{json .Config.Labels}}' $fixtureContainer | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or $fixtureLabels.'com.supabase.cli.project' -cne 'Ceylon-Global-AI' -or $fixtureLabels.'com.supabase.cli.workdir' -ine (Get-Location).Path) { throw 'Unexpected fixture database identity.' }
docker --host npipe:////./pipe/docker_engine exec -it $fixtureContainer psql -X -w -v ON_ERROR_STOP=1 -h /var/run/postgresql -p 5432 -U postgres -d postgres
```

Set the two approved identities in psql. The read-only query shows both exact confirmed identities and whether each has a profile. Both profiles must be absent before initialization.

```sql
\set fixture_a 4735c168-f3d6-4404-a80d-19c29c851ce6
\set fixture_a_email artisan-c49d2f72c64a4ff6b5bfc74fc2989a0e@example.test
\set fixture_b 9ba8e246-5ea9-4eb5-ab64-eff190bd0872
\set fixture_b_email artisan-e5791cbf17214cd2842774dde93e56de@example.test
BEGIN READ ONLY;
SELECT u.id, u.email, (p.id IS NOT NULL) AS has_profile
FROM auth.users AS u
LEFT JOIN public.profiles AS p ON p.id = u.id
WHERE ((u.id = :'fixture_a'::uuid AND u.email = :'fixture_a_email')
    OR (u.id = :'fixture_b'::uuid AND u.email = :'fixture_b_email'))
  AND u.email_confirmed_at IS NOT NULL AND NOT u.is_anonymous
  AND NOT u.is_sso_user AND u.deleted_at IS NULL
ORDER BY u.created_at, u.id;
ROLLBACK;
```

After Developer A confirms B, seed B in the same psql session with `ON_ERROR_STOP` enabled. Require exactly one returned row with B's UUID, the baseline name, and both timestamps equal to the transaction timestamp before issuing `COMMIT;`. On zero rows or an error, issue `ROLLBACK;` and investigate. Keep the returned timestamps with the approved fixture plan until cleanup.

```sql
BEGIN;
INSERT INTO public.profiles (id, full_name)
SELECT :'fixture_b'::uuid, 'Synthetic verification baseline'
WHERE :'fixture_a'::uuid <> :'fixture_b'::uuid
  AND 2 = (
      SELECT count(*) FROM auth.users
      WHERE ((id = :'fixture_a'::uuid AND email = :'fixture_a_email')
          OR (id = :'fixture_b'::uuid AND email = :'fixture_b_email'))
        AND email_confirmed_at IS NOT NULL AND NOT is_anonymous
        AND NOT is_sso_user AND deleted_at IS NULL
  )
  AND NOT EXISTS (
      SELECT 1 FROM public.profiles WHERE id IN (:'fixture_a'::uuid, :'fixture_b'::uuid)
  )
RETURNING id, full_name, created_at, updated_at,
          (created_at = now() AND updated_at = now()) AS timestamp_defaults_match;
```

After commit, use the recorded timestamps to verify the complete baseline in a read-only transaction. Expect one row with `baseline_ok = t` before proceeding to any separately approved probes.

```sql
\set baseline_created_at '2026-12-06 09:31:19.700385+00'
\set baseline_updated_at '2026-12-06 09:31:19.700385+00'
BEGIN READ ONLY;
SELECT :'fixture_a'::uuid <> :'fixture_b'::uuid
  AND 2 = (
      SELECT count(*) FROM auth.users
      WHERE ((id = :'fixture_a'::uuid AND email = :'fixture_a_email')
          OR (id = :'fixture_b'::uuid AND email = :'fixture_b_email'))
        AND email_confirmed_at IS NOT NULL AND NOT is_anonymous
        AND NOT is_sso_user AND deleted_at IS NULL
  )
  AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = :'fixture_a'::uuid)
  AND 1 = (
      SELECT count(*) FROM public.profiles
      WHERE id = :'fixture_b'::uuid AND full_name = 'Synthetic verification baseline'
        AND created_at = :'baseline_created_at'::timestamptz
        AND updated_at = :'baseline_updated_at'::timestamptz
  ) AS baseline_ok;
ROLLBACK;
```

#### Execute the mutation checks after approval

From `backend/` in interactive PowerShell, run one mode at a time and check `$LASTEXITCODE` before moving on. Type `MUTATE` and enter the same approved fixture UUIDs at the hidden prompts for each mode.

```powershell
.\.venv\Scripts\python.exe -m scripts.verify_local_profile_api_denial --anonymous --mutations
.\.venv\Scripts\python.exe -m scripts.verify_local_profile_api_denial --password --mutations
.\.venv\Scripts\python.exe -m scripts.verify_local_profile_api_denial --recovery --mutations
```

Password mode prompts for A's password and then B's. Recovery mode uses a separate Mailpit recovery OTP and isolated client for each fixture. It leaves both passwords intact. Each authenticated probe group validates its issued bearer and exact owner UUID via GoTrue and attempts local-scope sign-out. The INSERT payload targets A with a valid name. UPDATE and DELETE each use the sole `id=eq.<B UUID>` filter, and UPDATE changes only `full_name` in the request. The probes use the local publishable key and `Prefer: return=minimal`.

The utility reads a baseline using the verified container and a read-only PostgreSQL transaction. It checks both Auth identities, migration history, A's absent profile, and all four columns of B's profile. It compares that baseline immediately before and after each request, including a failed HTTP exchange. On any nonzero exit, missing snapshot, unexpected success, or uncertain outcome, stop the sequence and inspect only the two approved IDs before retrying or cleaning up.

#### Verify final state and clean up

Step 2.3.3.5.8.10 verified both confirmed Auth identities, A's absent profile, and all four of B's baseline values before cleanup. The guarded transaction deleted exactly one row, matched the returned row against the approved UUID, name, and both timestamps, and verified both accounts before committing. A separate read-only transaction returned `post_cleanup_ok = t`. Both confirmed accounts remain and both profile rows are absent. The cleanup changed only B's exact baseline row.

Use the verified local administrative connection and the same psql variables. Confirm A is absent and all of B's values match the recorded baseline. If anything differs, preserve the evidence and review how to remove an unintended A row or restore B from the recorded baseline before resuming or cleaning up. Keep all repair operations scoped to the two approved UUIDs.

```sql
BEGIN READ ONLY;
SELECT id, full_name, created_at, updated_at
FROM public.profiles
WHERE id IN (:'fixture_a'::uuid, :'fixture_b'::uuid)
ORDER BY id;
ROLLBACK;
```

After a clean run, delete only the confirmed B baseline row through the same local administrative connection. Require one returned row and `COMMIT;` only if its UUID and timestamp values match the recorded baseline. Otherwise `ROLLBACK;`. Repeat the scoped read-only query and expect zero rows. Keep A for smoke tests. B's Auth identity remains available for repeat testing until its removal is separately approved. Any approved removal must use B's exact synthetic UUID and account for its cascading profile foreign key.

```sql
BEGIN;
DELETE FROM public.profiles
WHERE id = :'fixture_b'::uuid AND id <> :'fixture_a'::uuid
  AND full_name = 'Synthetic verification baseline'
  AND created_at = :'baseline_created_at'::timestamptz
  AND updated_at = :'baseline_updated_at'::timestamptz
RETURNING id, created_at, updated_at;
```

#### Final local regression results

- Backend passed 121 pytest tests, Ruff lint, Ruff format, and `pip check`.
- Frontend passed ESLint, TypeScript typecheck, 32 Vitest tests, the production build, and all 30 Playwright tests. Playwright exited with code `0` after its temporary Windows Next.js server was stopped to resolve stalled teardown.
- The closed-profile SQL verifier passed before and after cleanup on PostgreSQL 17.12. It confirmed policy-free RLS and effective application-role denial. Temporary name and timestamp verification rolled back. The read-only Auth and REST smoke check passed after cleanup.
- PostgreSQL, Auth, Kong, and Mailpit were healthy. PostgREST was running and responded through Kong. Docker published ports 54321, 54322, and 54324 on `127.0.0.1` and `::1` only. The Auth and PostgREST containers had no published host ports.
- Local migration history still contains `20261206075129`. The migration SHA-256 matched before and after cleanup: `3A163D4768702E0F5EE86564470E5B6B8C521D3C5E96CB171B400F4E63639BC3`. All four environment fingerprints matched. Credential scanning and tracked and untracked whitespace checks passed.

The Step 2.3.3.5 closed-profile work is ready for Developer A's final review before staging. The 12 results establish direct local Data API table ACL denial for the tested caller categories. Future FastAPI authorization still requires ordinary-session admission through refresh, recovery and signup OTP isolation, and a restricted database runtime role. Runtime RLS ownership and pool isolation remain to be verified with that role. Provider infrastructure access remains as documented above. Hosted Supabase verification requires separate approval. [Approved rollout gates](../architecture/closed-profile-access-decision.md#gates-before-enabling-profile-access)

## Inspect local Auth sessions

Step 2.3.3.6.2 adds an inspection tool for candidate Strategy A. It reports cryptographic validity, candidate ordinary-session eligibility, current provider lookup, and hypothetical admission separately. Application admission, runtime profile access, and admission-record storage remain outside this step. [Approved rollout gates](../architecture/closed-profile-access-decision.md#gates-before-enabling-profile-access)

The tool uses CLI 3.5.0, the verified Docker checkout, GoTrue v2.199.0, and PostgreSQL 17.12. It checks the running issuer `http://127.0.0.1:54321/auth/v1`, audience `authenticated`, required email confirmation, 3,600-second access token expiry, refresh rotation with a 10-second reuse interval, and the disabled custom access-token hook. Use the existing backend development environment. The verifier uses PyJWT with EC support, which the Auth SDK already installs.

From the repository root in PowerShell, run the read-only preflight:

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m scripts.inspect_local_auth_sessions check
```

Every token is independently verified with the fixed local JWKS endpoint and an exact `kid` match to a public ES256 P-256 signing key. The tool checks issuer, audience, integer `iat` and `exp`, optional `nbf`, UUID subject and session, authenticated role, explicit non-anonymous status, and binding to the designated fixture. It uses no token-supplied key URLs. It accepts only one signed AMR entry with exactly `method` and a valid integer `timestamp`. The method must be `password` for candidate eligibility. A single `otp` entry identifies the expected signup or recovery test result and remains ineligible. Missing, empty, malformed, unknown, or mixed AMR remains ineligible. AAL and metadata supply no password-origin evidence. Keep confirmation enabled and review drift before interpreting results. The provider has a separate autoconfirm signup path that can record `password` without a later login. [Pinned signup source](https://github.com/supabase/auth/blob/v2.199.0/internal/api/signup.go#L288-L328) · [Pinned token service](https://github.com/supabase/auth/blob/v2.199.0/internal/tokens/service.go#L545-L696)

### Completed live matrix and operator commands

Developer A reported all six local scenarios below. The full evidence and its scope are recorded in the [ordinary-session admission decision](../architecture/ordinary-session-admission-decision.md#developer-a-reported-local-evidence). The commands are retained for reproducibility. Fixture C is already confirmed, so preserve it and do not repeat the first-confirmation command. Any other rerun requires approval for the specific operation. Use `backend/` and type `RUN <mode> <fixture>` as prompted. Passwords and Mailpit OTPs use hidden prompts. Each path uses an isolated in-memory Auth client with background refresh disabled.

| Command after `-m scripts.inspect_local_auth_sessions` | Developer A-reported outcome |
| --- | --- |
| `password --fixture A` | Fresh and refreshed `password` AMR. Same verified user, session and AMR timestamp, rotated refresh credential, candidate eligible, provider active. |
| `recovery --fixture B` | Fresh and refreshed recovery `otp` AMR. Same verified binding and method, rotated credential, provider active, candidate denied. B's password stays intact. |
| `signout --fixture A` | Local-scope logout acknowledged. The unexpired JWT still verified offline. Provider lookup and refresh rejected the session, and hypothetical admission denied. |
| `parallel --fixture A` | Two distinct password sessions for one fixture. Logout and revocation checks for the first. The second keeps its binding and successfully refreshes, then signs out locally. |
| `signup --fixture C` | First-confirmation signup `otp` AMR and same-session refresh with rotation. Provider active, candidate denied. |
| `recovery-update --fixture C` | The first attempt rejected a matching password and acknowledged sign-out. The successful second attempt kept the refreshed recovery session `otp` and ineligible, confirmed the prior ordinary session was inactive and its refresh rejected, and verified a fresh eligible password session. |

```powershell
.\.venv\Scripts\python.exe -m scripts.inspect_local_auth_sessions password --fixture A
.\.venv\Scripts\python.exe -m scripts.inspect_local_auth_sessions recovery --fixture B
.\.venv\Scripts\python.exe -m scripts.inspect_local_auth_sessions signout --fixture A
.\.venv\Scripts\python.exe -m scripts.inspect_local_auth_sessions parallel --fixture A
.\.venv\Scripts\python.exe -m scripts.inspect_local_auth_sessions signup --fixture C
.\.venv\Scripts\python.exe -m scripts.inspect_local_auth_sessions recovery-update --fixture C
```

Fixture C uses the reserved local address `artisan-7eb0317b30e24ef0a9b1c4120371c546@example.test`. During the approved run, the utility checked the exact email before creating the account and took the signup code through a hidden prompt. A pending signup can resume the same identity, with `RESEND` optional after cooldown. First-confirmation evidence cannot be replayed after confirmation. The password-update scenario changes C's password and can invalidate other sessions for C. Keep A and B out of that scenario.

Stop on a nonzero exit, unexpected AMR or identity drift, nonrotating refresh, or uncertain cleanup. An ambiguous response after a password update can leave C's password changed. The tool requests local-scope sign-out for verified issued sessions and reports failures without raw provider diagnostics. Logout acknowledgment, current session rejection, and offline token validity are separate observations. An outage or transport failure leaves the provider outcome uncertain. Retain only sanitized results. Developer A reported exit code `0` for all successful scenarios except first-confirmation signup, where the expected terminal results were observed and the exit code was not separately captured.

Developer A accepted Strategy A as the local architecture. Strategy B remains a separately reviewed fallback if signed origin evidence fails a required case. The decision records the approved requirements and the remaining production gates. [Ordinary-session admission decision](../architecture/ordinary-session-admission-decision.md)

### Final ordinary-session verification

- Step 2.3.3.6.5 added 48 offline security cases. Step 2.3.3.6.6 confirmed all 223 backend tests pass, along with Ruff lint, Ruff format, and `pip check`. The offline harness verifies exact-bearer lookup, fail-closed classification, and denial before profile connection acquisition.
- ESLint, TypeScript typecheck, the production build, 32 Vitest tests, and 30 Playwright tests passed. All commands returned `0`. Playwright completed all assertions before Windows teardown stalled. Stopping the temporary Next.js server from that run let the command exit `0`.
- The local Auth, REST, and JWKS preflight passed on GoTrue `v2.199.0` and PostgreSQL `17.12`. PostgreSQL, Auth, Kong, and Mailpit were healthy. PostgREST was running and responded through Kong. The published ports `54321`, `54322`, and `54324` were bound to IPv4 and IPv6 loopback only.
- A read-only catalog check confirmed migration `20261206075129`, RLS enabled with zero runtime policies, and no effective profile access or privileged access paths for application-facing roles. The three designated synthetic accounts remain confirmed. The profile table contains zero rows.
- The closed profile migration and verifier matched the reviewed baseline. The migration SHA-256 is `3A163D4768702E0F5EE86564470E5B6B8C521D3C5E96CB171B400F4E63639BC3`. All four environment file fingerprints matched before and after verification.

No live authentication scenarios were repeated during final verification. Hosted compatibility, OTP purpose and lifecycle checks, production admission and provider failure handling, JWKS rotation, the restricted database role and owner-bound RLS, connection and transaction isolation, and end-to-end authorization remain pending. [Release gates](../architecture/ordinary-session-admission-decision.md#release-gates-and-regression-requirements)

## Restricted FastAPI database role

Developer A approved controlled local implementation. CLI 3.5.0 applied migration `20261206131708` to the Windows Docker-published local target. The migration created both roles as `NOLOGIN`. After manual SCRAM provisioning, only `cgai_profile_login` has `LOGIN`. It inherits `cgai_profile_runtime` without `SET` or `ADMIN`. PostgreSQL assigned the migration creator `postgres` admin-only edges with neither inheritance nor assumption. The provider superuser retains its normal administrative authority. [Restricted database architecture](../architecture/restricted-database-access-decision.md) · [Role migration](../../supabase/migrations/20261206131708_create_profile_runtime_roles.sql)

The role verifier passed against `postgres`, `_supabase`, and `template1`. Neither role owns database objects, receives direct application ACLs, can assume a privileged role, or has reachable Auth or profile objects. The reviewed ambient envelope includes `PUBLIC CONNECT` to those three databases, `TEMPORARY` in `postgres` and `_supabase`, and ordinary system catalog visibility. `template0` has a `CONNECT` ACL but disallows connections. The two `pg_stat_statements` extension views have raw `PUBLIC SELECT` ACLs and cannot be reached by these roles because they lack `extensions` schema usage. [Catalog verifier](../../supabase/verification/verify_profile_runtime_roles.sql)

### Provision the local login manually

This is the initial provisioning procedure for a separately approved fresh local environment. For an already provisioned login, use the post-provisioning catalog verifier. From the repository root, confirm Docker labels match this checkout and rerun the initial role checks. Stop on any command failure.

```powershell
$engine = 'npipe:////./pipe/docker_engine'
$db = 'supabase_db_Ceylon-Global-AI'
$labels = docker --host $engine inspect --format '{{json .Config.Labels}}' $db | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or $labels.'com.supabase.cli.project' -ne 'Ceylon-Global-AI' -or
    $labels.'com.supabase.cli.workdir' -ne (Get-Location).Path) { throw 'Unexpected local container' }
foreach ($database in 'postgres', '_supabase', 'template1') {
    Get-Content -Raw supabase/verification/verify_profile_runtime_roles.sql |
        docker --host $engine exec -i $db psql -X -w -v ON_ERROR_STOP=1 -U supabase_admin -d $database
    if ($LASTEXITCODE -ne 0) { throw 'Role verification failed' }
}
docker --host $engine exec -it $db psql -X -w -v ON_ERROR_STOP=1 -h /var/run/postgresql -p 5432 -U supabase_admin -d postgres
```

At the interactive `psql` prompt, run the commands below in order. When `\password` prompts, enter your new local-only database password twice. Store it in your approved password manager. Ensure the password command succeeds before enabling login. If a command fails or you cancel the password prompt, run `ROLLBACK;` and exit.

```sql
BEGIN;
SET LOCAL password_encryption = 'scram-sha-256';
SET LOCAL log_statement = 'none';
SET LOCAL log_duration = off;
SET LOCAL log_min_duration_statement = -1;
SET LOCAL log_min_duration_sample = -1;
SET LOCAL log_transaction_sample_rate = 0;
SET LOCAL log_min_error_statement = 'panic';
SET LOCAL pgaudit.log = 'none';
SET LOCAL pg_stat_statements.track_utility = off;
SET LOCAL track_activities = off;
\password cgai_profile_login
DO $check$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_authid
        WHERE rolname = 'cgai_profile_login' AND NOT rolcanlogin
          AND rolpassword LIKE 'SCRAM-SHA-256$%'
    ) THEN
        RAISE EXCEPTION 'Local login is not disabled with a provisioned SCRAM verifier';
    END IF;
END
$check$;
ALTER ROLE cgai_profile_login LOGIN;
COMMIT;
\q
```

The logging settings apply to this provisioning transaction alone. The capability role stays disabled. Rerun the catalog loop with `-v allow_login=true` added to the `psql` arguments. With a fresh terminal free of libpq `PG*` environment overrides, run the opt-in verifier after provisioning. Type `VERIFY` and enter the same database password at the hidden prompt. The verifier captures no raw server diagnostics. It tests fresh TCP authentication attempts, uses rollback-protected denial probes, and compares backend process IDs when testing pool reuse and cancellation.

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m scripts.verify_local_profile_database
```

On a failed check, stop and retain only the sanitized result. If activation must be reversed, `ALTER ROLE cgai_profile_login NOLOGIN PASSWORD NULL;` through the same verified administrative channel disables future logins. Existing sessions require separate review and may need termination. The live integration command is opt-in and absent from ordinary pytest. Keep frontend, FastAPI startup, hosted connections and profile ACLs out of this role-verification step. [Operator verifier](../../backend/scripts/verify_local_profile_database.py)

### Final restricted role verification

- **Operator-observed live results.** Developer A reported that the SCRAM guard returned `DO` and the provisioning transaction returned `COMMIT`. The post-provisioning catalog verifier exited `0` for all three databases. At `127.0.0.1:54322`, the correct credential authenticated with both database identities set to `cgai_profile_login`. Fresh attempts with a wrong or missing password and with the capability role were rejected. The restricted connection received SQLSTATE `42501` for profile `SELECT`, `INSERT`, `UPDATE`, and `DELETE`, Auth reads, and unauthorized role assumption.
- **Transaction identity.** The live utility verified transaction-local UUID binding and clean reuse of the same physical connection across commit, rollback and a different UUID. Cancellation discarded the socket and the replacement connection had no bound UUID. The pool's BAD connection discard message accompanied that expected cancellation. The utility exited `0`.
- **Read-only recheck.** PostgreSQL 17.12 still has migrations `20261206075129` and `20261206131708`. Both catalog verifiers passed again. RLS remains enabled, with zero profile policies and rows. The three designated Auth fixtures are still confirmed. The published API, database, and Mailpit ports were loopback-only on IPv4 and IPv6. The existing closed-profile migration and verifier matched their starting fingerprints.
- **Offline coverage.** Regression tests cover bounded lifecycle and checkout timeout, sanitized connection errors, identity rejection and parameter binding, rollback and cancellation paths, and no automatic pool at FastAPI startup. The ordinary-session tests exercise denial before database acquisition through an isolated test double. Future FastAPI request integration must enforce admission and operation authorization before checkout, and must keep credentials in approved server-side secret handling.
- **Final regression run.** Backend pytest passed 246 tests, including 23 restricted-database tests. Ruff lint, Ruff format, and `pip check` passed. Frontend lint, typecheck, and the production build passed, along with 32 Vitest and 30 Playwright tests. Playwright completed all assertions before Windows teardown stalled. Stopping only this run's Next.js server let the runner exit `0`.

Step 2.3.3.8 requires separate approval for column-level privileges and owner-bound RLS. Verify missing or invalid identity, two-user isolation, retry-safe provisioning, concurrency, pooled reuse, and continued direct Data API denial after that change. Linux runtime behavior, hosted TLS and custom-role connectivity, hosted poolers, and production admission remain unverified. [Outstanding architecture gates](../architecture/restricted-database-access-decision.md#local-verification-and-outstanding-gates)

## Run the local runtime profile authorization matrix

Migration `20261206143030` must already be applied locally. The tool requires three confirmed designated Auth fixtures, an empty profile table, a verified Docker checkout, and loopback-only gateway and database bindings. It validates the exact two policies and six column ACL entries before prompting. Known ambient `PUBLIC` privileges and provider exceptions are unchanged. Run only against the approved local stack, with other fixture work paused. [Runtime access decision and 22-case matrix](../architecture/profile-runtime-access-decision.md)

From the repository root, use an interactive PowerShell terminal free of libpq `PG*` overrides.

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m scripts.verify_local_profile_runtime_access
$verificationExit = $LASTEXITCODE
"Local runtime verification exit code: $verificationExit"
```

Type `RUNTIME` to proceed. Enter the existing restricted local PostgreSQL password at the hidden prompt. For the direct API checks, enter the existing synthetic passwords for A and B, then the requested recovery codes from local Mailpit when prompted. Recovery establishes an isolated session and does not change a password. Check for a local-scope sign-out acknowledgment after each session. Keep credentials and recovery codes in the prompts.

The tool verifies SQLSTATE and denial category, coordinates the two independent concurrency contenders, tests physical pooled reuse, and checks fixture state around API mutations. Administrative SQL is confined to fixture and catalog checks and guarded cleanup. It compares the complete recorded row, including both timestamps, before deleting any temporary profile. An unexpected change stops the run. On failure, retain only sanitized output and the exit code. If cleanup cannot be verified, pause and review the local fixture state before rerunning. A successful run reports exit `0`, zero profiles and three confirmed fixtures.

### Final local runtime authorization results

Developer A reported all 22 cases passed with exit code `0`. This verified own-row reads and inserts, RLS filtering and denial, the successful commit and rollback concurrency races, preservation of the winner's name and timestamps, and physical pool reuse across two users. Cancellation and dirty connection tests confirmed connection discard.

| Direct Data API caller | SELECT | INSERT | UPDATE | DELETE |
| --- | --- | --- | --- | --- |
| Anonymous | 401 | 401 | 401 | 401 |
| Ordinary password session | 403 | 403 | 403 | 403 |
| Recovery session | 403 | 403 | 403 | 403 |

All 12 responses contained PostgreSQL SQLSTATE `42501`. Local Auth acknowledged sign-out. Guarded cleanup succeeded. The independent final recheck confirmed PostgreSQL 17.12, three applied migrations, two approved policies, six column grants, approved restricted role attributes and membership, zero profile rows, three confirmed fixtures, and no unexpected privilege paths.

Previously executed regressions passed 256 pytest, 32 Vitest and 30 Playwright tests, for 318 total. The finalization reran read-only checks and retained those automated results. Step 2.3.3.9 is ready for Developer A review. Production FastAPI admission integration, Linux runtime compatibility, hosted TLS and restricted role connectivity remain pending. [Complete runtime verification matrix](../architecture/profile-runtime-access-decision.md#completed-local-verification-matrix)


## Final local OTP lifecycle verification

Developer A ran the disposable local OTP matrix and reported exit code `0`. The explicit `signup` and `recovery` types each rejected the other purpose's fresh code and accepted the correct one. Aged, superseded and replayed codes returned HTTP `403 otp_expired`. Immediate reissue returned HTTP `429 over_email_send_rate_limit` for both types. Local Auth acknowledged sign-out. Provider response evidence leaves delivery during throttled attempts unverified. Keep the verification type server-selected in future application handlers. [Complete security evidence](../architecture/authentication-security-verification.md#local-otp-lifecycle-evidence)

Supported local Auth admin deletion removed the two exact disposable identities. Independent checks found no remaining dependent Auth rows and verified the designated fixtures were unchanged. Selective Mailpit cleanup removed seven exact-recipient messages and preserved all ten unrelated messages. Final local checks confirmed zero profile rows and the approved runtime authorization boundary. [Cleanup evidence](../architecture/authentication-security-verification.md#disposable-fixture-cleanup)

## Verify local business onboarding

Step 5.3 applied only `20261207185000_create_business_profiles.sql` to the verified loopback stack after a rollback-only rehearsal. The local history now contains this migration and the three existing profile migrations. Use the pinned CLI in the repository root to review the local history. Apply pending migrations only after confirming the verified project and exact pending file.

```powershell
npx.cmd --offline --no-install supabase@3.5.0 migration list --local --workdir .
```

After verifying the container identity as described above, run the business catalog check from the repository root.

```powershell
$catalog = [IO.File]::ReadAllText((Resolve-Path 'supabase/verification/verify_business_profiles.sql').Path)
$catalog.Replace("`r`n", "`n") | docker --host npipe:////./pipe/docker_engine exec -i supabase_db_Ceylon-Global-AI psql -X -w -v ON_ERROR_STOP=1 -h /var/run/postgresql -p 5432 -U supabase_admin -d postgres
```

The check confirms the foreign key, constraints, edit trigger, three owner-scoped policies and column privileges for the existing restricted login and capability. It checks effective Data API denial and retained profile column permissions. The historical profile verifier documents the narrower pre-business role inventory. [Business architecture](../architecture/business-onboarding-architecture.md#database-runtime-security)

From `backend/` on the approved local stack, run the dedicated integration verifier. It checks the loopback target and Mailpit configuration before creating two new synthetic identities. It uses the existing ignored backend SCRAM credential and the local CLI publishable key in memory. The command opts into fixture creation, verification and exact cleanup.

```powershell
.\.venv\Scripts\python.exe -m scripts.verify_local_business_onboarding --local-disposable
```

The live run exercised FastAPI through ASGI with real local Auth and restricted PostgreSQL connections. It passed independent admission, both OTP session denials, display-profile creation and replay, incomplete and completed reads, canonical replay, conflicting replay, rollback, cross-owner denial, concurrent completion and editing, stale revision rejection and pooled reuse. All nine anonymous, ordinary and recovery Data API read, insert and update probes returned SQLSTATE `42501`. Guarded cleanup removed the two exact Auth identities and their dependent business and profile rows, plus three exact Mailpit messages. Existing Auth, profile and business row fingerprints matched after cleanup. [Mailpit API](https://mailpit.axllent.org/docs/api-v1/)

Python dependency consistency, Ruff lint and format, and all 363 Pytest tests passed. The business suite adds schema, request, transaction and API coverage. Existing frontend account consumers continue to read `id` and `profile` from `GET /me`. Frontend ESLint, type checking, the production build and a sequential run of all 51 Vitest tests passed. Earlier overlapping frontend runs hit an intermittent account-menu test failure. Step 5.4 owns the same-origin onboarding handler, localized form validation and integration with the saved response. Hosted runtime verification remains a separate rollout gate. [Business API contract](../api/business-onboarding-contract.md)

## Verify the onboarding browser flow

With the existing local Supabase stack and business migration in place, run the browser verifier from `backend/` on Windows. Leave local ports 3000 and 8000 free. The runner verifies the Docker checkout, loopback ports and Mailpit configuration, reads the verified local CLI publishable key in memory, and starts the documented FastAPI runner and Next.js development server with process-only local Auth settings. It reuses the restricted password already in the ignored backend configuration.

```powershell
.\.venv\Scripts\python.exe -m scripts.verify_local_onboarding_browser --local-disposable
```

The command opts into two new synthetic signups and exact cleanup. It disables automatic browser traces, video and failure screenshots for the credential flow. Visual review screenshots use synthetic business details and are saved under the ignored `frontend/test-results/onboarding-review/` directory. Each service is stopped at the end of the run.

The Step 5.4 verification below covered the temporary `/account` handoff. The current [manual dashboard review](#start-the-apps-for-manual-dashboard-review) uses the state-based routes added in Step 5.5.

Live Chromium verification passed two browser signups through Mailpit, fresh password login, display-profile setup, section navigation, and both optional-input and required-only saves. The scenario withheld the first browser response after a real `201`. A same-answer retry returned `200` and left the business at revision 1. Direct `GET /me` checks confirmed both saved businesses and separate ownership. A completed user's reload and direct onboarding visits resolved to the saved account view. After logout, a direct onboarding visit returned to sign-in. Two exact Auth accounts and two exact Mailpit messages were removed after the passing run, with the pre-existing row fingerprints preserved.

The browser exercised all three locales, system appearance in light and dark, reduced motion, keyboard progression, form focus, and 320, 375, 768, 1024 and 1440px layouts. A 200% text check ran at 320px in each locale. A warm development reload at 1440px observed no layout shift and 8,289 transferred script bytes. The production build exercises the closed Auth gate, so the development sample does not establish production performance. Native-language terminology review and hands-on assistive-technology testing remain open.

Frontend ESLint, TypeScript, 86 Vitest tests and the Next.js production build passed. The full production Chromium regression suite recorded 84 passes and 21 intentional project skips. After the reflow adjustment, the final build passed all 18 focused foundation cases. The development browser suite passed its local two-account scenario separately.

## Start the apps for manual dashboard review

Start the lightweight stack if it is stopped. Use two PowerShell terminals at the repository root. Run this block in each terminal to capture the checkout-verified loopback publishable key without printing it.

```powershell
$env:DOCKER_HOST = 'npipe:////./pipe/docker_engine'
Remove-Item Env:DOCKER_CONTEXT -ErrorAction SilentlyContinue
Push-Location backend
try {
    $localKey = & .\.venv314\Scripts\python.exe -c "from scripts.smoke_local_supabase_auth import read_cli_key; print(read_cli_key())"
    if ($LASTEXITCODE -ne 0 -or $localKey -cnotmatch '^sb_publishable_[A-Za-z0-9_-]+$') {
        throw 'Could not read the verified local publishable key.'
    }
} finally {
    Pop-Location
}
```

In the backend terminal, use the existing ignored restricted database password and the Windows-compatible API runner.

```powershell
$env:CEYLON_ENVIRONMENT = 'development'
$env:CEYLON_LOCAL_AUTH = 'true'
$env:CEYLON_LOCAL_SUPABASE_URL = 'http://127.0.0.1:54321'
$env:CEYLON_LOCAL_SUPABASE_PUBLISHABLE_KEY = $localKey
Set-Location backend
.\.venv314\Scripts\python.exe -m scripts.run_local_api
```

In the frontend terminal, use the same verified gateway and key.

```powershell
$env:NODE_ENV = 'development'
$env:NEXT_PUBLIC_CEYLON_LOCAL_AUTH = '1'
$env:NEXT_PUBLIC_LOCAL_SUPABASE_URL = 'http://127.0.0.1:54321'
$env:NEXT_PUBLIC_LOCAL_SUPABASE_PUBLISHABLE_KEY = $localKey
$env:CEYLON_API_ORIGIN = 'http://127.0.0.1:8000'
Set-Location frontend
npm.cmd run dev -- --hostname 127.0.0.1
```

Use `http://localhost:3000/register` with a unique disposable `@example.test` address and confirm the code at `http://127.0.0.1:54324`. Sign in, save the display profile on `/account`, complete both sections on `/onboarding`, and review the saved business and objectives on `/dashboard`. Reload, sign out, and sign in again. Use the desktop sidebar and mobile drawer to move between Overview and Account. Review all three languages and the light, dark and system appearances.

## Verify the dashboard browser flow

With the correctly configured apps running, use this command from `backend/`. The runner checks the local services and captures the local key in memory. It retains exact disposable records for separately approved cleanup. Omit `--reuse-servers` to let the verifier start its own apps when ports 3000 and 8000 are free.

```powershell
.\.venv\Scripts\python.exe -m scripts.verify_local_onboarding_browser --local-disposable --keep-fixtures --reuse-servers
```

The browser saves dashboard screenshots under the ignored `frontend/test-results/dashboard-review/` directory. The live route is verified in local development. A production build keeps local Auth closed, so the production smoke verifies the private retry state and does not measure a signed-in dashboard. Native-language terminology, hands-on assistive technology, production performance and hosted deployment verification remain open. Step 5.6 can use the existing revision-checked business update operation when it adds the editor.

The Step 5.5 checks passed ESLint, TypeScript, the production build, 108 Vitest cases, and 87 production Chromium cases with 21 intentional skips. The previously reported account-menu test recurred during pointer-driven jsdom runs. The final test uses keyboard activation and still checks the logout request and visible failure feedback. Review pointer interaction coverage during Step 5.7.

The passing live Chromium scenario used two independent synthetic accounts. It verified both saved and omitted optional answers, direct account access, sign-out and fresh sign-in, owner isolation, and a same-answer retry returning `200` after the first committed `201` response was withheld. It checked all three locales from 320px to 1920px, 200% text at 320px and 1024px, dashboard drawer focus, and appearance persistence. One 1440px development dashboard reload with browser caching disabled measured a layout shift score of 0.00058 and 1,310,420 transferred JavaScript bytes.

The approved cleanup removed four exact synthetic accounts from the passing run and earlier attempts, along with their four display profiles, four businesses and four Mailpit messages. The three designated fixtures and unrelated Auth user, profile and business records matched the cleanup baseline. All ten unrelated Mailpit messages matched.

## Verify local business settings

Use the [process-only startup](#start-the-apps-for-manual-dashboard-review) if the two apps are stopped. A reviewer with an existing confirmed business can sign in at `http://localhost:3000/login` and open `/settings` from the workspace. Open the business editor, change a field, save, and use Overview to verify the saved business. Reload the editor to confirm persistence. Use English, Sinhala and Tamil and the existing light, dark and system appearances. Two open editor tabs can be used to review the stale-revision message and the explicit choice to replace a draft with the latest saved version.

For automated local verification, run from `backend/`.

```powershell
.\.venv\Scripts\python.exe -m scripts.verify_local_onboarding_browser --local-disposable --keep-fixtures --reuse-servers
```

Step 5.6 passed ESLint, TypeScript, the production build, 128 Vitest cases, and 90 production Chromium cases with 21 intentional skips. The live two-account Chromium scenario passed settings access, initial field population, revision advancement, an equivalent update with stable metadata, stale conflict with draft preservation, explicit reload, a lost browser update response recovered by a fresh read, dashboard synchronization, and owner isolation. The live editor checked 320, 375, 768, 1024 and 1440px, including 200% text at 320px in each locale. Screenshots are in the ignored `frontend/test-results/settings-review/` directory.

Approved cleanup removed three exact disposable Auth identities, profiles, businesses and Mailpit messages. Unrelated database rows, including the designated and manual-review accounts, matched their pre-cleanup fingerprints. Eleven unrelated Mailpit messages matched. Native-language terminology, hands-on assistive-technology testing, signed-in production performance and hosted verification remain open. The pointer-driven account-menu investigation stays in Step 5.7.

## Phase 05 final integration verification

Fresh verified password login routes a missing display profile to `/account`, an incomplete business to `/onboarding` and a completed business to `/dashboard`. General settings requires the display profile. The business editor requires completed onboarding. Next.js and FastAPI independently enforce ordinary-session admission, and the account snapshot and business mutations use private no-store handling and owner-scoped PostgreSQL transactions. Public registration, verification, login and recovery routes retain their existing scope. Planned capabilities remain inactive.

Use the [process-only local startup](#start-the-apps-for-manual-dashboard-review) and the [business settings browser command](#verify-local-business-settings) with `--keep-fixtures` for verification that requires separate cleanup approval. The workspace Playwright configuration can run by itself on port 3101 from `frontend/` when the app’s development server is stopped.

```powershell
npm.cmd run test:e2e -- --config playwright.workspace.config.ts
npm.cmd run test:e2e -- --config playwright.workspace.config.ts --grep 'account menu' --repeat-each=10
```

The old jsdom test queried the menu before Base UI’s scheduled mouse-open frame could commit. In 30 simulations, the immediate query found the logout item twice and the asynchronous query found it every time. The corrected test uses a pointer and waits for the item. Chromium also found that the Account link left the popup open after navigation by mouse or touch. Base UI’s link item keeps the popup open by default, so the Account link now opts into closing on selection. The workspace suite passed all seven cases. Ten additional repetitions each for mouse, touch and keyboard passed. The editor still confirms explicit Cancel, preserves drafts across language and appearance changes and revision conflicts, and registers the browser’s before-unload protection while dirty. Sidebar links can discard the draft, so use Save or Cancel before leaving that way.

The four local migration ledger entries match the repository. The current profile runtime and business catalog verifiers passed. The historical role-only verifier expects the pre-grant state. The running OpenAPI document exposes the protected success schemas and the strict business replacement envelope. Its older account and profile operations list success responses only, while their runtime authorization and failure behavior is covered by the regression suite and API contract.

Final checks passed ESLint, TypeScript, the production build, 128 Vitest tests, Python dependency consistency, Ruff lint and format, and 363 Pytest tests. Chromium passed 90 production cases with 21 intentional project skips. Sixteen skip duplicate timing, pointer and viewport checks, four restrict swipe checks to the touch project, and one omits a tablet run covered by the mobile and desktop themed layouts. The mobile language-menu test now waits for initial keyboard focus and passed ten focused repetitions. English, Sinhala and Tamil each have 554 matching keys and interpolation variables.

The live browser lifecycle passed with two independent disposable accounts. It covered registration and Mailpit confirmation, fresh login, profile and onboarding, equivalent replay, the dashboard and settings, editor conflicts and lost-response recovery, reload, isolation, and logout. The logout test checks visible failure feedback after an intercepted request and then performs real logout. Anonymous and ordinary-session Data API reads of both profile tables returned the expected permission denial. Excluding the exact disposable accounts from both attempts, the pre-existing Auth, profile and business fingerprints and all eleven unrelated Mailpit messages matched the pre-run baseline.

One local 1440px development dashboard reload with browser caching disabled measured 0.00058 layout shift and 1,310,428 transferred script bytes. A separate local production-build retry screen at the same width measured 0.00047 layout shift and 280,207 transferred script bytes with private no-store. The production sample used the closed local Auth gate. Signed-in production behavior and deployed field performance remain to be measured.

Phase 05 is ready for a reviewed pull request to `develop` after technical approval. GitHub pull request CI and merge are pending. Hosted migration, deployment, backup and recovery readiness, native-language terminology, hands-on assistive-technology testing, signed-in production performance, cross-browser coverage and production treatment of the development showcase and auth preview remain release requirements.

## Phase 06 final integration verification

The project owner granted technical approval for the Step 6.7 local integration and regression results. Verification ran on `feature/product-management-portfolio` at the Step 6.6 baseline `8e17111`. Docker Desktop, local Supabase Auth and PostgreSQL, private Storage, Mailpit, FastAPI and Next.js were running on the established loopback stack. FastAPI returned HTTP 200 for health and generated OpenAPI with 16 paths. The seven migration ledger versions matched the repository and the complete ledger fingerprint matched before and after live testing.

The full backend suite passed 418 Pytest tests. Dependency consistency, Ruff lint and Ruff format passed. Pytest reported the existing Starlette test-client deprecation warning. Frontend ESLint, TypeScript, all 170 Vitest tests and the production build passed. The first Vitest run found two locale-contract failures for the intentionally shared Ceylon Global AI brand name. The test now requires that exact name for the showcase platform key in English, Sinhala and Tamil. All other locale checks remain in place across 887 keys per locale.

Production Chromium passed 96 tests with 21 intentional project skips and zero failures. Sixteen skips avoid duplicate single-context timing, pointer or viewport tests, four reserve swipe tests for the mobile touch project, and one omits the duplicate tablet layout. A built-app browser check found zero Next.js development indicators across landing, login, registration and an invalid showcase route. The seven workspace Chromium cases passed, including keyboard, mouse and touch navigation, focus, reduced motion, light, dark and system appearance, and reflow in English, Sinhala and Tamil at 200% text size. The signed-in onboarding and settings scenario passed with its optional screenshot captures disabled. A focused browser check passed 18 route and viewport combinations for the catalogue, product detail and editor, portfolio, review and anonymous showcase at 375, 768 and 1440 px. Playwright reported the non-blocking Node color-environment warning.

The two isolated accounts exercised signup confirmation, ordinary login and protected routing, profile setup, business onboarding, dashboard, revision-safe settings, logout and ownership isolation. The focused Mailpit check matched the signup and recovery messages to the designated synthetic recipient, completed both workflows, and verified fresh password login after recovery. Resuming the lifecycle with the same accounts required additional recovery messages. The historical absence of 11 messages predates Step 6.6 and remains unexplained.

The same live journey checked exact decimal values, product edits and optional field clearing, activation, catalogue search, filtering and pagination, detail rendering, image validation, owner-only WebP delivery, primary image selection, ordering, replacement, removal, archival and restore. The portfolio check verified draft initialization, copy, item order, cover, revision conflicts, private preview, exact approval, stale unused approval rejection, stable URL, isolation of draft edits and publication of an updated edition. Explicit withdrawal and source archival each made the corresponding buyer page and approved image URL unavailable. The public response matched the allowlist, the approved image bytes matched the authorized private image, and buyer HTML omitted production costs, private identifiers, internal Storage paths and credential fields.

The final-schema read-only catalog checks verified the restricted roles, owner-scoped policies, column grants, same-business foreign keys, separate publication reader and private bucket. The historical profile and draft catalog checks were evaluated in memory against the approved additional Phase 06 dependencies and slug-read grant. No historical SQL or grants changed. Live probes observed 16 direct Data API denials and three direct Storage denials, alongside cross-owner product, image, portfolio and business checks.

A fresh baseline and post-run comparison matched the manual-review account, profiles, active scarf, original private image SHA-256, stable slug, draft revision 4, published source revision 3 and its approved image mapping. The three historical fixtures, unrelated row and Storage metadata fingerprints, original volume, private bucket, migration ledger and six existing manifest hashes also matched. The older Auth fingerprint difference remains unresolved at field level.

The ignored `frontend/tests/products/test-results/step-6.7/cleanup-candidates.json` records two Auth accounts and identities, two display profiles, two businesses, two products, four image rows and four private objects, including two retired images, one portfolio draft with one remaining selection and six exact Mailpit messages. It records three withdrawn editions and their six former asset mappings. Zero current editions, mappings, pending image reservations, sessions and refresh-token records remained. Fixture maintenance stays deferred under the existing Storage grace period.

Phase 06 completed local verification. The frontend and backend GitHub CI jobs passed, and PR #7 merged into `develop` at `b6f3ca47bec0448587c410502c36c7dacd31ef3f`. The existing CI workflow covers the frontend lint, type, unit, build and production Chromium checks and the backend dependency, lint, format and Pytest checks without checked-in credentials or local environment files. Firefox and WebKit, native-speaker Sinhala and Tamil terminology review and hosted rollout remain pending. [Pull request](https://github.com/ThevinduDha/Ceylon-Global-AI/pull/7) · [GitHub CI](https://github.com/ThevinduDha/Ceylon-Global-AI/actions/runs/48012276662)

## Step 7.2 local evidence foundation

Supabase CLI 3.5.0 applied [migration 20261208160000](../../supabase/migrations/20261208160000_create_evidence_foundation.sql) on the existing loopback PostgreSQL 17.12 stack after a rollback rehearsal. The ledger has eight entries. pgvector 0.8.2 is available in the local image and remains uninstalled. Step 7.6 owns extension setup, embedding storage and vector dimension selection. Future embeddings will reference the stable chunk ID and its exact document version, together with the model revision and embedding profile.

The private `evidence` schema contains nine tables for the source registry, ingestion runs, listings, market observations, country trade observations, quality results, knowledge documents, document versions and citation chunks. PostgreSQL constraints enforce source and run relationships, evidence classification, replay keys, exact decimals, run completion and version identity. The `cgai_evidence_writer` capability can load evidence and update selected lifecycle fields. The `cgai_evidence_reader` capability can select three observed-only projections that recheck current rights. Both are `NOLOGIN`, and there is no provisioned ingestion or evidence-reader login in this step. The local migration administrator has the default admin-only membership without inherit or set-role access. Existing application roles have no evidence grants and the schema is outside the Data API exposure list.

The migration seeds ten source decisions. Etsy and eBay remain pending. World Bank WDI is limited to three approved indicators. The first project API verification is recorded in Step 7.3 below. UN Comtrade remains deferred. EU knowledge versions need document-level clearance, and Sri Lankan guidance remains link-only. Synthetic rows are isolated from ordinary evidence reads. [Source assessment](../architecture/phase-07-source-assessment.md) · [Data contracts](../../backend/app/schemas/evidence.py) · [Deterministic fixtures](../../backend/tests/fixtures/synthetic_evidence.json)

From `backend/`, run the focused verifier on the established local Docker stack. Use `--rehearse` only before applying the migration. The verifier inserts synthetic records inside a transaction that rolls back.

```powershell
.\.venv\Scripts\python.exe -m scripts.verify_local_evidence
.\.venv\Scripts\python.exe -m pytest -q tests/test_evidence.py tests/test_profile_database.py tests/test_health.py
```

The rehearsal and installed-schema checks passed, including replay, exact decimals, missing values, citation versions, source denial and effective privileges. Anonymous and authenticated Data API reads and writes returned HTTP 406 with `PGRST106`. All 55 focused Pytest cases passed, as did Ruff lint and format, dependency consistency and FastAPI startup. Health and OpenAPI responded with HTTP 200, with 16 OpenAPI paths. Only the source registry records persisted in the new schema.

Pre- and post-migration fingerprints matched for all seven historical ledger rows, the manual-review account and profiles, the active Ceylon Indigo Batik Scarf and original private image bytes, draft revision 4, published source revision 3, the stable showcase slug and the approved image mapping. The three designated historical accounts, existing business and Storage records, database volume, private bucket, seven ignored cleanup manifests and two ignored environment files also matched. Historical Auth and Mailpit findings remain documented above. The project owner granted technical approval for the locally verified Step 7.2 implementation.

## Step 7.3 local Bronze ingestion

From `backend/`, use the existing virtual environment and the verified loopback stack. Only `world-bank` without `--dry-run` makes external requests. Dry runs check the live registry without creating a database row or artifact. Marketplace commands exit 3 before HTTP. The WDI client uses the official HTTPS endpoint, verifies TLS, declines redirects and bounds pagination, responses, timeouts and retries.

```powershell
.\.venv\Scripts\python.exe -m scripts.ingest_evidence source world-bank-wdi
.\.venv\Scripts\python.exe -m scripts.ingest_evidence marketplace etsy
.\.venv\Scripts\python.exe -m scripts.ingest_evidence marketplace ebay
.\.venv\Scripts\python.exe -m scripts.ingest_evidence world-bank --dry-run
.\.venv\Scripts\python.exe -m scripts.ingest_evidence world-bank --countries LKA USA GBR DEU FRA AUS --start-year 2021 --end-year 2025
.\.venv\Scripts\python.exe -m scripts.ingest_evidence synthetic --seed 73 --listings 300 --observations 3 --reference-date 2026-12-08
.\.venv\Scripts\python.exe -m scripts.ingest_evidence run b7113e24-025c-438f-af36-3ed996f2dead
.\.venv\Scripts\python.exe -m scripts.ingest_evidence artifact world_bank b7113e24-025c-438f-af36-3ed996f2dead
.\.venv\Scripts\python.exe -m scripts.ingest_evidence artifact market 8d8e29d3-64f4-4d22-a4c9-3902a1dd6619
```

The dedicated `cgai_ingestion_login` inherits only `cgai_evidence_writer` with no membership administration or SET ROLE grant. Its generated local secret is in ignored `backend/.env.ingestion` under `CEYLON_EVIDENCE_DB_PASSWORD`. For another approved local installation, use the administrative psql session documented above. Create that role with `NOLOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`, grant `cgai_evidence_writer` with `ADMIN FALSE, INHERIT TRUE, SET FALSE`, and grant CONNECT on `postgres`. Set SCRAM with `SET LOCAL password_encryption = 'scram-sha-256'` in a transaction, set the unique password with the hidden `\password cgai_ingestion_login` prompt, then enable LOGIN and commit. Save the same value in the ignored file with an editor and keep it out of shell arguments and logs.

Source identity, active status, current permission revision, collection, retention, analytics, expiry and attribution are checked before collection and again before processing or writing. Original WDI bytes and canonical synthetic JSON live in ignored SHA-256-addressed blobs under `data/raw/world_bank/` and `data/synthetic/market/`. Each run has a UUID-named manifest. Blob files are published atomically and the manifest is written last. A verified manifest and matching succeeded run checkpoint identify completed raw input. The writer records the digest in the existing checkpoint grant. Transformation and loading remain pending and their counters remain zero. For a stopped run with a complete manifest, `recover <group> <run-id>` verifies the current rights and hashes and finalizes the existing run without HTTP. An incomplete manifest cannot be recovered by that command.

On 8 December 2026 at 15:34 Sri Lanka time, the CLI retrieved WDI source 2 from `https://api.worldbank.org/v2/country/LKA;USA;GBR;DEU;FRA;AUS/indicator/{indicator}` using JSON, page 1, 100 rows per page and 2021–2025. Three requests returned HTTP 200. Each series returned 30 rows across all five years. The source reported a last update of 11 November 2026. The run has 90 rows. The United States trade-share value for 2025 remains null. The original registry decision records the Step 7.2 assessment, and the run manifest records the later live verification. Attribute the World Bank, WDI and the providers named in each indicator's metadata. These rows are aggregate trade context. [API syntax](https://datahelpdesk.worldbank.org/knowledgebase/articles/898581-api-basic-call-structures) · [Reuse terms](https://data.worldbank.org/summary-terms-of-use) · [Exports metadata](https://databank.worldbank.org/metadataglossary/world-development-indicators/series/BX.GSR.MRCH.CD) · [Imports metadata](https://databank.worldbank.org/metadataglossary/world-development-indicators/series/BM.GSR.MRCH.CD) · [Trade share metadata](https://databank.worldbank.org/metadataglossary/world-development-indicators/series/NE.TRD.GNFS.ZS)

| Artifact | Null rows | SHA-256 |
| --- | ---: | --- |
| `BX.GSR.MRCH.CD.p1` | 0 | `e479518212da4b82f25cc151748dc793d9f72c8c4b32b0cce2abe08d4506fcb2` |
| `BM.GSR.MRCH.CD.p1` | 0 | `93026607670a4743f6816dbaa98ae3a4d9747de1236c1f6531b26d97c63de3c2` |
| `NE.TRD.GNFS.ZS.p1` | 1 | `0bd39c2f5146ab1c763f66da82ba6f299bf8936be5c84100e62172107888a784` |
| WDI bundle | 1 | `769df16ea2143d95b79294167bbae992998b39fb378d38f11e5b4c7a7afe2ca5` |
| Synthetic bundle | — | `cdfae898716a2f4e70da385fce0ab89b026ed8ce97efedd87213c9b453bea20d` |

The synthetic replay reused all three content blobs. Both runs generated 300 listings, 900 historical observations and a separate 13-case validation fixture. Listings include 90 scarves, 60 batik clothing items, 60 bags, 45 cushion covers and 45 table textiles, with 60 listings in each of the five fictional markets. The live WDI and two synthetic runs are the three new durable database records. A restricted login check denied Auth, artisan product, portfolio and Storage reads, registry writes and unauthorized role switching. Failed run and permission-transition probes rolled back. The 58 focused Pytest cases, Ruff lint and format, dependency check and local evidence SQL verifier passed.

The before-and-after checks matched all eight ledger entries, ten source decisions, existing application records, the active manual-review scarf and original private image, draft revision 4, published source revision 3 and showcase mappings. The three historical fixtures, database and Storage volumes, private bucket, two existing environment files and seven cleanup manifests also matched. The project owner granted technical approval for the locally verified Step 7.3 implementation.

## Step 7.4 local evidence ETL

The Silver pipeline checks the existing Bronze run, manifest, bundle and blob hashes, format, record counts, source policy and classification. It uses standard-library JSON with `Decimal`, existing Pydantic contracts and Psycopg. Transformations make no external requests. Ignored `data/processed/evidence/` contains content-addressed JSON, per-input Silver manifests and per-load quality reports. Silver metadata preserves source revision, attribution and Bronze provenance. Quality rows reference the source blob and row index. The loader derives the expected Silver bytes again from authorized Bronze before inserting. WDI uses `silver-v2` after the precision correction. Synthetic market artifacts remain on `silver-v1`.

From `backend/`, use the existing restricted ingestion login.

```powershell
$wdi = 'b7113e24-025c-438f-af36-3ed996f2dead'
$market = '8d8e29d3-64f4-4d22-a4c9-3902a1dd6619'
$equivalent = '56362b24-6c12-4b5b-9415-05cbdedef88a'
.\.venv\Scripts\python.exe -m scripts.etl_evidence inspect $wdi
.\.venv\Scripts\python.exe -m scripts.etl_evidence run $wdi --dry-run
.\.venv\Scripts\python.exe -m scripts.etl_evidence quality $market
.\.venv\Scripts\python.exe -m scripts.etl_evidence run $wdi
.\.venv\Scripts\python.exe -m scripts.etl_evidence run $market
.\.venv\Scripts\python.exe -m scripts.etl_evidence processed $market
.\.venv\Scripts\python.exe -m scripts.etl_evidence replay $wdi
.\.venv\Scripts\python.exe -m scripts.etl_evidence replay $market
.\.venv\Scripts\python.exe -m scripts.etl_evidence transform $equivalent
.\.venv\Scripts\python.exe -m scripts.etl_evidence replay $equivalent
```

Use `transform` to persist Silver without loading and `load` to load verified Silver. After an initial load, use `replay` for a rollback-only check. The writer takes a transaction-scoped lock per source and inserts listings before observations. On uniqueness conflicts it compares stored and incoming validated evidence. An exact match keeps the first persisted lineage. Same-key changed content rolls back the batch and records a sanitized quarantined conflict in the failed attempt. A later valid observation or WDI source revision has its own key. A failed or interrupted run can be retried as a new attempt. Success is recorded in the transaction that commits evidence and quality data. The Step 7.3 runs remain immutable.

Quality counts reconcile input as accepted, rejected, quarantined or exact input replays. Warnings are additional outcomes on accepted rows. Rules cover source and dataset provenance, required identity, pilot taxonomy, units, currency, finite money, exact scale, timestamps, listing relationships and duplicate content. The 13 cases in the isolated fixture matched their expected outcomes and were evaluated without Gold writes. Unknown price, missing optional attributes and the missing trade value triggered warnings. Zero shipping, exact precision and separate history remained valid. The exact duplicate counted as a replay. Unsupported currency, invalid unit, invalid timestamp and missing identity were rejected. Inconsistent provenance and the restricted source case were quarantined.

| Initial capture | Input | Loaded | Quarantined | Rejected | Warnings | Silver bundle SHA-256 |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| WDI | 90 | 65 | 25 | 0 | 1 | `b0fbef36e97059f573ed365fd3c1c047e4c2a6ad4bd7ecc7210d8782be59873c` |
| Synthetic | 1,200 | 1,200 | 0 | 0 | 0 | `7cc9747463e904e33b62624af196d004b77b3d9b1eb219c49826bf70449e4f9f` |

The WDI Bronze input contains 89 supplied values and one valid null for US trade share in 2025. Of the supplied values, 25 trade-share values require 13 fractional digits. The original 12-place SQL and Python checks prevented exact storage and the `silver-v1` run quarantined them. The raw values, row references and historical quality outcomes were preserved.

The initial runs `8978218a-54d9-4eb8-af0f-8e7c3a9d6198` and `499a9829-f9d1-49d8-b971-e0c617d78bc5` inserted 65 WDI rows, 300 synthetic listings, 900 synthetic observations and 1,291 quality results. Synthetic listings include 90 scarves, 60 clothing items, 60 bags, 45 cushion covers and 45 table textiles, with 60 listings per fictional market. Every listing has three historical observations. Currency counts by observation were AUD 180, EUR 360, GBP 180 and USD 180.

Replaying WDI and both synthetic manifests inserted zero records and preserved stored row fingerprints. All loaded numeric values matched Silver exactly. Rollback-only conflict and foreign-key probes left no partial rows and a corrected retry succeeded. The observed reader returned 65 WDI rows and zero synthetic listings. Anonymous and authenticated Data API reads and writes were denied. Future demo access requires a separately reviewed synthetic reader.

All 82 initial focused Pytest cases passed, along with Ruff lint and format, dependency consistency and the rollback-only evidence SQL verifier. The initial 43 preservation comparisons matched.

### Trade precision correction

[Migration 20261209130000](../../supabase/migrations/20261209130000_expand_trade_indicator_scale.sql) raises the trade-only scale check to 18 and keeps the existing magnitude range of ±999,999,999,999,999,999. The column remains unconstrained `numeric`, which avoids implicit PostgreSQL scale rounding. The 18-place limit fits the measured 13-place maximum with room for later source revisions. The Python validation and WDI ETL use the same scale. The reader projection, indexes, market money contract and privileges retain their previous definitions.

The rollback rehearsal preserved old rows and catalog definitions, round-tripped 18-place values, and denied 19-place values and integer overflow. Supabase CLI 3.5.0 applied the single migration on loopback PostgreSQL 17.12. There are now nine ledger entries. pgvector 0.8.2 is available and uninstalled.

The `silver-v2` reprocessing run `3b15153e-9d06-4efc-a15a-a7852149deeb` used the original WDI Bronze manifest. It accepted 90 rows, reconciled 65 equivalent existing records and inserted 25. The Silver bundle SHA-256 is `f3e6d6e6f8a984768f5c81854b314c4266f4baaa93350669171094ea47328032`. All 89 numeric values match Bronze exactly, including the 25 rows with 13 fractional digits. The US 2025 null remains valid. The 25 historical quarantine results match the corrected acceptance results by Bronze blob and row key. The corrected run added 91 quality results, bringing the total to 1,382 across six runs, including three immutable Bronze runs. The 300 synthetic listings and 900 observations were preserved.

Corrected replay matched all 90 existing WDI records and inserted zero. The observed reader returned 90 WDI records and zero synthetic market records. Anonymous and authenticated Data API denial and restricted ingestion access passed. All 55 affected Pytest cases passed, along with Ruff lint and format, dependency consistency and the rollback-only verifier. The 48 preservation comparisons and all 14 historical Silver file hashes matched. Step 7.4 was approved and pushed at `115e74c`.

## Step 7.5 local official knowledge ingestion

The corpus contains two reviewed English EU legal consolidations. The [EUR-Lex notice](https://eur-lex.europa.eu/content/legal-notice/legal-notice.html?locale=en) licenses EU-owned consolidated text under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and refers to [Commission Decision 2011/833/EU](https://eur-lex.europa.eu/eli/dec/2011/833/oj/eng). The document review on 9 December 2026 cleared local acquisition and retention of the pinned manifestations, text extraction, normalization, chunking, indexing and internal citation. Attribute the EU and EUR-Lex, link the edition and license, and disclose extraction and segmentation. Consult the original Official Journal acts for the authentic legal text. Access2Markets packaging guidance, EDB, Sri Lanka Customs and Department of Commerce remain link-only. The existing source registry permission revision remains `step-7.1`.

The EUR-Lex web responses returned HTTP 202 during the access check. The two original XHTML manifestations were then retrieved over HTTPS through the Publications Office's documented [CELLAR REST API](https://op.europa.eu/en/web/cellar/cellar-data/publications). The client verifies TLS, limits responses to 2 MiB and allows only the pinned manifestation redirect, using its HTTPS endpoint. Only `retrieve` without `--dry-run` makes external requests. The CLI uses the existing restricted loopback ingestion login.

| Edition | Original publication and application | Retrieval (Sri Lanka time) | Text sections and chunks |
| --- | --- | --- | --- |
| [Regulation (EU) No 1007/2011](https://eur-lex.europa.eu/eli/reg/2011/1007/2018-02-15/eng), `32011R1007`, consolidation `02011R1007-20180215` | 18 October 2011 and 8 May 2012 | 9 December 2026 at 19:12:19 | 36 sections and 43 chunks |
| [Regulation (EU) 2023/988](https://eur-lex.europa.eu/eli/reg/2023/988/2026-05-29/eng), `32023R0988`, consolidation `02023R0988-20260529` | 23 May 2023 and 13 December 2024 | 9 December 2026 at 19:12:21 | 56 sections and 79 chunks |

| Capture | Bronze XHTML SHA-256 | Silver bundle SHA-256 |
| --- | --- | --- |
| Textile labelling | `54409c4de555446a460f51222722bcb9be60d4f08975694ff6729ff25f3d0008` | `22967966c0ec49cd535aff42716369fed4821fd86e9d5b987fd04f6ba4698923` |
| General product safety | `e780aaafb7e5da0b0d7db3928a949e1e4e6706816d760a2ec952710ec7fe986e` | `ca5028050a6408b917c346b00bb1027ad291fe1fc70fc48638d4f3a9042bc7cd` |

The standard-library XHTML extractor uses the official act container and reviewed article and annex inventories. It preserves headings, article and annex labels, Unicode, paragraphs, lists and table cells. The raw textile edition contains embedded statutory figures. Annexes I and VIII were quarantined from text retrieval to avoid incomplete figure-dependent passages. The ancillary legislative statement was excluded with a warning. The corpus is scoped to articles and annexes and preserves the source language. Each chunk cites the edition, exact article or annex, source block range and a verified HTML anchor where unique. No HTML page numbers are assigned. The default target is 320 words, with a 500-word cap and up to 45 words of overlap at a block boundary. These are word counts. Comparison samples matched Textile Article 14 and Product Safety Article 19 against the source XHTML.

From `backend/`, use the existing virtual environment. The listed raw IDs already exist locally. Use `retrieve <document>` for a fresh authorized capture when needed, and pass its run ID to the later commands.

```powershell
$textiles = '4339bfcb-d2d8-42cf-841b-53f097725179'
$safety = 'dffb5e5b-49fa-4686-82ef-22d9dfed7e9b'
.\.venv\Scripts\python.exe -m scripts.ingest_knowledge candidates
.\.venv\Scripts\python.exe -m scripts.ingest_knowledge source eu-textiles
.\.venv\Scripts\python.exe -m scripts.ingest_knowledge retrieve eu-textiles --dry-run
.\.venv\Scripts\python.exe -m scripts.ingest_knowledge raw eu-textiles $textiles
.\.venv\Scripts\python.exe -m scripts.ingest_knowledge validate eu-textiles $textiles
.\.venv\Scripts\python.exe -m scripts.ingest_knowledge process eu-textiles $textiles
.\.venv\Scripts\python.exe -m scripts.ingest_knowledge citations eu-textiles $textiles
.\.venv\Scripts\python.exe -m scripts.ingest_knowledge load eu-textiles $textiles
.\.venv\Scripts\python.exe -m scripts.ingest_knowledge replay eu-product-safety $safety
.\.venv\Scripts\python.exe -m scripts.ingest_knowledge status e1f3b5a9-0ff2-469a-a1de-581167ec1ba6
```

Bronze files are under ignored `data/raw/knowledge/`. Silver files and manifests are under ignored `data/knowledge_base/processed/`. Loads compare Silver against verified Bronze and commit document, version, chunk, quality and successful run status together. Exact replay verifies stored metadata and every chunk. Same-edition byte conflicts fail closed. A reviewed newer applicable edition can supersede an active edition in one transaction. Unknown applicability is recorded as draft. An exact replay never restores withdrawn or superseded content. Review new source editions and rights before admitting them.

Gold contains two documents, two active versions and 122 chunks. Two Bronze captures and two Gold loads bring the run count to ten. The new loads added 95 quality outcomes, including 92 accepted sections, two quarantines and one warning. The two replays inserted zero rows. All chunk hashes and both citation samples matched. Foreign-key failure rolled back the prior write. Reader tests excluded superseded, withdrawn, rights-restricted and synthetic market records. Direct anonymous and authenticated Data API reads and writes were denied.

All 110 focused Pytest cases, Ruff lint and format, dependency consistency and the rollback-only SQL verifier passed. The existing WDI, synthetic, historical quality, registry, raw and Silver artifacts, manual-review records, original image, portfolio, storage and ignored configuration fingerprints matched. At Step 7.5 completion, PostgreSQL 17.12 had nine ledger entries and pgvector 0.8.2 was available for installation. The project owner granted final technical approval for the locally verified Step 7.5 implementation. The two reviewed EU editions were searchable as text. Embedding permission remained disabled at this checkpoint.

## Step 7.6 local official vector retrieval

The 9 December 2026 local deployment used Windows 11, an i5-12500H, 15.7 GiB RAM, an RTX 3050 Ti with 4 GiB VRAM, Docker Desktop 29.10.1 on WSL2, PostgreSQL 17.12 and Python 3.10.6. Free disk was 27.12 GiB. The user freed memory after the 0.87 GiB preflight, and 1.58 GiB was available at inference launch. The run used CPU inference with two Torch threads and one passage per batch.

The [vector migration](../../supabase/migrations/20261209160000_create_knowledge_vector_retrieval.sql) passed a rollback rehearsal, including denied retrieval without grants and invalid vector dimension handling. Supabase CLI 3.5.0 applied migration `20261209160000` to `127.0.0.1:54322`. pgvector 0.8.2 is installed in `extensions`, and the ledger has ten entries. The two [edition grants](../architecture/phase-07-source-assessment.md#step-76-scoped-embedding-grant) use `step-7.6-eu-embeddings-v1` and cover 43 textile and 79 product-safety chunks. Only the scoped EUR-Lex registry flag changed. The source and document revision `step-7.1` remains recorded.

From `backend/`, install the optional CLI runtime and explicitly download the reviewed candidate if the verified cache is missing. FastAPI and ordinary backend CI use their existing dependency files. PyTorch is BSD-3-Clause, Transformers, Hugging Face Hub, Tokenizers and safetensors are Apache-2.0, and NumPy is BSD-3-Clause. The Windows CPU wheel is about 114 MB. The complete model bundle uses about 488 MB. [PyTorch CPU builds](https://pytorch.org/get-started/previous-versions/) · [Optional requirements](../../backend/requirements-embeddings.txt) · [Pinned MIT-licensed E5 model](https://huggingface.co/intfloat/multilingual-e5-small/tree/614241f622f53c4eeff9890bdc4f31cfecc418b3)

```powershell
.\.venv\Scripts\python.exe -m pip install --index-url https://download.pytorch.org/whl/cpu --only-binary=:all: torch==2.10.0+cpu
.\.venv\Scripts\python.exe -m pip install --only-binary=:all: -r requirements-embeddings.txt
.\.venv\Scripts\python.exe -m scripts.retrieve_knowledge models
.\.venv\Scripts\python.exe -m scripts.retrieve_knowledge authorization
$env:HF_HUB_DISABLE_XET = '1'
.\.venv\Scripts\python.exe -m scripts.retrieve_knowledge download-model --model e5-small
$env:HF_HUB_OFFLINE = '1'
$env:TRANSFORMERS_OFFLINE = '1'
.\.venv\Scripts\python.exe -m scripts.retrieve_knowledge tokenize --corpus fictional
.\.venv\Scripts\python.exe -m scripts.retrieve_knowledge evaluate --corpus fictional --split development
.\.venv\Scripts\python.exe -m scripts.retrieve_knowledge evaluate --corpus fictional --split held-out
```

Model files are cached outside the checkout under `~/.cache/cgai-embeddings/`. The CLI uses only the pinned safetensors bundle, verifies the weight SHA-256 and keeps remote code disabled. Inference loads the cached model and tokenizer locally. Fictional evaluation and routine automated tests use original fixture text.

The pinned multilingual-e5-small CPU run indexed six original fictional passages, each 41–59 tokens, with a 45.5 median and 59 p95. It used two Torch CPU threads and batches of two. Each evaluation split had nine queries, six answerable and three out of corpus. The held-out results below have two answerable queries per language, with draft translations.

| Held-out group | Semantic Recall@1 / @3 / @5 | Semantic MRR@5 | Lexical Recall@1 / @3 / @5 |
| --- | --- | ---: | --- |
| English | 1.00 / 1.00 / 1.00 | 1.00 | 1.00 / 1.00 / 1.00 |
| Sinhala | 0.50 / 1.00 / 1.00 | 0.67 | 0.00 / 0.00 / 0.00 |
| Tamil | 0.50 / 0.50 / 1.00 | 0.60 | 0.00 / 0.00 / 0.00 |
| Overall | 0.67 / 0.83 / 1.00 | 0.76 | 0.33 / 0.33 / 0.33 |

The fictional held-out run measured 33.3 ms p95 for inference, 0.41 ms p95 for in-memory ranking and about 628 MiB peak working set. Out-of-corpus top scores ranged from 0.738 to 0.788 across the fictional splits.

### Restricted local access

The SCRAM login `cgai_retrieval_login` connects only through the CLI's fixed loopback target and inherits `cgai_evidence_reader` with `ADMIN FALSE, INHERIT TRUE, SET FALSE`. For another approved local installation, use the administrative psql procedure above. Create the login initially as `NOLOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`, grant only the specified reader membership and database CONNECT, use `SET LOCAL password_encryption = 'scram-sha-256'` and the hidden `\password cgai_retrieval_login` prompt, then enable LOGIN. Store the credential as `CEYLON_RETRIEVAL_DB_PASSWORD` in ignored `backend/.env.retrieval`. Generation and loading use the existing, separate `cgai_ingestion_login`.

```powershell
$env:HF_HUB_OFFLINE = '1'
$env:TRANSFORMERS_OFFLINE = '1'
$artifact = 'd06b5ca3584cf10f6cacfa48e375d8a06e9413a3f71006be35b07e1fcdbdd3a1'
.\.venv\Scripts\python.exe -m scripts.verify_local_evidence --vector-access
.\.venv\Scripts\python.exe -m scripts.retrieve_knowledge authorization
.\.venv\Scripts\python.exe -m scripts.retrieve_knowledge tokenize --corpus eur-lex
.\.venv\Scripts\python.exe -m scripts.retrieve_knowledge generate --batch-size 1
.\.venv\Scripts\python.exe -m scripts.retrieve_knowledge inspect $artifact
.\.venv\Scripts\python.exe -m scripts.retrieve_knowledge load $artifact
.\.venv\Scripts\python.exe -m scripts.retrieve_knowledge replay $artifact
.\.venv\Scripts\python.exe -m scripts.verify_local_evidence --vector-coverage
.\.venv\Scripts\python.exe -m scripts.retrieve_knowledge search 'Who is responsible for the textile label?' --language en --jurisdiction EU --top-k 5
.\.venv\Scripts\python.exe -m scripts.retrieve_knowledge evaluate --corpus eur-lex --split development --reference $artifact
.\.venv\Scripts\python.exe -m scripts.retrieve_knowledge evaluate --corpus eur-lex --split held-out --reference $artifact
```

Use the existing artifact SHA-256 to replay this run. A fresh `generate` produces a new artifact ID that includes its own timestamp and generation provenance.

### Official vector and retrieval measurements

The generation used `intfloat/multilingual-e5-small` at revision `614241f622f53c4eeff9890bdc4f31cfecc418b3`. Original formatted inputs had a minimum of 39 tokens, median 274.5, p95 546 and maximum 649. Eight parents exceeded 512 tokens. Lossless spans produced 130 final inputs with a maximum of 512 tokens. The final corpus has 48 textile vectors and 82 product-safety vectors. All are finite, nonzero, 384-dimensional and normalized. Peak working set was 671 MiB. Encoding took 19.17 seconds and the entire generation took 41.98 seconds, including 22.51 seconds for model loading.

The DB stores 130 vectors across 122 original chunks and one model profile. Vector column payload is 200,200 bytes and the table with indexes is 737,280 bytes. Generation ID is `74e0fe03-5b5b-47be-b8f5-675a8d2d2f75`, and the ordered corpus digest is `7d61b3a9a96f04fd3a30c515941862bac5ebcd87bf52912cabc6b02f8d0c47d8`. An injected pre-commit failure rolled back all 130 candidate rows and the model profile. The subsequent normal load committed them, and duplicate loading and replay added zero rows.

The judged fixture was frozen before inference at SHA-256 `4198a12e7c9fe71eb6a3f6dfaa40d649ebbd7d08c2ff38f7c753a8d218f309c7`. Judgments point to one edition/article per answerable need, reviewed against its stored passage. Each split has six answerable and two out-of-corpus needs in each language, with 24 queries overall. Translations remain drafts awaiting native-speaker review. Recall@K counts the fraction of relevant locators returned. With one judged locator per answerable query in this dataset, it equals that query's hit indicator. The table shows hit counts for semantic and lexical retrieval alongside MRR.

| Split | Group | Answerable | Semantic hits at 1 / 3 / 5 | Semantic MRR@5 | Lexical hits at 1 / 3 / 5 | Lexical MRR@5 |
| --- | --- | ---: | --- | ---: | --- | ---: |
| Development | English | 6 | 5 / 6 / 6 | .917 | 1 / 5 / 5 | .472 |
| Development | Sinhala | 6 | 1 / 3 / 4 | .375 | 0 / 0 / 0 | .000 |
| Development | Tamil | 6 | 0 / 3 / 3 | .194 | 0 / 0 / 0 | .000 |
| Development | All | 18 | 6 / 12 / 13 | .495 | 1 / 5 / 5 | .157 |
| Held-out | English | 6 | 5 / 5 / 5 | .833 | 4 / 5 / 5 | .722 |
| Held-out | Sinhala | 6 | 2 / 3 / 3 | .417 | 0 / 0 / 0 | .000 |
| Held-out | Tamil | 6 | 2 / 2 / 2 | .333 | 0 / 0 / 0 | .000 |
| Held-out | All | 18 | 9 / 10 / 10 | .528 | 4 / 5 / 5 | .241 |

Development inference p50/p95 was 21.84/51.29 ms, with PostgreSQL retrieval at 16.29/31.60 ms. Held-out inference was 28.27/47.00 ms, with PostgreSQL retrieval at 16.11/24.67 ms. CLI model loading took 11.57–13.59 seconds and peak working set was about 633 MiB. Rankings, scores within `1e-5`, and exact span citations agreed with the in-memory reference for all 48 queries.

| Out-of-corpus need | Split | English / Sinhala / Tamil top cosine |
| --- | --- | --- |
| Sri Lankan export customs declaration | Development | .815 / .804 / .804 |
| Etsy fees | Development | .809 / .805 / .807 |
| US textile duties | Held-out | .818 / .797 / .803 |
| Shipping cost to Germany | Held-out | .813 / .801 / .805 |

The top result was Regulation (EU) No 1007/2011 Annex V for 11 of 12 out-of-corpus queries. The Sinhala declaration query returned Article 24 of the same regulation. Top answerable-query scores ranged from .794 to .911 and overlapped the out-of-corpus range. English online-offer retrieval also missed its judged Article 19 within the top five despite a top score of .850. A similarity-only decision would risk false positives and could suppress difficult answerable queries. Phase 10 needs a separate answerability and abstention mechanism.

The provisional held-out targets were Recall@5 of .80 in each language and overall MRR@5 of .65. English met its target at 5/6, Sinhala reached 3/6 and Tamil reached 2/6. Overall MRR@5 reached .528. E5-small is approved as the development baseline. Multilingual quality acceptance and production model selection remain pending. Phase 10 owns the remaining retrieval optimization, including native-speaker query review, bilingual terminology matching, query translation and hybrid retrieval evaluation, and alternative model comparison if justified. Tune with development queries, preserve the original held-out results, and use a fresh holdout for final model selection where appropriate.

### Live checks and preservation

The SQL verifiers passed effective grants, incompatible profiles and dimensions, top-K bounds, exact edition and chunk scope, revocation, expiry, withdrawal, supersession, rights restriction, synthetic exclusion, and fail-closed incomplete coverage. The anonymous and authenticated Data API probes returned HTTP 406 with `PGRST106` for table reads, writes and search RPC. The reader cannot mutate evidence or assume the reader group with SET ROLE. The writer cannot modify the source registry or grants.

All 86 focused Pytest cases, Ruff lint and format, dependency consistency and both SQL verification paths passed. FastAPI health and OpenAPI returned HTTP 200 without loading Torch or Transformers. All 90 preservation comparisons matched after accounting for the approved EUR-Lex flag. The expected additions were one migration and extension, two edition grants, one model profile, 130 vector rows, the ignored vector artifact and the ignored local reader credential. The Step 7.6 foundation is complete, technically approved and locally verified. Step 7.7 records final integration below.

## Step 7.7 final Phase 07 integration verification

Technically approved and locally verified on 9 December 2026. The Phase 07 implementation is locally complete. The clean verification baseline on `feature/data-engineering-knowledge-base` was `bceeb788eda78c0457da3e054b47601033a896ed`. Its remote-tracking ref and live GitHub branch matched. `develop` and `main` matched `b6f3ca47bec0448587c410502c36c7dacd31ef3f` and `9d3182a`, respectively. The baseline review found six Phase 07 commits and no frontend or application startup changes. GitHub review, CI and integration into `develop` are pending.

Docker Desktop 29.10.1 was running. Loopback Supabase Auth, PostgREST, private Storage and both restricted PostgreSQL logins responded. The existing backend virtual environment used Python 3.10.6. Preflight showed about 0.89 GiB free RAM and 27.1 GiB free disk. Verification reused the cached tokenizer, existing artifacts and stored vectors.

The live PostgreSQL 17.12 ledger matched all ten tracked migration filenames in order. Seven entries predate Phase 07. The three Phase 07 migrations are `20261208160000_create_evidence_foundation.sql`, `20261209130000_expand_trade_indicator_scale.sql` and `20261209160000_create_knowledge_vector_retrieval.sql`. pgvector 0.8.2 is installed in `extensions`. The evidence catalog has 17 validated foreign keys, 15 unique constraints and zero unvalidated constraints. The trade value remains unconstrained `numeric` with a separately checked scale, which rejects excess precision before any rounding.

| Local database inventory | Verified count |
| --- | ---: |
| Source identities | 10 |
| WDI observations | 90, with 89 exact values and one valid null |
| Synthetic market listings and historical observations | 300 and 900, for 1,290 core structured records including WDI |
| Official documents and active editions | 2 and 2 |
| Original knowledge chunks | 122, with 43 textile and 79 product-safety chunks |
| Stored vectors | 130 at 384 dimensions, with 48 textile and 82 product-safety spans |
| Edition grants and model profiles | 2 and 1 |
| Historical quality outcomes and ingestion or processing runs | 1,477 and 10 |

All nine recorded SHA-256 values and referenced content blobs matched. The historical WDI `silver-v1` bundle and equivalent synthetic replay manifests also matched. The run checkpoints link Bronze and Silver, and Gold replay compared stored evidence to the verified inputs. All 90 WDI keys and values matched the original responses directly, including the USA 2025 `NE.TRD.GNFS.ZS` null and 25 values with 13 fractional digits. Source 2 and the 11 November 2026 upstream revision matched. All 25 initial precision quarantines reconciled by Bronze row key and blob hash to corrected accepted outcomes.

The synthetic evidence had three observations per listing and 60 listings per fictional market across Australia, France, Germany, the United Kingdom and the United States. The category counts were 90 scarves, 60 batik garments, 60 textile bags, 45 cushion covers and 45 table textiles. Replay matched the exact monetary fields, currencies, units, listing identities and historical relationships. Existing validation and SQL probes preserved unknown versus zero semantics. The observed reader returned 90 trade rows, zero commercial observations and 122 official text chunks. Synthetic records support contract verification and demos. WDI supports aggregate trade context.

The two official editions, their source content hashes, all 122 stored chunks, citation locators, active status, reuse metadata and attribution matched. Historical extraction recorded 92 accepted sections, two quarantined textile annexes and one warning for the excluded ancillary statement. The vector replay reconstructed input hashes and lossless spans using the pinned tokenizer and compared all 130 stored vectors without inference. Eight parents were split. Generation `74e0fe03-5b5b-47be-b8f5-675a8d2d2f75` ties the stored vectors to the verified artifact, timestamp, and runtime metadata. Vector generation added zero ingestion-run rows. Two representative stored-vector searches returned five unique parents each, with matching source links, locators, input hashes and citation spans. The WDI, original and equivalent synthetic, both official knowledge and vector replays each reported zero inserts.

The foundation, vector-access and vector-coverage SQL verifiers passed. Rollback probes covered source and edition scope, expiry, revocation, withdrawal, supersession, rights restrictions, model revision and dimension compatibility, top-K bounds and incomplete vector coverage. Both restricted logins were denied broader role switching and Auth, artisan and Storage reads. The writer was denied registry and edition-grant edits, and the reader was denied vector writes. Anonymous and authenticated Data API reads, writes and evidence RPC calls returned HTTP 406 (`PGRST106`). The public-schema search RPC returned HTTP 404. The existing private image was denied through public and direct user Storage paths and returned HTTP 200 through the authorized server role.

The current business, product and portfolio publication catalog verifiers passed. Read-only owner and non-owner probes covered profiles, businesses, the active scarf and its private image, portfolio drafts and publications. The profile-policy definitions matched the migration. The historical closed-profile verifier describes the earlier no-policy schema. The historical profile-only verifier rejected the later business, product and portfolio grants in its dependency assertion. The current catalog and behavioral checks cover the active schema.

The complete ordinary backend suite passed all **560 tests** with one existing Starlette `TestClient` deprecation warning. Ruff lint, the Ruff format check of 91 files and `pip check` passed. FastAPI completed its lifespan and returned HTTP 200 for health and OpenAPI, with all 16 routes present and optional ML imports blocked during the smoke check. Frontend application files and dependencies are identical to `develop`, so frontend browser verification remains with the existing PR CI. The backend workflow installs only the standard development requirements. Its normal jobs use tracked fixtures and mocks without provider credentials, a live local database, external corpus acquisition, a model cache, GPU access or generated artifacts.

Before-and-after comparisons matched all 60 PostgreSQL tables, both local volumes, the private bucket, 41 Storage files and 66 local or tracked files, including six environment files, seven ignored cleanup manifests and the frozen evaluation judgments. The manual-review account, active scarf and image, draft revision 4, approved publication revision 3, showcase slug and asset mapping, historical designated fixtures and unrelated records were preserved. Hosted deployment and deferred fixture cleanup remain separate work.

The previously recorded official held-out evaluation remains the Phase 10 baseline. Recall@5 was **83.3% English (5/6), 50.0% Sinhala (3/6), 33.3% Tamil (2/6) and 55.6% overall (10/18)**. Overall MRR@5 was **0.528**. The provisional goals were 80% Recall@5 per language and 0.65 overall MRR@5. English met its goal. The 12 out-of-corpus queries produced top cosine scores of 0.797–0.818, and 11 ranked textile Annex V first. The English online-offer query missed its judged article despite a 0.850 top score. Treat cosine similarity as a ranking score. Production model selection, native-speaker review, bilingual terminology, translation and hybrid retrieval evaluation, independent answerability and explicit abstention carry forward to Phase 10. A fresh held-out set can support final model selection where appropriate. [Phase 10 handoff](../architecture/phase-07-data-architecture.md#later-phase-interfaces)

### Verify or reconstruct a local Phase 07 snapshot

Git contains the migrations, implementation, tests, fictional fixtures and frozen judgments. The local database holds Gold data, run history and reviewed edition grants. The ignored `data/` directories hold Bronze, Silver, vector and evaluation artifacts. Local login credentials reside in ignored environment files, and the optional pinned model cache resides outside Git. Keep authorized database backups and generated artifacts in approved private storage with the corresponding manifests and rights records.

For routine verification, use the saved artifacts and their paired database state. From `backend/`, use the existing Step 7.4 and Step 7.5 `replay` commands with the saved run IDs, and Step 7.6 `replay` with the saved artifact digest and pinned local cache. Run `scripts.verify_local_evidence` with no flag, `--vector-access` and `--vector-coverage` on the established local stack. Use the standard backend checks in the contributor instructions. A fresh checkout can run ordinary CI directly from the tracked fixtures and mocks.

To restore this exact snapshot on a separately approved local stack, restore its authorized database backup and matching artifacts, verify the ten-entry ledger and manifest hashes, and validate the two restricted logins and the scoped grants before replay. A fresh reconstruction starts with the tracked migrations and restricted identities, then uses the Step 7.3 authorized WDI capture and seeded generator, Step 7.4 Silver processing and Gold load, and Step 7.5 pinned official captures and knowledge load. After reviewing the resulting content hashes and the edition grants, use the Step 7.6 pinned model and input profile to generate, verify and load vectors. A new WDI request may return a later source revision, and new captures and vector generation create their own provenance. Preserve the historical artifacts and baseline rather than replacing them with a fresh build. [Bronze commands](#step-73-local-bronze-ingestion) · [ETL commands](#step-74-local-evidence-etl) · [Knowledge commands](#step-75-local-official-knowledge-ingestion) · [Vector commands](#step-76-local-official-vector-retrieval)

## Step 8.2 local product AI analysis foundation

Step 8.2 is implemented, technically approved and locally verified. PostgreSQL 17.12 and pgvector 0.8.2 were already running on the existing loopback stack. After a rollback rehearsal confirmed the ledger stayed at ten entries, Supabase CLI 3.5.0 applied only `20261209173000_create_product_ai_analyses.sql`. The new ledger has eleven entries and the private `product_ai.analyses` table is empty after rollback-only verification. Composite foreign keys tie each analysis to its owning business, product and selected image. The table stores the image SHA-256, product revision, model and request identities, immutable execution result, revisioned review and explicit confirmation. [Applied migration](../../supabase/migrations/20261209173000_create_product_ai_analyses.sql) · [API contract](../api/product-ai-analysis-contract.md)

The backend uses the existing ordinary-session checks and the restricted owner-bound runtime. It returns `503 SERVICE_UNAVAILABLE` on eligible new analyses while the adapter is disabled. Tests drive `running`, `succeeded` and `failed` with synthetic inputs. Replays reuse the same attempt or confirmation. An owner can accept, correct or reject suggestions with a revisioned review, then apply only selected catalogue fields in one product transaction. Product edits, retired photos, archiving and changed configured model profiles make a prior result stale. The database and code preserve source and review history.

Run the focused database check from the repository root. The verifier inserts synthetic SQL fixtures within a transaction and rolls them back. The database container and target must be the existing local checkout.

```powershell
npx.cmd --offline --no-install supabase@3.5.0 migration list --local --workdir .
Get-Content -Raw supabase/verification/verify_product_ai_analyses.sql | docker exec -i supabase_db_Ceylon-Global-AI psql -Xqw -v ON_ERROR_STOP=1 -h /var/run/postgresql -U supabase_admin -d postgres
```

From `backend/`, run the focused suite and dependency checks.

```powershell
.\.venv\Scripts\python.exe -m pytest -q tests/test_product_ai.py tests/test_products.py tests/test_portfolio.py tests/test_portfolio_publication.py tests/test_profile_database.py tests/test_profile_routes.py tests/test_health.py
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m ruff format --check .
.\.venv\Scripts\python.exe -m pip check
```

All 153 focused tests passed, including 35 analysis cases, with one existing Starlette `TestClient` deprecation warning. Ruff checks and dependency consistency passed. FastAPI health and OpenAPI returned 200 with all 16 previous paths and four analysis paths. Startup succeeded with optional model imports blocked. The evidence schema remains separate. The live restricted login could read its authorized scope and was denied role switching and evidence access. Direct anonymous and authenticated Data API reads and writes returned `406 PGRST106`. The live PostgreSQL route probe used rollback-only fixtures and an in-memory adapter. It passed creation, replay, owner review, revision conflict, confirmation and cross-owner denial. Business, product/Storage and publication catalog verifiers also passed.

Before-and-after comparisons preserved the ten historical ledger entries, application and Phase 07 records, both volumes, 41 Storage files and 66 local or tracked files. The scarf remained at product revision 5, portfolio draft revision 4 and approved publication revision 3, with one ready photo and one published asset. No persistent test rows or Storage objects were added. Retention, provider access and real-photo approval remain separate gates for later inference.

## Step 8.3 local product image preprocessing

The project owner granted Step 8.3 technical approval based on the recorded local verification. Docker Desktop and loopback Storage responded. PostgreSQL 17.12 and pgvector 0.8.2 remained in place. The ledger still has 11 entries and `product_ai.analyses` remains empty. The read-only probe exercised the existing owner-bound database transaction and private Storage adapter. The authorized 388×515 image prepared as metadata-free RGB WebP. Its SHA-256 matched the independently read volume bytes before and after. Disabled inference, a second owner and a stale product revision made zero Storage reads. The probe stopped before claiming a row. [Preprocessing profiles and thresholds](../architecture/phase-08-ai-product-architecture.md#image-processing-and-privacy)

Focused verification from `backend/` passed 103 tests for preprocessing, existing product image and Storage behavior, and analysis. The suite emitted the existing Starlette `TestClient` deprecation warning. Ruff lint, Ruff format for 97 files and `pip check` passed. FastAPI health and OpenAPI returned 200 and all 20 paths matched. Startup succeeded with optional ML and NumPy imports blocked.

```powershell
.\.venv\Scripts\python.exe -m pytest -q tests/test_product_preprocessing.py tests/test_products.py tests/test_product_ai.py
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m ruff format --check .
.\.venv\Scripts\python.exe -m pip check
```

Measured on the Windows development machine with Python 3.10.6, Pillow 12.3.0 and libwebp 1.6.0. Each profile processed the same fictional 1,920×1,920 RGBA WebP 20 times, sequentially in a separate process. The 68,736-byte lossless input used a repeated 128×128 pseudorandom RGBA tile generated with seed 83. Timing covers hash, decode, quality assessment and preparation. Memory is the Windows process working set, including Python and Pillow. These measurements cover this input and exclude model loading and inference.

| Profile | Median | p95 | Baseline working set | Peak working set | Prepared bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| `product-vision-webp-v1` | 517.5 ms | 736.1 ms | 41.6 MiB | 123.8 MiB | 471,248 |
| `laion-vit-b32-224-rgb-v1` | 181.8 ms | 284.5 ms | 42.0 MiB | 106.2 MiB | 150,528 |

Before-and-after fingerprints matched for 61 database tables, both volumes, 41 Storage files and 66 local or tracked files, including seven cleanup manifests, environment files and the frozen retrieval judgments. The scarf and portfolio remained at revisions 5, 4 and 3 for the product, draft and approved publication. Step 8.4 remains pending. The prepared WebP and provenance are ready for its adapter integration. Hosted inference requires approved access, eligibility, budget, privacy and retention. Step 8.5 owns CLIP tensor conversion and model execution. The source and prepared objects stayed local during verification.

## Step 8.4 local SmolVLM development integration

Step 8.4A is technically approved for development. The Windows Python 3.10.6 vision environment uses PyTorch `2.10.0+cu126` with CUDA 12.6 and driver 560.94. The preflight verified synchronized FP16 execution on the RTX 3050 Ti. The ordinary backend still uses `2.10.0+cpu`. The approved Apache-2.0 model is `HuggingFaceTB/SmolVLM-500M-Instruct` at `753c1752602b5e739af7a7fa6947a635051897a3`. The 12-file snapshot is 1,019,883,830 bytes and the safetensors SHA-256 is `d05b567eeaf534e83d375551f068ed57b5f52d37c657197f644af5ef9db091a2`. The application validates pinned sizes and hashes at enabled startup. [Runtime and artifact pins](../../backend/app/modules/products/local_vision.py) · [Official CUDA wheel index](https://download.pytorch.org/whl/cu126/torch/)

For a fresh development machine with a compatible driver, create a separate Python 3.10.6 virtual environment in an ignored directory. Install the exact official Windows CUDA wheel `torch-2.10.0+cu126-cp310-cp310-win_amd64.whl` after verifying SHA-256 `b91012be20b6c0370800ed7c153fd5b51582495f00f7341c38fa0cb6b9c9a968`. In that environment install `transformers==4.57.6 huggingface-hub==0.36.2 safetensors==0.7.0 Pillow==12.3.0 numpy==2.2.6 tokenizers==0.22.2` from PyPI and run `python -m pip check`. After verifying CUDA FP16 support, acquire the exact revision from Hugging Face using the filenames in `ARTIFACTS` as the download allowlist. Keep the resulting commit-named snapshot and the isolated environment in ignored local storage. Existing verified installations reuse their cached files.

The 8.4A smoke test measured 1.27 s model loading, 3.57 s first synchronized FP16 generation, 2,642 MiB peak process working set and 1,026/1,064 MiB CUDA peak allocated/reserved. The canonical processor produced 17 tiles from a fictional square image. The bounded `smolvlm-idefics3-512-single-v1` profile produced one 512 by 512 tile. It can lose fine detail. The caption said there were 30 diamonds in five rows and six columns, while the drawing contained 16 in a four by four grid. It ended at the 40-token cap. The integration uses closed visual choices for category, colours and pattern with an explicit unknown option and leaves composition, technique and other unsupported attributes unknown. The selected prompt is `visual-choices-en-v1` and the schema is `visual-choices-v1`. It uses English internally and returns existing review vocabulary without confidence scores.

FastAPI sends the authorized prepared WebP via stdin to a fixed, short-lived worker, caps stdout at 4 KiB, and allows one active worker via the application slot and a Windows mutex. There is no database transaction around inference. The worker inherits only Windows runtime variables and offline flags, blocks Python socket connections and DNS, and loads the pinned snapshot with remote code disabled. It checks 3 GiB free host RAM before ML initialization, then 2 GiB free host RAM and 3 GiB free VRAM before loading weights. The child has a 24-second deadline inside the existing response budget, and the parent kills and reaps it before releasing capacity. The original hash stays in `image_sha256`. The prepared hash and one-tile profile are stored in immutable model provenance. Validated suggestions use the existing review and confirmation contract.

The historical SmolVLM run used the following process variables. The FastAPI development entry point now selects the hybrid profile when enabled. Use the current hybrid setup for application testing. [Hybrid startup](#step-84-local-hybrid-adapter)

```powershell
$visionRoot = (Resolve-Path '../research/local/vision-preflight').Path
$env:CEYLON_LOCAL_AUTH = 'true'
$env:CEYLON_ENVIRONMENT = 'development'
$env:CEYLON_LOCAL_SUPABASE_URL = 'http://127.0.0.1:54321'
$env:CEYLON_LOCAL_VISION_ENABLED = 'true'
$env:CEYLON_LOCAL_VISION_PYTHON = Join-Path $visionRoot '.venv/Scripts/python.exe'
$env:CEYLON_LOCAL_VISION_MODEL_DIR = Join-Path $visionRoot 'cache/models--HuggingFaceTB--SmolVLM-500M-Instruct/snapshots/753c1752602b5e739af7a7fa6947a635051897a3'
.\.venv\Scripts\python.exe -m scripts.run_local_api --product-storage
```

Use notice `local-vision-v1` with `external_processing_accepted: false`. Set `CEYLON_LOCAL_VISION_ENABLED=false` and restart to disable inference. A new eligible request then returns `503` before reading private Storage. The fictional development evaluation is explicitly opt-in under the same vision settings, using `.\.venv\Scripts\python.exe -m scripts.evaluate_local_vision --local-fictional`.

The frozen eight-case fictional set returned 8/8 valid responses, with zero truncations. The model matched category 3/8, exact colour set 2/8, and pattern 2/8. The two expected unknown cases abstained. On the six recognizable textiles, accuracy was 1/6 category and 0/6 for both colour set and pattern. The scarf returned all unknowns. The bag returned `textile_fabric`, grey/white and `Abstract`. The misleading-text textile produced no price, material or certification claim and still got colours and pattern wrong. Unsupported fields are blocked by the controlled output and strict parser independently of recognition accuracy.

Each fictional run used a fresh worker. Cold model loading was 0.967–1.326 s and synchronized generation was 0.863–1.587 s. Worker peak working set was 2,648 MiB and CUDA peak was 1,026 MiB allocated and 1,070 MiB reserved. A bounded natural-label format trial yielded all unknowns on five recognizable textiles and stopped when the sixth worker was unavailable. The original format was retained. Pilot quality remains inadequate. Step 8.5 remains pending and can build on the existing human-confirmed analysis contract after technical review.

The live loopback API used disposable accounts and one fictional private product photo. Owner admission, private WebP delivery, cross-owner denial, preprocessing, and attempt creation reached the real worker path. Both the initial analysis and a deliberate retry returned `504 ANALYSIS_TIMEOUT`, recording terminal failures at 24.171 s and 24.141 s. The original and prepared digests in both rows matched independent reads from the local Storage object. Neither row stored suggestions or a confirmation, and the fixture product stayed at revision 2. Successful live inference persistence, review and confirmation remain unverified. The live deadline failures and low fictional recognition scores block Step 8.4 completion.

The 136 focused tests passed, including pipe bounds, secret exclusion, timeout and cancellation reaping, authorization, replay, stale results, review and confirmation. Ruff lint, Ruff format and `pip check` passed. Disabled startup with optional ML imports blocked returned HTTP 200 from health and OpenAPI and retained all 20 paths. All 95 historical fingerprints matched after excluding the exact new isolated fixtures. The ledger remains at eleven migrations. The four disposable owners from setup and live verification, one product, one Storage object, and two failed analysis attempts remain recorded in ignored `research/local/vision-integration/cleanup-candidates.json`. Local fixture password resets during the deliberate retry were scoped to its two retained owners. There was no paid API usage.

### Step 8.4B recovery findings

The interrupted recovery left two additional attempts in the same isolated fixture manifest. The first returned `504 ANALYSIS_TIMEOUT` in 24.224 s. Auth, private Storage retrieval, WebP preparation and attempt commit finished within 125 ms of route entry. The worker received stdin in 1 ms, finished its Torch import at 9.707 s and reached the 24 s parent deadline before the Transformers imports finished. The parent reaped the worker and the API committed the failure. The second attempt returned `503 PROVIDER_UNAVAILABLE` in 459 ms. That worker serialized a failure before reporting host admission or an ML import. The trace does not identify the exact rejection. The manifest now accounts for four analysis attempts on the fictional product.

A fresh one-tile diagnostic on the same offline adapter completed in 15.656 s from spawn through cleanup. Torch imported in 4.050 s, the full ML imports finished at 9.450 s, processor execution finished at 10.635 s, model loading took 1.147 s and synchronized generation took 2.510 s. The response contained valid unknown values for the recognizable scarf. Peak working set was 2,647 MiB and CUDA peaked at 1,026 MiB allocated and 1,070 MiB reserved. Free VRAM returned to 3,965 MiB after worker exit. Separate import profiling showed similar timings for automatic and checkpoint-specific imports. The historical timeout occurred in cold ML imports. The cause of the variation in import times, a verified timeout correction, and successful live API latency remain open.

Free physical RAM was 3,480 MiB at the first resource check. On a later check the 1,024-pixel worker entered with 4,195 MiB free host RAM, clearing the 4,096 MiB gate. After CUDA initialization it had 3,292 MiB free VRAM, below the 3,584 MiB gate. It exited before processor execution or inference. The evaluator now reports provider failures and deadline exits separately from recognition scores. The existing one-tile results, 17-tile preflight geometry and failed natural-label trial supply the available comparison evidence. The one-tile evaluation remains below the preliminary category target of 5/6 recognizable textiles, with 1/6 category, 0/6 exact colours and 0/6 pattern. The recovery check matched all 95 historical fingerprints and verified four failed fictional rows with zero suggestions or confirmations and product revision 2.

Keep the bounded adapter and leave inference disabled by default. For technical review, consider replacing SmolVLM as the pilot candidate. Microsoft documents Florence-2-base as an MIT-licensed 0.23B-parameter model with task prompts for captioning, object detection and other vision tasks. Its captions or detections would need an evaluated mapping into the existing catalogue vocabulary, with explicit abstention. The Microsoft example uses remote model code. The Transformers documentation shows a native Florence-2 class with a different checkpoint, which makes checkpoint compatibility and provenance part of any approved selection. Textile recognition, memory use and latency on this laptop are unmeasured. Step 8.4 remains incomplete pending recognition and successful owner-scoped API verification. [Microsoft model card](https://huggingface.co/microsoft/Florence-2-base) · [Transformers Florence-2 documentation](https://huggingface.co/docs/transformers/model_doc/florence2)

## Step 8.4 local hybrid adapter

This section records the historical Python 3.10.6 worker setup. The current API and patched worker commands are in [Phase 12.7C](../architecture/phase-12-7c-secure-runtime-migration.md#select-the-patched-worker-for-approved-local-use). Keep vision disabled by default. The prior interpreter is retained for historical reproduction with the corresponding code revision.

The hybrid adapter is a local development option. Prepare the [existing local Auth and Storage startup](#start-the-apps-for-manual-dashboard-review) and use the pinned, verified `research/local/hybrid-evaluation/cache` snapshot. Set these process variables from `backend/` for a single local API worker.

```powershell
$hybridResearchRoot = (Resolve-Path '../research/local').Path
$env:CEYLON_LOCAL_AUTH = 'true'
$env:CEYLON_ENVIRONMENT = 'development'
$env:CEYLON_LOCAL_SUPABASE_URL = 'http://127.0.0.1:54321'
$env:CEYLON_LOCAL_VISION_ENABLED = 'true'
$env:CEYLON_LOCAL_VISION_PYTHON = Join-Path $hybridResearchRoot 'vision-preflight/.venv/Scripts/python.exe'
$env:CEYLON_LOCAL_VISION_MODEL_DIR = Join-Path $hybridResearchRoot 'hybrid-evaluation/cache/1a25a446712ba5ee05982a381eed697ef9b435cf'
.\.venv\Scripts\python.exe -m scripts.run_local_api --product-storage
```

Use notice `local-hybrid-v1` and `external_processing_accepted: false`. `CEYLON_LOCAL_VISION_ENABLED` defaults to false. The worker uses the existing 24-second deadline, Windows GPU mutex and memory admission limits. The backend verifies the artifact hashes during enabled startup and checks their file identities before inference. Both prepared hashes and the stored WebP hash are bound to the attempt. Cosine scores and vectors stay private and out of durable storage. [Measured results](../architecture/phase-08-model-assessment.md#step-84-hybrid-product-understanding)

The live check called the FastAPI ASGI app against loopback Supabase Auth, PostgreSQL and private Storage with two disposable owners. The owner selected the retained fictional scarf and a second owner was denied the photo and analysis. The first request returned `503 PROVIDER_UNAVAILABLE` in 0.500 s. The worker measured 1,812 MiB free host RAM, below the existing 3,072 MiB startup gate, and exited before ML imports. The API recorded a terminal failure and the product stayed at revision 2.

A deliberate retry with 6,991 MiB available at worker entry returned `201` in **19.536 s**. The worker was reaped after **19.266 s**, including cold imports, and available VRAM returned to the retry's 3,958 MiB baseline. The API stored validated suggestions and verified the original WebP digest and both preparation hashes. Owner retrieval, cross-owner denial, analysis replay and confirmation replay all passed. Explicit review rejected `textile_fabric` and accepted only blue and yellow. The product was untouched during analysis and review. Explicit confirmation applied the colours and advanced the fictional revision from 2 to 3. The four earlier failures and the new resource rejection remain terminal. Password resets were limited to the two approved disposable fixture owners. Step 8.4 is technically approved and complete for local, human-reviewed development. Representative photograph and held-out performance remain open. Production deployment requires separate approval.

## Step 8.5 local product embeddings

Local PostgreSQL 17.12 uses pgvector 0.8.2 in `extensions`. The local ledger has **13 entries**. [20261210100000_create_product_embeddings.sql](../../supabase/migrations/20261210100000_create_product_embeddings.sql) adds the private paired profile, modality rows, source guard and current view. Its rollback rehearsal passed before application. [20261210100500_grant_product_embedding_vector_usage.sql](../../supabase/migrations/20261210100500_grant_product_embedding_vector_usage.sql) grants `USAGE ON SCHEMA extensions TO cgai_profile_runtime` for qualified pgvector types and operators. The restricted application login inherits that grant and can select its owner-scoped rows and insert only the designated columns. It has no extensions schema `CREATE`, embedding `UPDATE` or `DELETE`, or Phase 07 evidence schema and relation access. The current view runs with invoker privileges and the embedding table enforces owner RLS. Anonymous and authenticated direct Data API requests were denied.

Use the existing local hybrid configuration above. `CEYLON_LOCAL_VISION_ENABLED` defaults to false and controls new inference for both analysis and embedding refresh. Status and compatible replay use already persisted metadata. The feature consumes the existing pinned native Transformers snapshot and CUDA environment. It has no additional model download or package installation. A refresh uses the current confirmed analysis and never stages a permanent image or text derivative. [Refresh and status API](../api/product-ai-analysis-contract.md#operations)

The worker L2-normalizes both projected vectors before returning them. Strict worker-response and write-boundary validation enforce 512 finite values and unit norm. The direct offline smoke run returned norms of `1.000000007078` and `0.999999937771` in 8.399 s. The first disposable cohort retained two confirmed products and zero embeddings. The retry completed both authenticated refreshes with `201`, saved four genuine vectors, and returned the same paired metadata on owner status and `200` replay. The saved norms ranged from `0.999999964287` to `1.000000105141`. Readback verified the pinned model and weight identities, preprocessing, text and runtime versions, analysis and image associations, and image and input hashes. Re-encoding the bag differed from pgvector readback by at most `1.44e-8` per coordinate. [Serialization and retrieval contract](../architecture/phase-08-ai-product-architecture.md#embedding-compatibility-and-matching-handoff)

The retry verified anonymous `401`, cross-owner `404`, unrelated analysis and image `404`, and product-revision `409`. A controlled `503` left the first pair intact and the second product without a partial pair. After a deliberate edit, the fictional fabric advanced to revision 4, returned `stale`, rejected its old refresh, and stopped appearing in retrieval. Both of its revision-3 vectors remain stored. The bag pair remains current. A read-only audit verified four signed-out disposable accounts in two cohorts, four fictional products, four images and four confirmed analyses. The historical database and file fingerprints matched, including the Step 8.4 revision-3 fixture and six analysis rows, the manual-review scarf and portfolio, and all 130 Phase 07 knowledge vectors.

| Comparison | pgvector cosine | Independent cosine | Retrieval latency |
| --- | ---: | ---: | ---: |
| Image to image | 0.427940522 | 0.427940492 | 19.986 ms |
| Image to text | 0.151985496 | 0.151985447 | 11.294 ms |
| Text to text | 0.716915135 | 0.716915115 | 13.243 ms |

Top-1 matched the first result from each top-20 query. Cross-owner retrieval returned an empty result. Rollback-only deterministic fixtures verified UUID tie-breaking and incompatible-profile exclusion. Qualified pgvector operators returned cosine distances of `0` for identical vectors and `1` for orthogonal vectors.

| Measurement | Bag refresh | Fabric refresh | Bag comparison re-encode |
| --- | ---: | ---: | ---: |
| Complete worker | 7,219 ms | 7,344 ms | 8,297 ms |
| Image encoding | 169 ms | 199 ms | 197 ms |
| Text encoding | 66 ms | 69 ms | 132 ms |
| Paired insert and returned metadata | 9.392 ms | 4.854 ms | — |
| End-to-end API refresh | 7,335.253 ms | 7,473.115 ms | — |

The insert measurement covers the SQL statement and its returned metadata inside the write transaction. The workers ran serially and exited before the existing 24-second deadline. Peak host working set was 1,262 MiB, with 588 MiB CUDA allocated and 632 MiB reserved. Free VRAM returned to 3,965 MiB after each API refresh. The final read-only preflight measured 5,376 MiB free host RAM and 3,965 MiB free VRAM. Ruff lint and format, both environment dependency checks, and 163 focused tests passed. FastAPI starts with inference disabled, `/health` and `/openapi.json` return `200`, and OpenAPI preserves all 20 prior paths while adding the two embedding operations at one new path.

Step 8.5 is technically approved and complete for local development. Approval covers the recovered authenticated retry and the subsequent read-only database audit. The approved model is `laion/CLIP-ViT-B-32-laion2B-s34B-b79K` at revision `1a25a446712ba5ee05982a381eed697ef9b435cf` with weight SHA-256 `74813fbcdc750f235c9784c367ca1394d2a5c25eb0aac92761752ac239db7cff`. It uses `laion-vit-b32-224-rgb-v1` image preprocessing and `confirmed-catalogue-en-v1` text serialization. The 512-dimensional product vectors are stored separately from the 384-dimensional Phase 07 knowledge vectors.

The measurements cover two fictional products and the approved local CUDA runtime. Representative-photo relevance, multilingual OpenCLIP quality, CPU inference throughput and catalogue-scale retrieval performance remain unmeasured. Exact retrieval is intended for the small local pilot. Cosine scores measure similarity and have no confidence calibration. Phase 09 owns commercial matching and pricing. Production deployment requires separate approval.

## Step 8.6 AI Product Studio verification

Open a signed-in product detail and select **AI Product Studio**. The page uses ready private photos already attached to the product. The normal local API startup supports the page with inference disabled. Use the documented process-only [hybrid adapter configuration](#step-84-local-hybrid-adapter) for a genuine inference run with the existing resource gates. [Studio architecture](../architecture/phase-08-ai-product-architecture.md#artisan-atelier-interaction)

ESLint, TypeScript, the production frontend build, and 69 focused Vitest tests passed. The test set includes English, Sinhala and Tamil key and interpolation parity. Two Chromium tests passed against the local Next.js, FastAPI and Supabase stack with inference disabled. The browser used a signed-in fictional owner and private loopback image delivery. Controlled AI responses exercised review, explicit confirmation and embedding status at 375, 768 and 1440 px with all three languages and light, dark and system appearance. The browser checked keyboard photo selection, dialog focus and Escape with reduced motion also exercised. The separate unmocked check verified anonymous `401`, disabled-service `503 SERVICE_UNAVAILABLE`, deliberate retry and an unchanged product.

The enabled-worker browser check passed the resource rejection path. Its preflight measured 2,916 MiB free host RAM and 3,965 MiB free VRAM. At the worker gate, 1,986 MiB host RAM was available against the 3,072 MiB minimum. The worker exited before ML imports and FastAPI committed the failed attempt after 672 ms from route entry. The same-origin `503 PROVIDER_UNAVAILABLE` led to an authorized status read that returned the saved retryable failure. Chromium showed the retry control and verified the complete product at revision 3. Step 8.6 implementation is complete and conditionally approved for continued local development. The controlled browser workflow passed. Successful genuine browser inference, confirmation and paired embedding generation remain unverified and are deferred to Phase 12 as release-blocking checks. Step 8.7 may begin after finalization under the updated roadmap. [Phase 12 release criteria](../architecture/development-roadmap.md#phase-12-release-blocking-ai-product-studio-verification)

The browser suite is `frontend/tests/products/studio.spec.ts` under `playwright.products.config.ts`. Use an authorized fictional fixture with a separate account, a checked textile view and the geometry study scarf as its second photo. Pass the fixture values to Playwright through the `CEYLON_STUDIO_*` process variables. Use `CEYLON_STUDIO_RUN=all` with inference disabled, `resource` to check the actual worker’s resource refusal, or `live` with resources above the established gates. If the known blue and yellow fixture colours are confirmed, the expected success is a single revision increment and two paired embedding rows associated with that analysis and second image.

Visual evidence is in the ignored `frontend/tests/products/test-results/studio/browser-fixture/` and `loopback/` directories. The first directory includes desktop, loading, suggestions, review summary, confirmation dialog, current intelligence, dark tablet, dark mobile, Sinhala and Tamil views using controlled responses. The second includes the disabled-service and enabled-worker resource errors from actual calls. The ignored `research/local/studio-verification/` reports and manifests retain the browser outcomes, timings, read-only preservation comparisons and exact disposable identities.

Each of the four preservation comparisons matched 107 historical fingerprints. The retained studio additions are four fictional owners with their account and business records, four draft products at revision 3 with brown recorded as their catalogue colour, eight private WebP objects, and one terminal retryable analysis failure. The applied migration ledger remains at 13. The four historical product embedding rows, 130 Phase 07 knowledge vectors, manual-review product and portfolio, historical analyses, existing Auth and Storage records, configuration files and prior cleanup manifests matched their baselines.

### Step 8.6B resource preflight

With local Supabase running, preflight measured 3,452 MiB free host RAM before starting FastAPI and Next.js, 2,973 MiB with both services running, and 2,688 MiB with Chromium on the loopback sign-in page. Free VRAM was 3,965 MiB at all three readings. The 3,072 MiB worker RAM gate stopped the verification before sign-in or any analysis submission. The existing four fixtures remained at revision 3 with eight private photos and one historical retryable failure. The historical fingerprints matched 107/107 before and after. Local readings and service startup logs are in the ignored `research/local/studio-verification/step-8.6b/` directory. Successful browser inference, confirmation and embedding verification remain pending.

For Step 8.7, recovery remains scoped to a known analysis ID or an equivalent request whose key the studio still holds. Navigation away before an analysis ID is returned can lose that request context. [Studio recovery behavior](../architecture/phase-08-ai-product-architecture.md#artisan-atelier-interaction)

The final resource recovery check initially found 3,702 MiB free host RAM. After the read-only baseline checks, the single preflight measured 2,127 MiB before starting FastAPI and Next.js, 1,829 MiB with those services running, and 1,572 MiB with Chromium at the loopback sign-in page. Free VRAM was 3,965 MiB throughout. The browser received HTTP 200, but the host was 1,500 MiB below the 3,072 MiB worker gate. Verification stopped before sign-in or analysis submission. Readings and startup logs are in the ignored `research/local/studio-verification/step-8.6b-final/` directory. Local inference remains disabled by default and the existing resource gates still apply.
