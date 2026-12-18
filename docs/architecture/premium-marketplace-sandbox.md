# Premium marketplace and sandbox purchasing

Branch `feature/premium-marketplace-checkout` · baseline `19b8252`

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

## Limitations and handoff

The isolated SQL fixture verifies the new migration's functions and role boundaries against the represented upstream contracts. The full shared Supabase migration chain and live authenticated integration require owner-approved application of the migration and restricted-role provisioning. Genuine provider verification requires authorized merchant credentials and a reachable callback. Pending reservations in this demonstration do not have an automatic expiry scheduler.

The existing landing experience, private media access rules and Developer B inference/retrieval integrations are retained. Shared integration points that may need merge coordination are the FastAPI router, settings and application lifespan, the shared actor dashboard route and frontend navigation. No OpenCLIP, Qwen, embedding, hybrid retrieval or external marketplace integration modules were modified.

## Acceptance evidence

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

