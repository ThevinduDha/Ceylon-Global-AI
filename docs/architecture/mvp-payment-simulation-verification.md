# MVP payment simulation verification

Date: 2026-12-31. Branch: `feature/mvp-payment-simulation`, based on integrated marketplace commit `10cda5a`. Work is isolated from the PDF, UI formatting and craft taxonomy worktrees. Verification did not change cloud settings or deploy the application.

## Delivered behavior

The existing single-product checkout now supports an optional payment simulation with success, failure and cancellation. Buyers see explicit no-money wording and a saved outcome; pending orders can be resumed in My Orders. Buyer, artisan and operator use the same persisted order reference, snapshot, amount and statuses. The artisan can process a successful simulation. Failed and cancelled orders release the matching reservation once and cannot become successful later.

Every simulation retains `payment_mode: "simulation"`. Checkout, order lists, operator monitoring and PDF confirmations label simulation clearly. The interface includes English, Sinhala and Tamil messages, loading and uncertain-response states, duplicate-request protection and matching-outcome retry. When the feature is disabled, pending orders explain their unavailable state. Provider sandbox orders retain their origin and existing workflow.

## Completed checks

- Backend: 92 tests passed across payment simulation, existing marketplace, actor access and staging runtime suites. Two existing dependency deprecation warnings concern OpenTelemetry logging and Starlette/httpx.
- Frontend: 37 tests passed across simulation components, mutation/report routes, existing marketplace calculations and locale checks. Tests cover all three outcomes in all three languages, duplicate dispatch, uncertain-response retry, disabled mode, provider separation, Origin/session checks and explicit simulation notices in PDF input for all three languages.
- Frontend ESLint, strict TypeScript checks and production build passed.
- Controlled Chromium browser verification: three tests passed at 375, 768 and 1440 pixels. Each covers English success, Sinhala failure and Tamil cancellation through checkout, navigation to My Orders and page reload, with horizontal-overflow checks. The component tests cover the full three-language/three-outcome matrix. English/Sinhala mobile and Tamil desktop screenshots were visually inspected. These browser scenarios use synthetic service responses. Existing `NO_COLOR`/`FORCE_COLOR` warnings were emitted.
- Disposable SQL rehearsal: all 24 marketplace baseline migrations passed, followed by transactional rollback and forward application of the new migration. The existing provider order remained unchanged except for its explicit default mode.
- Real PostgreSQL checks passed for all three outcomes, creation and outcome retries, server totals, exact stock release, terminal conflicts, cross-buyer and other-artisan isolation, buyer/artisan/operator projections, monitoring totals, fulfilment eligibility, restricted grants and provider callback separation. Two concurrent conflicting outcomes produced exactly one saved result.
- Ruff lint and format checks passed for all 205 backend Python files.
- `git diff --check` passed. The original root checkout remains clean, and its frontend and backend health endpoint both returned HTTP 200 after verification.

Run the isolated rehearsal from `backend/`, with Docker available on PATH:

```powershell
.\.venv314\Scripts\python.exe -m scripts.rehearse_payment_simulation --disposable
```

The script reuses the existing rehearsal harness, cached Supabase images, verified TLS/SCRAM connections and isolated Auth signup. It creates a random private Docker network and fresh containers, exposes no host port and removes only those resources in its cleanup. It does not read or modify the original Supabase database. The separate staging-password-enrolment migration is outside this rehearsal's 24-migration baseline.

## Rollout status and limits

The migration is prepared and unapplied to the existing local and hosted databases. `CEYLON_PAYMENT_SIMULATION_ENABLED` remains false by default; no real environment file was changed. This feature is not active in the original running application. Apply the reviewed migration and matching app release on an approved target before enabling and performing the live three-actor demo.

The Docker checks exercise actual SQL and role connections. API tests mock the database boundary; controlled browser tests use synthetic service responses. These do not establish live hosted session behavior. Native-language copy needs native-speaker review. Real PayHere integration, payments, refunds, delivery tracking and automatic pending-order expiry remain outside this milestone. See the [API and rollout contract](../api/payment-simulation-contract.md).
