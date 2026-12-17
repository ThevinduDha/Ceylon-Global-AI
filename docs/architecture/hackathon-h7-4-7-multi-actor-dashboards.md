# H7.4–H7.7 multi-actor dashboards

Issue #52 · Lotus Bloom · `feature/multi-actor-auth-premium-ui` · Baseline `b33ca84`

H7.1 remains a technical **PARTIAL PASS** under its conditional local acceptance. Its final rehearsal still covers a pre-existing Artisan’s password login, historical private media delivery to that owner and anonymous discovery over HTTP. [H7.0 design](hackathon-h7-0-multi-actor-ui-ux-specification.md) · [H7.1 evidence](hackathon-h7-1-multi-actor-authentication.md) · [H7.2–H7.3 review](hackathon-h7-2-3-landing-and-login-ui.md)

## Dashboard behavior and data

| Milestone | Verdict | Implementation and data |
| --- | --- | --- |
| H7.4 · Shared framework | **PASS** for local UI and live authorization checks | The Artisan rail also serves the Buyer and Operator dashboards. Desktop collapse persists per actor as a local layout preference. The mobile drawer handles Escape and returns focus. The header provides the current destination, account and sign-out, language and appearance. Ordinary session admission and the authoritative role check control entry. |
| H7.5 · Artisan Atelier | **PASS** for targeted browser, isolated owner-data and live owner checks | Catalogue totals, status counts and category counts come from an aggregate over the admitted owner’s complete catalogue, including archived items. Portfolio status distinguishes private, published and listed. The latest ten Studio rows show saved state and time. Selecting a product makes its current operational readiness dimensions available where the existing scoring policy releases them. The score display retains withheld and provisional states. Existing H1–H6 routes and actions remain available. |
| H7.6 · Global Buyer Gallery | **PASS** for the shared Buyer API and browser rehearsal | Discover currently listed artisans and products by name and category. Cards use current approved publication image references and link to the public showcase and its approved contact section when present. The collection stores owner-scoped references to a published artisan or a stable, opaque product handle. Reads rejoin the current edition and show an unavailable item when its public selection is withdrawn. No historical copy is stored in the collection. |
| H7.7 · Intelligence Command Centre | **PASS** for the shared read-only rehearsal | Restricted SQL views provide the source registry, eligible-source coverage, recent recorded ingestion, quality outcomes, retained market row counts split by observed and synthetic mode, eligible knowledge chunks by jurisdiction and language, and retained World Bank coverage. The dashboard exposes allowlisted configured model runtime states. The API response is the only live health signal shown. |

The Artisan trade chart reuses the retained World Development Indicators series and the existing attribution and reporting-year table. Imports and exports are in current USD. Trade openness is percent of GDP. Missing values remain chart gaps. The Operator completeness chart counts retained market observations with category, price and currency present, divided by the observed or synthetic cohort’s retained row count. Knowledge totals cover active, permitted, effective records from the existing evidence view. Ingestion shows up to 20 retained runs. Eligibility describes evidence permissions and does not indicate upstream uptime. Model accuracy and runtime performance remain uninstrumented on this surface. The historical H6.5.1 Studio result and CPU embedding limitation are recorded separately. [Historical verification](hackathon-h6-5-2-mvp-acceptance.md)

## Database and authorization

- `20261217150000_create_buyer_gallery.sql` adds opaque public product handles, a Buyer-scoped collection protected by RLS and a current-publication projection. Existing public directory and showcase contracts stay in use.
- `20261217151000_create_operator_evidence_projection.sql` adds the report views and a dedicated read-only connection principal. The role receives aggregate and allowlisted row access through the views. It exposes no raw evidence tables, credentials, diagnostic payloads or private Artisan data.
- The migrations were run on disposable PostgreSQL 17.12 with the prior selected migration history and a schema-compatible Auth fixture. SQL checks used two owners and two Buyers and exercised catalogue isolation, save replay, cross-Buyer denial, discoverability opt-out versus existing direct access, stable asset replacement, broken edition assets, suspended Buyer access and Operator grants. Deferred commercial and regulatory migrations were excluded.
- The shared runtime uses separate SCRAM credentials for `cgai_buyer_login` and `cgai_operator_login`. The rehearsal supplied them to FastAPI through `CEYLON_BUYER_DB_PASSWORD` and `CEYLON_OPERATOR_DB_PASSWORD`, using the ignored, Windows user-encrypted `dashboard-runtime.dpapi` vault under `backend/test-results/h7-4-7/`. The credentials remain server-only and the application uses the existing development-only actor gate. The temporary rehearsal processes stopped after verification.

