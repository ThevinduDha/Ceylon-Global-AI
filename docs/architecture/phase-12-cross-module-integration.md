# Phase 12.5 export readiness and cross-module integration

The dashboard and product detail now connect the existing owner-scoped tools. An artisan can choose a product on the dashboard, review its saved facts, select a market, calculate a price floor, consult the export pilot, assess preparation and follow an action back to the relevant module. The workflow remains available when commercial comparables, model inference or substantive generation are unavailable. The visual treatment uses the existing Atelier components and type hierarchy. [Phase 12 integration strategy](phase-12-integration-strategy.md) · [Premium design direction](phase-12-premium-design-direction.md)

## Starting state and environment

The working branch was `feature/full-system-integration`. HEAD and local `origin/feature/full-system-integration` both resolved to `dfe7bbf6b4b6dd0f1de4a1354c984f71b65f8432`. The index and working tree started clean.

One bounded recovery attempt found Docker Desktop installed. `docker desktop start --timeout 25` reported that Desktop was already running. `docker info` could not open the `dockerDesktopLinuxEngine` named pipe. No Supabase Auth or database listener appeared on `54321` or `54322`. This blocked listing the existing Supabase containers and database and Storage volumes, checking provider health, and using a genuine authenticated owner. No container or volume was modified. FastAPI and Next.js were verified independently over loopback.

For manual recovery, open **Docker Desktop** from the Windows Start menu and wait for **Engine running**. If the tray menu offers **Switch to Linux containers**, select it. Verify the engine with `docker info --format '{{.OSType}}'` and verify the retained project containers and volumes by the `com.supabase.cli.project=Ceylon-Global-AI` label. Use the runbook's pinned lightweight startup if the preserved project needs to be started. Check Supabase Auth, private Storage and database health before asking an owner to sign in on the local login screen. No Docker or WSL allocation change is required by this step. [Local startup and preservation runbook](../deployment/local-supabase-development.md)

## Dashboard sources and navigation

| Display | Existing source and boundary |
| --- | --- |
| Business summary and onboarding | Ordinary session admission and one `GET /me` snapshot. Existing account and onboarding redirects apply before dashboard reads. The business section links to Business Settings. |
| Current catalogue | One `GET /me/products` current page. Show up to six recent items. Active and draft counts are totals only when the response has no continuation cursor. With a cursor, they describe the returned page. Load failures have their own state. |
| Selected product | An explicit, canonical `productId` triggers one owner-scoped detail read. Show saved or missing description, materials, technique and photographs using the returned detail and revision. An invalid, archived, missing or out-of-scope product cannot enable scoped dashboard links. A service failure gets a separate retry message. |
| Portfolio | One `GET /me/portfolio` read. Show uninitialized, private draft, published or unavailable from the response. The dashboard link opens the existing explicit preview and publication workflow. |
| Module entry | Market availability is scoped to a destination and displayed inside Market Intelligence. The dashboard links to market selection, pricing, Consultant and Readiness. The product detail and Studio carry an optional destination hint. The dashboard has no saved assessment, action history, commercial claims or inferred completion. |

The authorized catalogue and portfolio reads run independently, alongside the optional selected product read. No per-product fan-out, new endpoint, shared store or migration is required. The selected product is user-chosen and does not default to the first product. The history URL contains only the product selector and a bounded destination code. [Product and portfolio contract](../api/product-portfolio-contract.md)

## Product and destination context

Product Detail is the owner-verified hub for editing, photo management, Studio, Market Intelligence, Consultant, Readiness and, for active products, Portfolio. Archived products keep lifecycle recovery and access to the existing Studio view. The hub withholds active tools on archived products. Photo analysis needs a photo and a functioning local AI service. Pricing and Readiness can be used without model inference. Missing information and assessed pilot scope are disclosed by the receiving tool using its existing rules.

Handoffs admit only known destination selectors. Market Intelligence uses `USA`, `GBR`, `DEU`, `FRA` and `AUS`. The receiving Consultant and Readiness use the corresponding jurisdiction codes `US`, `GB`, `DE`, `FR` and `AU`. EU-wide and Sri Lanka selectors have no Market Intelligence country mapping. A market entry without a compatible hint falls back to the workspace's visible default and its market picker. The Consultant retains general mode and requires the artisan to attach the product and choose the destination. Readiness offers the hint only when current availability includes that option and requires an explicit assessment. Country mappings supply navigation context only. Product names, revisions, costs, consultation text and market results never travel as query parameters.

The receiving page serves the current owner-scoped product. Existing revision checks, abort controllers and response identity checks still determine whether work can be used. Product and destination changes supersede in-flight results. Editor and Studio paths carry the product and target back to detail. Readiness actions can return to a fresh assessment with the selection offered again. Readiness does not restore a score from a link or write an action completion when a page is visited. [Market contract](../api/market-intelligence-contract.md) · [Consultant contract](../api/export-consultant-contract.md) · [Readiness contract](../api/export-readiness-contract.md)

## Readiness and action behavior

The existing deterministic policy has 18 criteria in six dimensions. Business, product, fulfilment, finance, market and documentation weights remain 20, 25, 20, 15, 10 and 10. A criterion earns weight only when met. Confirmed non-applicability removes its weight from the denominator. Unknown, stale and conflicting evidence earn no points. Scores below the 70% evidence coverage gate are withheld, and ratios retain the existing half-up basis-point rounding. Owner-approved current analysis fields can corroborate authoritative product values. Unconfirmed suggestions supply no points. Readiness compares current business and product revisions and verifies them again before returning results. [Phase 11 scoring policy](phase-11-export-readiness-architecture.md) · [Historical genuine verification](phase-11-final-verification.md)

