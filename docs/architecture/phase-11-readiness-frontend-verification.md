# Phase 11 Step 11.5 export readiness workspace verification

Implemented for technical review on 11 December 2026. The starting branch was `feature/export-readiness-eligibility` at the conditionally approved Step 11.4 commit `5e9687b847037609ffda10d32b3f715bcdcf4e93`, with a clean working tree and empty index.

## Workspace and proxy

The protected Artisan Atelier sidebar opens `/export-readiness`. Current catalogue product details open `/products/{productId}/export-readiness` with the owned product selected. Both use the existing profile, onboarding and ordinary-session admission checks. The selector reuses current catalogue listing and search, excludes archived entries, and makes backend availability the authority for assessability and offered destinations. It handles unavailable or empty catalogue states.

| Browser route | Allowed upstream operation |
| --- | --- |
| `GET /api/products/{productId}/export-readiness/availability` | `GET /me/products/{product_id}/export-readiness/availability` |
| `POST /api/products/{productId}/export-readiness/assessment` | `POST /me/products/{product_id}/export-readiness/assessment` |

The proxy independently admits ordinary sessions and sends the bearer only to the existing fixed loopback backend. It requires the configured origin on assessment and forwards that exact value upstream. It validates method, path, UUID, no query fields, JSON media type and UTF-8, streaming 4 KiB input cap and the strict request. Original JSON reaches FastAPI so the existing duplicate-key and numeric wire checks still apply. A bounded 64 KiB response is checked against the full Zod contract and the requesting product, revisions and destination. Sanitized status/code pairs return with `private, no-store`. Malformed or unexpected upstream results become a localized generic failure. The proxy propagates request aborts and has a bounded upstream timeout. [API contract](../api/export-readiness-contract.md)

The client holds the selected context and assessment in React memory. An explicit assessment uses the verified availability revisions. Replacing the product or destination invalidates the assessment and aborts obsolete work. Leaving the route cancels pending work. Aborted or superseded results cannot update the state. A browser history restore requests current context. A revision conflict requires refreshing, explicitly accepting the updated revisions, and intentionally initiating a new assessment. A service or permission failure keeps previous output cleared and requires a manual retry.

## Presentation and localization

The layout follows the existing Atelier shell, using warm neutral surfaces, jade for operational metrics and restrained champagne for coverage and limitation callouts. It stacks on narrow screens and separates context from results on wide screens. The workspace needs no images to explain the assessment.

Readiness and coverage use the backend basis-point values and separate text-equivalent indicators. An unavailable score is shown as withheld. The pilot threshold is 70% resolved applicable weight, and the provisional methodology copy explains the lack of international validation. Six expandable groups show the policy weights and all 18 criteria with reported weight, state, reason and evidence class. The headings and summary information remain available with groups collapsed.

Market requirements have a separate section. Current EU, Germany and France assessments withhold substantive findings. Unreviewed destinations such as GB remain outside supported scope. Both pinned EUR-Lex editions, `02011R1007-20180215` and `02023R0988-20260529`, stay `review_required`. Future individual findings can render the returned state and permitted provenance. Localized interface copy contains no source passages and no aggregate legal finding. The checklist preserves backend order, displays primary and additional contributing rows in native disclosures and uses separate links for prerequisites. Workflow links come from a fixed destination mapping. It stores no completion state.

English, Sinhala and Tamil have the same localized message inventory and interpolation parameters. The view uses the existing script families and locale and theme controls. Criterion explanations, scope limitations, errors and action sources are localized without displaying raw message keys. Native-speaker review remains a release gate.

## Verification lanes

| Lane | Scope |
| --- | --- |
| Focused Vitest | 28 feature tests passed. A repeat including locale regression passed 41 tests. Coverage includes closed contracts, proxy security and origin forwarding, server-only bearer handling, input limits, selection, revisions, score, coverage, withholding, related sources, prerequisites and cancellation. |
| Full Vitest regression | 276 passed across 31 test files, up from 248. The first full run caught an untranslated placeholder, which was replaced with localized missing-value copy. |
| Production checks | ESLint, Next type generation and TypeScript, and the optimized production build passed. |
| Controlled browser | Three Playwright Chromium scenarios passed. Playwright uses isolated Next.js test mode with fixture owner, Auth and response data. On a spare port, the browser assessment POST is intercepted by the fixture. Availability still uses the Next.js proxy and the exact POST origin and forwarding are verified in proxy tests. |
| Current backend | Four missing or malformed request cases exercise unmodified FastAPI admission and return private 401. Three actual availability and EU/GB assessment envelopes generated with real restricted local PostgreSQL and controlled retained-owner admission pass the production frontend Zod validators, including matching revisions. |