### Shared activation and targeted rehearsal · 17 December 2026

**PASS for the targeted shared rehearsal.** Initial preflight found one published edition with discovery disabled and one active Buyer. After the owner authorized a fictional fixture, the demo Artisan created one active fictional product from existing illustrative swatch artwork, reviewed and approved its portfolio, and explicitly opted in to discovery through the owner APIs. The original draft product and unrelated published edition were preserved. One additional fictional Buyer completed normal signup, Mailpit email proof and ordinary sign-in with server-assigned Buyer access.

The branch and HEAD were `feature/multi-actor-auth-premium-ui` and `b33ca84`. The pre-migration ledger held the expected 19 entries through `20261217141000`. Only the two reviewed dashboard migrations ran, in one transaction. The final ledger has 21 entries through `20261217151000`. The deferred commercial and regulatory migrations are absent.

| Reviewed migration | SHA-256 at preflight |
| --- | --- |
| `20261217150000_create_buyer_gallery.sql` | `686bdaaa602a25bdd4f47ab72664df4df873280fc6b996d140db8af2fff0c726` |
| `20261217151000_create_operator_evidence_projection.sql` | `e7b05c26b3a2885614d59912dbc146ad073fb5074bf1f43c413575f6c3f974d9` |

The original private archive checksum was revalidated. A refreshed PostgreSQL archive taken after fixture setup used mode `0600`, measured 1,241,254 bytes and had SHA-256 `0d17bc42e6e1e242bf3c755ef267e9174f66f2e1633e1165e58c5974c26e16f5`. `pg_restore --list` confirmed the required entries and `pg_restore --file=/dev/null` verified archive readback. The ledger and all 26 protected-relation fingerprints matched across the backup and migration.

| Live check | Result |
| --- | --- |
| Artisan | The dashboard reconciled two owned products, one active and zero archived. It loaded 15 retained World Bank observations and had zero saved Studio rows for this demo owner. All eight tool destinations returned HTTP 200 in the authenticated browser. |
| Buyer | The approved fictional edition appeared in artisan and product browse results. Artisan and product saves persisted on browser reload. The second Buyer saw an empty collection before saving and could not remove the demo Buyer’s save. Withdrawal removed the edition from browsing, redacted details from both collections and returned 404 on attempts to save it again. Republishing only the fictional edition retained its opaque product handle. The demo Buyer’s test saves were removed. |
| Operator | The live browser displayed the retained registry and evidence views. The API reported 10 registered sources, 10 retained runs, four quality groups, one market cohort and one knowledge group. The restricted SQL connection reported read-only mode and denied privileges on private tables. Operator POST returned 405. |
| Authorization and cleanup | Six cross-role endpoint requests returned 403, and three anonymous dashboard requests returned 401. The authenticated browser also rejected wrong-role direct navigation and signed out each actor. The temporary Buyer, its Auth identity, role, signup event, enrolment intent, save and Mailpit proof were removed. |

Live data exposed a Buyer HTTP 503 when strict validation received a PostgreSQL JSONB image UUID as a Python string. The gallery and saved-collection handlers now validate the JSON projection at the boundary. Two focused regressions and the full targeted live rehearsal passed after the fix. The migration hashes remained unchanged.

The final comparison retained all 26 pre-existing protected-relation fingerprints after accounting for authorized fixtures, the additive gallery handles and demo sign-in timestamps. The final active role inventory returned to 39 Artisans, one Buyer and one Operator. The new fictional product, image and listed edition remain for the demonstration. The original unrelated published edition remains outside discovery.

## Verification and screenshots

Verification is scoped to the new dashboard behavior and the existing workspace and authorization boundaries. Chromium uses controlled responses and fictional browser data, and the database checks run in isolation.