The existing fields cover business profile and objectives, catalogue status and description, materials and technique, offer state, minimum order, applicable made-to-order lead time, recorded selling price and production cost, and item dimensions and weight. Subtype is a bounded Market Intelligence choice or derived from supported catalogue facts. Photographs are shown as a dashboard completeness check and support Studio. Production capacity, packed dimensions, packaging plans and a document inventory are unavailable as verified fields. Items are never inferred from a photo, asking prices or aggregate trade statistics.

Actions preserve backend IDs, ordering, priorities, source relationships, finance deduplication and prerequisite dependencies. Product activation leads to the lifecycle controls. Product-data actions lead to the editor with an explicit return control that uses its existing unsaved-changes confirmation. Cost-coverage actions also offer the existing cost-based pricing form. A pricing scenario does not update catalogue values. Packaging and documentation actions explain where the app's collection ends, and country-specific findings remain withheld or outside reviewed scope when required. EUR-Lex editions `02011R1007-20180215` and `02023R0988-20260529` remain `review_required` for regulatory findings and substantive or outward delivery. Operational score, evidence coverage, destination-specific requirements, and legal eligibility remain distinct. [Phase 12.4 source review](phase-12-rag-generation-refinement.md#rights-and-grounding)

## Verification

| Check | Observed result |
| --- | --- |
| Real local application processes | FastAPI health returned HTTP 200 and an anonymous catalogue request returned 401. Next.js rendered the login route with HTTP 200. The Docker blocker prevented fresh owner sign-in and local provider, database and volume checks. |
| Controlled integrated journey | Chromium used controlled Auth and API responses. It followed dashboard product selection, product detail, explicit GBR market selection, withheld observed listings with World Bank context, a cost scenario, explicit GB Consultant attachment and abstention, then an outside-scope readiness result. It followed an action into the editor, confirmed the discard of an unsaved edit and returned to a fresh assessment. Back and forward navigation did not restore a score. Missing and archived products did not get active dashboard context. |
| Additional controlled coverage | The Market suite checked locale, theme, keyboard navigation, viewport widths, reduced motion, stale-revision recovery and late result cancellation. Focused backend and frontend tests covered owner and revision checks, exact score rounding and withholding, action dependencies and finance deduplication, permission withholding, destination mapping and dashboard totals. |
| Automated checks | 340 focused Pytest tests passed with the existing Starlette/httpx warning. 155 focused Vitest tests passed. Seven distinct controlled Chromium scenarios passed across the Market and Readiness suites, and the integrated scenario passed a focused rerun after the editor return safeguard. Ruff, Python dependency checks, frontend ESLint, TypeScript and Next.js production build passed. The Playwright test listeners required cleanup on Windows after execution. |

Several Phase 12.4 Sinhala and Tamil labels had been stored as sequences of question marks. Phase 12.5 repaired the affected Consultant and Readiness strings and added a regression check for native-script output. The repaired and new copy still requires native-speaker review.

## Security and release scope

Dashboard reads use the existing strict authenticated client, private read policies and owner-scoped loaders. Mutation routes, same-origin checks, revision guards, source gates, public portfolio projection and synthetic mode are unchanged. Missing or other-owner product IDs use the existing generic owner-private access outcome. The 14 SQL migrations, historical records, prior fixtures and acceptance thresholds were preserved. The unavailable local engine prevents repeating live historical fingerprints. Historical Auth integrity findings remain open. [Security and preservation register](phase-12-system-audit.md)

For the local competition, show one product through observed availability and World Bank context, cost-based pricing, a clearly labeled Consultant abstention, and the independent Readiness score or withholding, coverage and preparation actions. The integrated Chromium fixture can rehearse this path. Phase 12.8 must exercise the actual owner session, restricted reader, database, Storage and publication boundaries before describing it as a genuine end-to-end demonstration. Phase 12.6 can apply the approved visual direction over the stable data and navigation.

The suggested commit is `feat: connect dashboard and export preparation workflows`. The index is empty. Technical approval is pending.

## Changed files

```text
docs/architecture/development-roadmap.md
docs/architecture/phase-12-cross-module-integration.md
docs/architecture/phase-12-system-audit.md
frontend/src/app/(application)/dashboard/page.tsx
frontend/src/app/(application)/products/[productId]/edit/page.tsx
frontend/src/app/(application)/products/[productId]/market-intelligence/page.tsx
frontend/src/app/(application)/products/[productId]/page.tsx
frontend/src/app/(application)/products/[productId]/studio/page.tsx
frontend/src/features/dashboard/business-overview.tsx
frontend/src/features/export-consultant/handoff.ts
frontend/src/features/export-readiness/results.tsx
frontend/src/features/export-readiness/workspace.tsx
frontend/src/features/market-intelligence/workspace.tsx
frontend/src/features/products/product-detail.tsx
frontend/src/features/products/product-editor.tsx
frontend/src/features/products/product-lifecycle.tsx
frontend/src/features/products/studio/product-studio.tsx
frontend/src/features/workspace/product-journey.ts
frontend/src/i18n/messages/en.json
frontend/src/i18n/messages/si.json
frontend/src/i18n/messages/ta.json
frontend/tests/components/business-overview.test.tsx
frontend/tests/components/workspace-routing.test.tsx
frontend/tests/market/workspace.spec.ts
frontend/tests/unit/export-readiness.test.ts
```
