# Premium marketplace and sandbox purchasing

Branch `feature/premium-marketplace-checkout` · implementation baseline `19b8252` · local integration commit `818f336`

## Actor functionality

| Actor | Marketplace behavior |
| --- | --- |
| Buyer | Browse the current discoverable catalogue, apply search, category, craft, availability and currency-specific price filters, save and share products, review approved offer details, create a single-product sandbox order and view owned order records. |
| Artisan | Set commercial fields in the existing product editor, publish and enable discovery, then explicitly approve the current product details for sandbox purchasing. Disable purchasing from the product detail page. View received orders and advance verified orders from placed to processing to fulfilled. |
| Operator | Read-only order counts by payment status, verified sandbox totals grouped by currency, recent order activity and provider configuration status. |
| Public visitor | View the current published showcase and an approved offer when purchasing is eligible, including a link to Buyer checkout. |

The existing publication permits one approved photograph per product. Marketplace details and order history use that asset. Image access continues to follow the existing publication media rules, including withdrawal. Related products are the actual items in the same published collection.

## Database migration

[`20261218100000_create_sandbox_marketplace.sql`](../../supabase/migrations/20261218100000_create_sandbox_marketplace.sql) adds a private marketplace schema, an explicit offer approval record, immutable order snapshots, scoped SQL operations, and a dedicated payment notification login. It uses the current discoverable publication projection and product revision. Existing products start without approvals.

Purchasing approval exposes selling price, currency, availability, minimum quantity, lead time, materials, dimensions and weight. Remaining sandbox quantity is private. An in-stock order reserves quantity under the existing business lock; terminal cancelled and failed notifications release the reservation once when the matching approval still exists. Pending demonstration orders hold their reservation until a terminal notification or an explicit owner stock adjustment. A repeated unchanged approval preserves the reservation count. Changing a product revision or published edition invalidates approval. Withdrawing or disabling discovery removes eligibility immediately.

Order references are generated in PostgreSQL. A buyer/request-key uniqueness constraint and transaction lock make identical retries return the persisted order. Server-side price, quantity, currency, revision and edition checks precede insertion. The order snapshot and decimal amounts remain stable after product changes. No runtime actor role receives direct access to the orders table. Owner-bound functions and the existing admitted actor transactions restrict access. The dedicated notification role can execute only the payment update function.

Apply this forward migration only to an explicitly approved target. No shared database migration was applied during implementation.

## API contract

All actor routes use the existing admitted bearer session and restricted SQL connection. New write payloads reject extra fields. Stale offers, invalid publication or quantity, and disallowed transitions return conflict status. Authentication and validation errors follow the existing boundary.

| Method and route | Request | Response |
| --- | --- | --- |
| GET /me/buyer/gallery | Existing paging/search/category parameters plus craft, currency, minimum, maximum, availability, sort | Existing gallery page with optional craft_type and approved offer. Prices are filtered and sorted only within a selected currency. |
| GET /me/buyer/saved | Existing page parameter | Saved entries with optional approved offer and craft. |
| GET /marketplace/offers/{asset_id} | Current public asset UUID | offer object or null. The public offer includes a revision and opaque gallery/asset IDs, price, currency and explicitly approved fields. |
| GET /me/artisan/marketplace/offers/{product_id} | None | Current owner-scoped approval status and private remaining quantity. |
| PUT /me/artisan/marketplace/offers/{product_id} | revision, enabled, optional available_quantity | approved boolean. |
| POST /me/buyer/marketplace/orders | asset_id, revision, price, currency, quantity, request_key | Persisted order and optional PayHere checkout form configuration. |
| GET /me/buyer/marketplace/orders | None | Owned orders and provider_enabled. |
| GET /me/artisan/marketplace/orders | None | Orders associated with the authenticated owner. |
| PATCH /me/artisan/marketplace/orders/{reference} | status (processing or fulfilled) | updated boolean. Requires verified payment and sequential fulfilment. |
| GET /me/operator/marketplace | None | Counts, currency-keyed verified totals, recent order projections and provider_enabled. |
| POST /marketplace/payhere/notify | PayHere URL-encoded signed notification | 204 for accepted or identical repeated notification, 403 for invalid signature, 409 for conflicting payment state or mismatched order data, 503 when disabled/unavailable. |
| GET /api/marketplace/report | reference and locale en, si or ta | Server-rendered order confirmation PDF for the owning Buyer. |