The existing development listener on port 8000 was healthy and did not serve the new route inventory. Current backend code was exercised directly with its ASGI app. The malformed credential checks reject before provider verification. The successful backend contract check supplied a controlled existing fictional owner and read real local rows through the restricted transaction. No genuine owner-session browser request was performed. No new Auth user, product, session, image or source was created. Backend code, migrations and frozen fixtures were preserved, and the full backend suite was unnecessary for this frontend step.

### Controlled browser and screenshots

The browser scenarios verified the product-detail navigation and active sidebar, destination selection, explicit assessment, score and coverage, keyboard opening and visible focus on the dimensional disclosure, withheld and unsupported market outcomes, related-source and prerequisite presentation, stale revision confirmation, and cancellation. The browser also verified locale and theme switching and honored reduced motion. At each captured size the viewport had no horizontal overflow, visible headings fit, product and destination selects were at least 44 px high, and representative headings, measure labels and form text met a 4.5:1 contrast ratio against their rendered surfaces. The screenshot review prompted shorter score status text and a separate visible scope label beneath the destination field on narrow layouts. These are representative checks, with assistive-technology and broader accessibility review still due.

Screenshots are in the Git-ignored local directory `frontend/tests/products/test-results/export-readiness/`.

| File | Viewport and presentation |
| --- | --- |
| `01-desktop-en-light.png` | 1440 px, English, light, provisional score and EU withholding |
| `02-tablet-si-dark.png` | 768 px, Sinhala, dark, withheld score and unsupported destination |
| `03-mobile-ta-system.png` | 375 px, Tamil, system resolving to light, reduced motion and EU withholding |

## Step 11.6 handoff

Complete genuine sign-in with an authorized owner and verify both application boundaries, two-owner isolation, revision invalidation, cancellation, multilingual presentation and navigation against the current running services. Keep native-language review and final accessibility confirmation in scope. The broader Docker and Storage preservation audit remains pending, and the three historical Auth fingerprint differences remain unresolved. Source permissions, substantive generation, claim validation, integrated hybrid retrieval, multilingual quality, independent evaluation, representative Product Studio and authorized commercial evidence, production approval and Phase 12 gates remain in force. [Phase 10 release gate register](phase-10-final-verification.md#release-gate-register) · [Step 11.4 evidence](phase-11-action-plan-api-verification.md)

## Changed files

```text
docs/api/export-readiness-contract.md
docs/architecture/development-roadmap.md
docs/architecture/phase-11-export-readiness-architecture.md
docs/architecture/phase-11-readiness-frontend-verification.md
frontend/eslint.config.mjs
frontend/next.config.ts
frontend/playwright.readiness.config.ts
frontend/src/app/(application)/export-readiness/page.tsx
frontend/src/app/(application)/products/[productId]/export-readiness/page.tsx
frontend/src/app/(application)/products/[productId]/page.tsx
frontend/src/app/api/products/[productId]/export-readiness/[operation]/route.ts
frontend/src/features/export-consultant/contract.ts
frontend/src/features/export-readiness/client.ts
frontend/src/features/export-readiness/contract.ts
frontend/src/features/export-readiness/page.tsx
frontend/src/features/export-readiness/results.tsx
frontend/src/features/export-readiness/server/proxy.ts
frontend/src/features/export-readiness/use-readiness.ts
frontend/src/features/export-readiness/workspace.tsx
frontend/src/features/products/product-workspace.tsx
frontend/src/features/workspace/workspace-navigation.tsx
frontend/src/i18n/messages/en.json
frontend/src/i18n/messages/si.json
frontend/src/i18n/messages/ta.json
frontend/src/proxy.ts
frontend/tests/components/export-readiness.test.tsx
frontend/tests/fixtures/export-readiness.ts
frontend/tests/readiness/workspace.spec.ts
frontend/tests/unit/export-readiness.test.ts
frontend/tsconfig.json
```