| Check | Result |
| --- | --- |
| Frontend | ESLint, TypeScript and the production build passed. Focused Vitest passed 28 tests in three files. |
| Backend | Ruff lint and format passed. Focused Pytest passed 55 cases covering role denial, revoked roles, Buyer mutations, Operator read-only routing and connection boundaries. Starlette emitted its existing TestClient deprecation warning. |
| Database | Both candidate migrations and the selected baseline applied to disposable PostgreSQL. The isolated permission and publication assertions passed. |
| Chromium | Nine cases at 375, 768 and 1440 px covered the three dashboards, desktop rail preference, mobile drawer focus, direct-link denial, Buyer search and save/remove, withdrawn-item redaction, Sinhala and Tamil rendering, dark appearance and sign-out through the existing callback. |
| Git | Whitespace and credential-literal checks passed. Git reported line-ending conversion warnings in four tracked files. |

The review set contains 18 viewport and full-page images for the three actors at 375, 768 and 1440 px. Final captures wait for the chart bars and the lead Buyer image. Buyer images in these captures use approved illustrative assets with fictional listings. The development browser emitted a React script-render warning during navigation and a largest-contentful-paint hint for the second gallery image. [Dashboard screenshots](../../frontend/test-results/h7-4-7-screenshots/)

## Limitations and readiness

The gallery and saved collection show 12 items per page, through page 50. The Operator registry and corpus breakdown are bounded to 100 entries or groups, and ingestion history shows the latest 20 recorded runs. Current service configuration is available. Dedicated uptime instrumentation, real-time ingestion health, fresh model verification and screen-reader or native-speaker qualification are outside this pass. No AI inference, paid requests or hosted deployment ran in this cycle.

Ready for project-owner commit review with the isolated and targeted shared checks recorded. Live Buyer verification covered approved projection data and collection behavior. Public showcase image delivery still requires the existing publication-reader credential, which was unavailable for this rehearsal. H7.1’s deferred checks remain in force.

The working tree has 25 modified and 20 new files at `b33ca84`. This activation changed four files within the listed inventory: the dashboard API handler, its focused backend test, this report and the roadmap. The original H3 stash `e1c4a9b` is intact, and H7.8 remains pending.

## Changed-file inventory

- Backend runtime and contracts · `backend/.env.example`, `backend/app/main.py`, `backend/app/api/router.py`, `backend/app/api/routes/dashboards.py`, `backend/app/core/config.py`, `backend/app/core/profile_database.py` and `backend/app/schemas/dashboards.py`.
- Frontend routes · `frontend/src/app/(application)/dashboard/page.tsx`, `frontend/src/app/(application)/market-intelligence/page.tsx`, `frontend/src/app/buyer/dashboard/page.tsx` and `frontend/src/app/operator/dashboard/page.tsx`.
- Dashboard features under `frontend/src/features/dashboard/` · `actor-contract.ts`, `actor-data.ts`, `actor-workspace.css`, `actor-workspace.tsx`, `artisan-insights.tsx`, `business-overview.tsx`, `buyer-gallery.tsx`, `buyer-save-action.ts`, `buyer-save.tsx`, `dashboard-chart.tsx`, `dashboard-loading.tsx` and `operator-dashboard.tsx`.
- Frontend integration · `frontend/src/features/auth/components/auth-intl.tsx`, `frontend/src/features/auth/server/actor.ts`, `frontend/src/features/auth/server/admission.ts`, `frontend/src/features/market-intelligence/contract.ts`, `frontend/src/features/portfolio/portfolio-contract.ts` and the three message files `en.json`, `si.json` and `ta.json` under `frontend/src/i18n/messages/`.
- Shared shell under `frontend/src/features/workspace/` · `workspace-mobile-navigation.tsx`, `workspace-navigation.tsx`, `workspace-rail-toggle.tsx`, `workspace-shell.tsx` and `workspace.css`.
- Database and verification · the two listed migrations, `supabase/tests/h7_dashboard_boundaries.sql`, `backend/tests/test_actor_access.py`, `frontend/playwright.dashboards.config.ts`, `frontend/tests/dashboards/actors.spec.ts` and `frontend/tests/components/workspace-routing.test.tsx`.
- Documentation · this report and `docs/architecture/development-roadmap.md`.