Next.js routes proxy mutations through the existing session boundary and verify same-origin requests. Browser-supplied totals are never accepted by the order API. The provider form is restricted to the explicit PayHere sandbox endpoint.

## PayHere sandbox configuration

The provider requires explicit opt-in in the backend environment. Use authorized sandbox credentials and a separately authorized publicly reachable HTTPS notification endpoint. The local frontend return origin must match one of the configured allowed origins. Keep all real credentials in ignored environment configuration.

| Backend variable | Purpose |
| --- | --- |
| CEYLON_PAYHERE_SANDBOX_ENABLED | Defaults to false. Set true only for authorized sandbox testing. |
| CEYLON_PAYHERE_MERCHANT_ID | Authorized sandbox merchant identifier. |
| CEYLON_PAYHERE_MERCHANT_SECRET | Authorized domain-specific secret. Server only. |
| CEYLON_PAYHERE_NOTIFY_URL | Reachable HTTPS callback routed to /marketplace/payhere/notify. |
| CEYLON_PAYHERE_RETURN_ORIGIN | Approved frontend return origin, defaults to http://127.0.0.1:3000. |
| CEYLON_PAYMENT_DB_PASSWORD | Restricted cgai_payment_login password, separately provisioned for the approved local database. |

The checkout adapter computes the documented uppercase MD5-based merchant hash. The signed notification is independently validated against merchant ID, order UUID, amount, currency and status. The database binds one provider reference to one order, rejects mismatches, and prevents state regression. Exact repeated notifications have no repeated effect. The status codes map to pending, verified, cancelled, failed and chargeback. The provider reference is reported by the provider callback and is not independently included in the PayHere checksum; the integration binds it to one order and rejects reuse. Browser returns only navigate back to My Orders. They cannot alter payment status.

The sandbox payload uses fixed fictional customer details. PayHere hosts its own payment page. No card fields or merchant secret enter the application client or order records. When sandbox configuration is absent, the app still demonstrates order creation, and the payment stays pending. No genuine PayHere transaction is claimed.

PayHere documentation reviewed on 2026-12-18: [Checkout API](https://support.payhere.lk/api-%26-mobile-sdk/checkout-api) · [Sandbox and testing](https://support.payhere.lk/sandbox-and-testing).

## Verification procedures

Run the backend and frontend verification commands in AGENTS.md. The focused PayHere signature and quantity tests are in `backend/tests/test_marketplace.py`. The SQL fixtures in `backend/tests/sql/` create a minimal representation of the existing catalogue/publication tables in a disposable network-isolated PostgreSQL 17 container. Execute the fixture, migration, then the assertions and state tests using a disposable administrator capable of switching session authorization. They use fictional products and fake provider IDs.

The Playwright dashboard test mode intercepts local auth and API requests with fictional test fixtures and exercises the real Next.js routes, buyer checkout, reporting and actor workspaces. Run from frontend:

```powershell
npm.cmd run build
$env:CEYLON_READINESS_BROWSER_PORT='3110'
npx.cmd playwright test --config=playwright.dashboards.config.ts --grep Sandbox --workers=1 --reporter=list --output=test-results/premium-marketplace
```

PDF confirmation uses the established navy/gold report renderer, logo, embedded Sinhala/Tamil fonts and numbered pages. The server generates its content from the owned record and includes sandbox and commercial-validity disclosures.

## Implementation limitations and handoff before local integration

The isolated SQL fixture verifies the new migration's functions and role boundaries against the represented upstream contracts. The full shared Supabase migration chain and live authenticated integration require owner-approved application of the migration and restricted-role provisioning. Genuine provider verification requires authorized merchant credentials and a reachable callback. Pending reservations in this demonstration do not have an automatic expiry scheduler.

The existing landing experience, private media access rules and Developer B inference/retrieval integrations are retained. Shared integration points that may need merge coordination are the FastAPI router, settings and application lifespan, the shared actor dashboard route and frontend navigation. No OpenCLIP, Qwen, embedding, hybrid retrieval or external marketplace integration modules were modified.

## Implementation fixture acceptance evidence (before local integration)

| Feature | Verdict | Observed evidence |
| --- | --- | --- |
| Marketplace gallery and approved commercial fields | PASS | Controlled Chromium catalogue with one eligible and one enquiry-only product, explicit approved price and offer fields. |
| Search, filters, price range and sorting | PASS | Currency-aware URL tests, backend validation tests and controlled Chromium filter submission passed. SQL filters use the current public offer projection. |
| Product details | PARTIAL PASS | Current published item navigation, actual collection items, approved image, description, price, availability and commercial details verified. The publication contract has one approved photo per product, so a multi-photo product gallery would require a separate publication extension. |
| Artisan approval and opt-out | PASS in isolated fixture | Owner-only approval, private quantity, opt-out, revision invalidation and withdrawal checks passed. Existing product fields remain the commercial fact source. |
| Checkout and order integrity | PASS in isolated fixture | Quantity selection, calculated totals, client price/currency mismatch rejection, quantity bounds, duplicate request idempotency and persisted order projection. |
| Buyer and Artisan order visibility | PASS in isolated fixture | Two buyers and two artisans verified against SQL role boundaries; Chromium rendered both workspaces. |
| Operator read-only monitoring | PASS in isolated fixture | Read-only privilege checks, counts and verified totals grouped by currency, and controlled dashboards. |
| Provider adapter and payment-state handling | PASS in isolated fixture | Signature checks for all five provider states, forged signature/amount/currency rejection, pending-to-verified transition, terminal failure/cancellation, stale notification rejection, repeat idempotency. |
| Genuine PayHere sandbox transaction | BLOCKED | Requires authorized sandbox merchant configuration and a reachable callback. |
| Order confirmation PDFs | PASS in controlled browser | Independent English, Sinhala and Tamil downloads generated by the real renderer using fictional order records. PDF header and nonempty artifacts checked. |
| Responsive UI | PASS in controlled browser | 375, 768 and 1440 pixel layouts passed overflow checks; desktop light theme and three site locales also passed. |
| Shared database/application integration | BLOCKED | The migration and dedicated login are prepared. Applying it to the shared Supabase database requires separate approval. |

### Verification results

- Backend full suite — 1,678 passed, including 15 focused marketplace tests, with the existing Starlette/httpx deprecation warning.
- Frontend full suite — 334 passed across 35 files, including three marketplace unit tests. ESLint, TypeScript and the production build passed.
- PostgreSQL 17.12 isolated fixture — final migration applied successfully to a disposable network-isolated database. Actor ownership, approval and private quantity projection, amount/currency/quantity integrity, idempotency, state changes, withdrawal, and read-only monitoring assertions passed. Both disposable containers were stopped. The fixture models the upstream schemas, so the entire shared migration chain was not applied.
- Controlled Chromium — nine marketplace scenarios individually returned OK, covering the three actor flows at 375, 768 and 1440 pixel widths. The Windows runner stalled after reporting the individual results during teardown and was interrupted. The final serial run generated nine PDF downloads. A tenth case individually returned OK for filter controls, light theme, and all three site locales. An initial parallel run exposed renderer contention, which prompted client loading/error feedback and sequential verification.
- All results use fictional catalogue/order fixtures. No real payment, verified external transaction or real business revenue was used.

### Browser screenshots and sample reports

The stable evidence directory is [premium-marketplace-evidence](../../frontend/test-results/premium-marketplace-evidence/). These artifacts are ignored test outputs.

| View | Desktop | Tablet | Mobile |
| --- | --- | --- | --- |
| Gallery | [1440](../../frontend/test-results/premium-marketplace-evidence/1440-marketplace-gallery-full.png) | [768](../../frontend/test-results/premium-marketplace-evidence/768-marketplace-gallery-full.png) | [375](../../frontend/test-results/premium-marketplace-evidence/375-marketplace-gallery-full.png) |
| Product details | [1440](../../frontend/test-results/premium-marketplace-evidence/1440-marketplace-details-full.png) | [768](../../frontend/test-results/premium-marketplace-evidence/768-marketplace-details-full.png) | [375](../../frontend/test-results/premium-marketplace-evidence/375-marketplace-details-full.png) |
| Checkout | [1440](../../frontend/test-results/premium-marketplace-evidence/1440-marketplace-checkout-full.png) | [768](../../frontend/test-results/premium-marketplace-evidence/768-marketplace-checkout-full.png) | [375](../../frontend/test-results/premium-marketplace-evidence/375-marketplace-checkout-full.png) |
| Buyer orders | [1440](../../frontend/test-results/premium-marketplace-evidence/1440-marketplace-buyer-orders-full.png) | [768](../../frontend/test-results/premium-marketplace-evidence/768-marketplace-buyer-orders-full.png) | [375](../../frontend/test-results/premium-marketplace-evidence/375-marketplace-buyer-orders-full.png) |
| Artisan orders | [1440](../../frontend/test-results/premium-marketplace-evidence/1440-marketplace-artisan-orders-full.png) | [768](../../frontend/test-results/premium-marketplace-evidence/768-marketplace-artisan-orders-full.png) | [375](../../frontend/test-results/premium-marketplace-evidence/375-marketplace-artisan-orders-full.png) |
| Operator monitoring | [1440](../../frontend/test-results/premium-marketplace-evidence/1440-marketplace-operator-orders-full.png) | [768](../../frontend/test-results/premium-marketplace-evidence/768-marketplace-operator-orders-full.png) | [375](../../frontend/test-results/premium-marketplace-evidence/375-marketplace-operator-orders-full.png) |

Light-theme evidence is available for the [English gallery](../../frontend/test-results/premium-marketplace-evidence/marketplace-light-en-full.png) — [Sinhala orders](../../frontend/test-results/premium-marketplace-evidence/marketplace-light-si-full.png) — [Tamil orders](../../frontend/test-results/premium-marketplace-evidence/marketplace-light-ta-full.png).

Sample sandbox order confirmation PDFs are available in [English](../../frontend/test-results/premium-marketplace-evidence/order-confirmation-en.pdf) — [Sinhala](../../frontend/test-results/premium-marketplace-evidence/order-confirmation-si.pdf) — [Tamil](../../frontend/test-results/premium-marketplace-evidence/order-confirmation-ta.pdf).

## Changed-file inventory

- `backend/.env.example`
- `backend/app/api/router.py`
- `backend/app/api/routes/dashboards.py`
- `backend/app/core/config.py`
- `backend/app/core/profile_database.py`
- `backend/app/main.py`
- `backend/app/schemas/dashboards.py`
- `backend/tests/test_export_response.py`
- `docs/architecture/hackathon-h8-7-final-integration-and-acceptance.md`
- `frontend/src/app/(application)/products/[productId]/page.tsx`
- `frontend/src/app/api/reports/route.ts`
- `frontend/src/app/buyer/dashboard/page.tsx`
- `frontend/src/app/layout.tsx`
- `frontend/src/app/operator/dashboard/page.tsx`
- `frontend/src/features/auth/components/auth-intl.tsx`
- `frontend/src/features/dashboard/actor-contract.ts`
- `frontend/src/features/dashboard/actor-workspace.tsx`
- `frontend/src/features/dashboard/buyer-gallery.tsx`
- `frontend/src/features/portfolio/collection-editorial.tsx`
- `frontend/src/features/products/product-workspace.tsx`
- `frontend/src/features/reports/contract.ts`
- `frontend/src/features/reports/pdf.ts`
- `frontend/src/features/workspace/workspace-navigation.tsx`
- `frontend/src/features/workspace/workspace-shell.tsx`
- `frontend/src/i18n/messages/en.json`
- `frontend/src/i18n/messages/si.json`
- `frontend/src/i18n/messages/ta.json`
- `frontend/tests/dashboards/actors.spec.ts`
- `backend/app/api/routes/marketplace.py`
- `backend/app/modules/payhere.py`
- `backend/app/schemas/marketplace.py`
- `backend/tests/sql/marketplace_assertions.sql`
- `backend/tests/sql/marketplace_fixture.sql`
- `backend/tests/sql/marketplace_states.sql`
- `backend/tests/test_marketplace.py`
- `docs/architecture/premium-marketplace-sandbox.md`
- `frontend/src/app/(application)/orders/page.tsx`
- `frontend/src/app/api/marketplace/report/route.ts`
- `frontend/src/app/api/marketplace/route.ts`
- `frontend/src/app/buyer/checkout/page.tsx`
- `frontend/src/features/marketplace/actions.tsx`
- `frontend/src/features/marketplace/contract.ts`
- `frontend/src/features/marketplace/offer-facts.tsx`
- `frontend/src/features/marketplace/orders.tsx`
- `frontend/src/features/marketplace/server.ts`
- `frontend/tests/unit/marketplace.test.ts`
- `supabase/migrations/20261218100000_create_sandbox_marketplace.sql`

## Local integration and acceptance at 818f336

**Local integration: PASS. Overall marketplace acceptance: PARTIAL PASS.** All requested local marketplace workflows passed. Genuine PayHere sandbox payment and verified-payment fulfilment remain BLOCKED by the intentionally disabled provider. The project owner approved the local-only migration plan on 2026-12-18. The database migration is applied to the existing hackathon stack and the application services have been restarted. This section supersedes the implementation-stage local integration blocker above.

### Migration target, protection and recovery

- Docker project `Ceylon-Global-AI`, container `supabase_db_Ceylon-Global-AI`, matched this checkout's workdir label. The database and gateway publish only to loopback on ports 54322 and 54321. Administration used the named container's local PostgreSQL Unix socket.
- Before applying the migration, 21 versions were recorded. The required roles and all 17 product columns were present. Marketplace schema and payment role were absent. The existing deferred commercial and regulatory versions `20261213120000` and `20261214120000` remain absent.
- A logical custom-format backup was created inside the database container at `/tmp/cgai-marketplace-pre-818f336.dump`, access mode 0600, 1,277,656 bytes. Its archive inventory validated successfully. SHA-256 is `492ded77a8d2fb9e14f4b775dcf8fd8f712a7c1c6b4907611c0b305f9ec1046b`. The backup is private to the local container and has not been restore-tested. A restore requires separate approval. Preserve it before removing the container.
- The exact reviewed migration SHA-256 was `48D6E93DBADD3ABCBFA70A02A6D9A7C22F4EF71D9F7392E69E3C5F1C63A122C3`. The transaction rehearsal passed RLS, restricted grants, anonymous/Data API denial, empty initial offers/orders and payment-login-without-password assertions, then rolled back. The committed transaction applied only `20261218100000_create_sandbox_marketplace.sql` and its ledger row. The same assertions passed before commit. The ledger increased to 22 entries.
- Post-migration comparison of 14 existing record groups found zero changed or missing fingerprints. During the application rehearsal, the same preservation check found zero missing or changed pre-existing rows. Ordinary Auth sign-in/update timestamps and Storage last-access times were excluded from the fingerprint because those may change during normal reads and session activity. The physical private object store was left in place. The pre-existing discoverable publication's approved WebP returned HTTP 200.
- Existing 42 Artisan, 3 Buyer and 1 Operator actor records remain present and active. The two new fictional accounts (one Artisan, one Buyer) bring the total to 48 actors. Other additions are one profile, business, product, product image, portfolio, publication, asset mapping and Storage object. Existing products, images, profiles, businesses, saved items, publications, assets, private bucket and prior ledger records matched the baseline. The approved tests retained one fictional offer and one pending sandbox order. The [fixture and result manifest](../../backend/test-results/marketplace-local-818f336/live-results.json) records their exact opaque IDs.

### Safe application restart

The old API returned 404 for the marketplace routes. The owner supplied the existing publication-reader password through a hidden PowerShell prompt. It was validated against the local restricted reader role before the original demo launcher's reviewed process tree was stopped. The existing launcher restarted both application listeners with actor switching, the pinned local AI configuration, and `CEYLON_PAYHERE_SANDBOX_ENABLED=false`. The password was passed to the API environment only. Supabase stayed running. Health, workspace chooser, original directory and marketplace-offer endpoint returned HTTP 200. PayHere notification returned HTTP 503. The dedicated callback database login remains without a password. Existing Studio and Qwen artifact preflight passed and the AI analysis and Consultant API routes remain present. New model inference was outside this marketplace rehearsal.

### Live workflow verdicts

| Workflow | Verdict | Live evidence |
| --- | --- | --- |
| Original Actor accounts and catalogue | PASS | Genuine ordinary sessions for existing Artisan, Buyer and Operator, plus matching existing row fingerprints. |
| Artisan public pricing and purchasing approval | PASS | New fictional Artisan registered and verified in Mailpit, created an active priced product with an approved Storage photo, published and enabled discovery. Offer was initially absent. Browser approval enabled LKR 1250.00; opt-out and reapproval passed. Production cost and private stock were absent from public responses. Other Artisan and Buyer approval attempts were denied. |
| Premium Buyer gallery and filters | PASS | Real gallery query returned the approved product within selected LKR range, rejected an out-of-range price and rendered the approved photo on desktop and mobile. |
| Published product details | PASS | Real approved showcase, description, price and image rendered. Existing publication supports one approved photo per product; multi-photo publication remains an implementation limitation. |
| Quantity selection and checkout | PASS | Browser rejected quantity below minimum, reviewed two units at LKR 1250.00 and submitted one real pending sandbox order totalling LKR 2500.00. Invalid price, currency and quantity requests returned 409. Replaying the identical request returned the same order. Stock changed from 8 to 6 exactly once. |
| Buyer My Orders | PASS | New Buyer sees the persisted owned order with correct quantity, amount and pending state. Another Buyer cannot access that order. |
| Artisan Received Orders | PASS | Owner sees the matching received order; another Artisan sees no matching order. Pending fulfilment was rejected. |
| Operator monitoring | PASS | Actual persisted order count 1, pending count 1 and no verified transaction total. Provider disabled. Operator mutation denied. |
| English, Sinhala and Tamil order PDFs | PASS | Three independent downloads from the owning Buyer's My Orders page using the real report endpoint. The language-specific download buttons are available under View details. PyMuPDF checked 33 expected fields across three A4 single-page PDFs, page numbering, no missing fields, no off-page text and no Unicode replacement characters. All pages visually inspected. |
| Cross-actor security | PASS | Anonymous order access 401; wrong actor access 403; other owner approval read 404; another Buyer's report 404; invalid approval and fulfilment attempts 409. |
| Responsive themes and multilingual displays | PASS | Genuine desktop/mobile gallery, Sinhala and Tamil order pages in light theme and overflow checks. |
| Genuine PayHere payment | BLOCKED | Explicitly disabled and no authorized provider credentials or reachable notification endpoint configured. No real or locally simulated success was recorded. |
| Verified-payment fulfilment | BLOCKED | A pending sandbox order correctly cannot advance. Positive fulfilment was verified earlier in the isolated state fixture only. |

The one retained order is reference `4052ff41-1927-4c55-b91e-a830003ba41a` and remains `sandbox=true`, payment `pending`, order `placed`, provider reference null. The two fictional identities are controlled test accounts. The initial PDF browser locator missed the buttons despite rendering the correct order page; the continuation corrected the locator and recovered only the two newly created test accounts via ordinary recovery, without creating another product or order. Both runs ended their browser sessions. Pre-existing accounts and records were preserved.

### Actual verification evidence

- Targeted Pytest: 126 passed, with one pre-existing Starlette/httpx deprecation warning.
- Targeted Vitest: 25 passed across four test files.
- Ruff lint and formatting checks, ESLint, TypeScript and Git whitespace checks passed.
- Actual local Chromium workflow: all ten recorded stages passed, including the recovery of the two newly created fictional accounts after the initial locator failure. No API responses were mocked. The evidence scripts and manifests remain ignored local artifacts.
- [Pre/post migration comparison](../../backend/test-results/marketplace-local-818f336/migration-comparison.json), [post-workflow preservation comparison](../../backend/test-results/marketplace-local-818f336/workflow-comparison.json), [live browser results](../../backend/test-results/marketplace-local-818f336/live-results.json), and [PDF verification](../../backend/test-results/marketplace-local-818f336/pdf-verification.json).

| Screenshot | Evidence |
| --- | --- |
| Artisan purchasing approval | [Approval](../../backend/test-results/marketplace-local-818f336/screenshots/artisan-purchasing-approval.png) |
| Premium gallery | [Desktop](../../backend/test-results/marketplace-local-818f336/screenshots/buyer-gallery-desktop.png) / [Mobile](../../backend/test-results/marketplace-local-818f336/screenshots/buyer-gallery-mobile.png) |
| Published details | [Product details](../../backend/test-results/marketplace-local-818f336/screenshots/published-product-details.png) |
| Checkout | [Review](../../backend/test-results/marketplace-local-818f336/screenshots/buyer-checkout.png) / [Pending order created](../../backend/test-results/marketplace-local-818f336/screenshots/buyer-checkout-created.png) |
| Buyer My Orders | [English](../../backend/test-results/marketplace-local-818f336/screenshots/buyer-my-orders.png) / [Sinhala light](../../backend/test-results/marketplace-local-818f336/screenshots/buyer-orders-si-light.png) / [Tamil light](../../backend/test-results/marketplace-local-818f336/screenshots/buyer-orders-ta-light.png) |
| Artisan Received Orders | [Received order](../../backend/test-results/marketplace-local-818f336/screenshots/artisan-received-orders.png) |
| Operator monitoring | [Monitoring](../../backend/test-results/marketplace-local-818f336/screenshots/operator-marketplace-monitoring.png) |

The generated pending-order confirmations are available in [English](../../backend/test-results/marketplace-local-818f336/order-confirmation-en.pdf), [Sinhala](../../backend/test-results/marketplace-local-818f336/order-confirmation-si.pdf), and [Tamil](../../backend/test-results/marketplace-local-818f336/order-confirmation-ta.pdf).

The original H3 stash remains at `e1c4a9b90dd9b5b26d1bcde7a42001d4dc1f0c46`. No application source, AI/ML module, landing image, or migration file changed in this local integration task. Only acceptance documentation was edited during local integration. The integration rehearsal performed no database reset or remote migration. The documentation-only finalization follows separately, with no merge authorized.
