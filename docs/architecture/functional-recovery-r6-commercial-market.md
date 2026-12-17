# R6 — Commercial Market integration and safe fallbacks

December 13, 2026 (Asia/Colombo) · **Partial pass for local implementation. Production release is blocked.**

Work started on the clean `feature/commercial-market-integration` branch at `7eb5caf`, tracking `origin/feature/commercial-market-integration`. The owner manually verified post-merge R5 GitHub Actions CI as passing. R6 changes the restricted read and final rights check, prepares a forward projection and verifies controlled delivery to the existing workspace. Genuine commercial evidence and a qualified hybrid runtime are still unavailable. [R3 ingestion and rights](functional-recovery-r3-commercial-evidence.md) · [R4 runtime qualification](functional-recovery-r4-ai-runtime.md) · [R5 vectors and release gates](functional-recovery-r5-ai-studio-vectors.md)

## Phase A implementation audit

| Area | Baseline, repair and remaining boundary |
| --- | --- |
| Ingestion and storage | R3 already validates the versioned partner JSON feed, source rights, input fields and hashes before the existing Bronze/Silver/Gold process. The private Gold tables retain source, listing, run and observation identities. The restricted writer has no authority to approve a grant. R6 uses the existing Gold rows and exact artifact digest. |
| Restricted reader and API | The existing read-only market role can select only the frozen demo projection. The four protected routes already check ordinary admission, business, owner product, revision and scope. The existing count-only rights recheck could accept the same ID after a projected field or its attribution changed. R6 binds delivery to the exact projected row. |
| Structured ranking, comparable prices and gaps | The existing selector enforces taxonomy, destination, currency, unit and freshness. It tracks bounded sample completeness and deduplicates latest eligible quotes by source, market and external ID. Structured ranking weights, deterministic ties, Decimal statistics, five-offer minimum and rarity rules are reused. The forward projection also reconciles URL aliases in the one-source pilot. |
| Cost and FX | Known per-item production, packaging, seller shipping, fixed fees and other costs plus the confirmed percentage fee determine the floor. Materials and labour can be included in the confirmed production total. Unknown costs and fees withhold the corresponding estimate. Margin and markup use separate formulae. Native-currency analysis already works. The existing explicit rate reference returns `422 CONVERSION_RATE_UNAVAILABLE`. |
| Multimodal ranking | Controlled vectors pass the existing profile, modality, dimension, norm, owner revision, evidence lineage and rights checks. R4 startup and R5 candidate parity are open. No authorized market-vector projection or compatible deployed runtime exists. The API supplies no market vectors. The default labels structured output, and strict hybrid with an eligible comparison requires both vector modalities. |
| Workspace and fallbacks | The protected proxy keeps credentials server-side and uses private, no-store responses. Product and scope changes invalidate pending results. The workspace starts in observed mode, requires an explicit switch to the labeled demo and can show WDI aggregates independently. Existing English, Sinhala and Tamil screens and price displays are reused. |

## Restricted commercial projection

`20261213120000_project_approved_market_offers.sql` replaces the existing view definition in place. The frozen synthetic branch, columns and types are preserved. The market role continues to select through the security-barrier view. The view owner supplies access to the underlying relations and the reader keeps its existing narrow grants. The view exposes only the existing 27 projection columns. The underlying listing URL is used for deduplication and is excluded from the view. The reader receives no raw provider rows, reference URLs, source policy JSON, descriptions, media, vectors, writes or registry privileges.

The observed branch requires an active verified non-synthetic marketplace source, a recorded authorization reference, collection, retention and analytics rights, and an unexpired permission. The separately reviewed `permitted_scope.market_delivery` object must carry the current `permission_revision`, the `authenticated_market_workspace` audience and all three approved uses `structured_matching`, `comparable_pricing` and `gap_analysis`. The designated registry operator records approved markets, product types and fields in both delivery and existing `direct_market_feed` scopes. The program requires the same market and subtype in both scopes and checks the authoritative category mapping. The provider's `external_id` and availability require explicit approval in both scopes. The generated UUIDs, canonical category, source attribution and quality status supply provenance. The application uses `external_id` for identity and omits it from API responses.

`approved_runs` maps specific successful Gold run UUIDs to their exact artifact SHA-256. `approved_observations` maps observation UUIDs to individual SHA-256 values. The authorization reviewer must reconcile each selected observation and listing against the approved artifact before recording those values. Compute the digest from `jsonb_build_array(to_jsonb(o) || jsonb_build_object('observed_at', o.observed_at AT TIME ZONE 'UTC', 'source_updated_at', o.source_updated_at AT TIME ZONE 'UTC'), to_jsonb(l))::text` encoded as UTF-8, using the Gold observation `o` and listing `l`. Use only reconciled rows in the grant. The writer can append observations that reference a terminal run. Requiring both approvals keeps such rows out of delivery until explicitly reviewed. A listing-level withdrawal must remove approvals for every retained version of that listing. A source-wide withdrawal can disable the source or expire its permission.

The launch policy uses one reviewed source per market and subtype to prevent cross-provider duplicates supplying the minimum sample. Overlapping eligible sources withhold the scope. The projection reconciles duplicate listing URLs in the same market using normalized host case and default HTTPS port, preserving the URL path for identity. The latest timestamp and then observation ID select the row. A provider must still attest distinct offers and review alternate URLs or variant semantics before activation. Structured attributes, price fields, condition, tax and relevant field-state metadata are exposed only as allowed by both scopes. Price, currency and offer kind are withheld as a group if any lacks authorization. Scope-specific delivery grants need a new permission revision when their intended use changes.

The UTC freshness cutoff excludes future observations and observations older than 90 UTC calendar days. The existing reader labels ages 0–30 recent and ages 31–90 eligible with disclosed age. R6 recomputes SHA-256 over the exact safe row after the final owner read and compares the result by observation ID. Row removal or a changed projection invalidates that snapshot. Gap analysis checks all returned cohorts in one statement and can fall back to a separately rechecked primary cohort. The digests stay server-side. This also protects deployments using the current synthetic-only view. The application advertises `market-retrieval-v2` and keeps the four public endpoint shapes and existing taxonomy, pricing, gap and ranking versions. Rights verification reflects the final PostgreSQL statement snapshot. A withdrawal committed after that statement begins can affect the following request while the current response is still in flight. Newly eligible rows that leave retained rows intact also take effect on a subsequent retrieval.

**Migration disposition.** Prepared and unapplied. PostgreSQL ran only the SELECT body in read-only transactions. R6.1 reproduced the 27 column names, order and types, 900 fictional observations and zero observed observations on local PostgreSQL 17.12. Statement-local fictional rows covered scope and expiry, run and observation approval, row changes, field redaction, source overlap, URL aliases and date boundaries. The existing view is owned by `postgres`, uses `security_barrier`, and grants the market role SELECT while denying it direct access to the four private tables. Those tables have RLS disabled. Owner permissions and the view predicates provide the boundary. CREATE OR REPLACE VIEW preserves the existing owner and grants by design. Applied-view ACLs, lock behavior, query plans and timeout headroom with authorized observed rows still require verification. [PostgreSQL 17 view semantics](https://www.postgresql.org/docs/17/sql-createview.html)

## Acceptance and independent reconciliation

| Criterion | Status | Evidence and limitation |
| --- | --- | --- |
| Reader and API contracts reviewed | Complete | Compared the four routes, restricted projection, R3 loader, the browser contract and R4/R5 gates. No operation or response shape changed. |
| Required forward projection prepared | Complete for review | Read-only PostgreSQL SELECT and output-type checks passed. Application remains approval-gated. |
| Commercial permissions enforced | Verified in read-only SQL fixtures and automated regressions | Invalid or insufficient permission excluded rows or fields. Same-ID redaction invalidated the retained digest. Actual source grants and applied-view grants remain open. |
| Structured and cohort compatibility | Verified with controlled and historical fictional evidence | Scope mismatches, stale/invalid rows, superseded quotes, ranking ties, unsupported units and incomplete samples were exercised. Genuine partner relevance remains open. |
| Five-offer minimum | Verified with PostgreSQL-backed fictional rows | Zero through four withheld statistics. Five and six eligible observations produced the independently calculated distributions below. Alias duplication did not add a comparable. |
| Decimal pricing and quartiles | Verified | Five-number fixtures and existing exact-scale, rounding, missing prices, duplicates and cost tests passed. Published equivalent uses tax-excluded new fixed per-item offers and excludes buyer shipping. |
| Gap thresholds | Verified with controlled evidence | Tests exercised minimum evidence count, coverage below/at/above 80% and strict rarity below/at/above 20%. Fewer than five known compatible values withholds the attribute signal. Thin or fictional evidence establishes no demand or sales volume. |
| Stale revision and cross-owner denial | Verified with controlled admission and live restricted reads | Stale product inputs returned 409. Anonymous and ineligible sessions returned 401 and 403. Another owner's product returned generic 404. Automated tests verify denial before opening the market reader. |
| Hybrid compatibility | Controlled only | Profile, modality, 512 dimensions, finite unit norm, candidate association, expiry, embedding rights and staleness are tested. No live compatible market vectors or genuinely distinct candidate rankings were available. |
| Strict hybrid fail-closed | Verified | Existing routes reject missing or stale current pairs or missing compatible evidence modalities. Controlled full-signal ranker tests are separate from production wiring. |
| Authenticated Market workspace | Mock-verified browser and real local restricted database; genuine commercial workflow blocked | Chromium used a controlled ordinary-session fixture through Next.js and exercised all four operations, delayed replies, outage, revision conflict, mode switching and responsive multilingual themes. All four real FastAPI routes also passed with controlled admissions against actual restricted read-only PostgreSQL roles. A fresh genuine provider sign-in on approved commercial rows is pending. |
| Observed versus fictional separation | Verified | The observed read remained empty while the separate demo retained 900 projected rows. Fixture tests carried fictional provenance. WDI context stays aggregate and owner costs stay calculated separately. |
| Data, migration and model preservation | Verified within the recorded scope | The before-and-after inventories matched the R5 closing checkpoint across 31 database relations, 14 applied versions and 58 private Storage objects, including the retained R5 fixtures. The file changes leave historical migrations, model artifacts and frozen evaluation evidence outside their scope. |
| Outstanding commercial, AI and FX gates | Documented | See the release register below. |

| Controlled sample | Independent calculation | Result |
| --- | --- | --- |
| USD 10, 12, 17, 23, 40 | With five sorted values, quartile positions using the zero-based `(n−1)p` convention are 1, 2 and 3. | Min 10.00, Q1 12.00, median 17.00, Q3 23.00, max 40.00 |
| USD 10, 12, 17, 23, 40, 100 | Positions are 1.25, 2.5 and 3.75. Q1 is 12 + 0.25 × 5. Median is 17 + 0.5 × 6. Q3 is 23 + 0.75 × 17. The valid highest price remains in the cohort. | Min 10.00, Q1 13.25, median 20.00, Q3 35.75, max 100.00 |
| Unit cost 40.00, percentage fee 10%, target 20% | Break-even is 40 ÷ 0.90. The markup target is 48 ÷ 0.90. The margin target is 40 ÷ 0.70. Round actionable floors up to the currency minor unit. | 44.45 break-even, 53.34 markup, 57.15 margin |

The API uses a 64-digit Decimal context and half-even display rounding for market statistics. Owner positioning uses unrounded quartiles and requires matching currency, unit, condition and tax basis. The table contains controlled scenarios and calculated owner estimates.

## Safe fallbacks

| Scenario | Actual backend and workspace behavior |
| --- | --- |
| No commercial evidence | Observed results are insufficient. No fictional substitutions occur. The owner can select the labeled demo explicitly. Scoped WDI and valid cost calculations are independent. |
| Missing or withdrawn rights | The projection withholds unapproved rows or fields. A changed in-flight projection invalidates the affected snapshot, returning a sanitized unavailable response. Pricing can return only its independent cost calculation. |
| Stale or future observation | The dated observation is excluded from the commercial window. Insufficient eligible remainder withholds the market summary. |
| Fewer than five compatible offers | The asking-price summary withholds statistics. Structured results and complete cost guidance can still be returned. |
| No compatible embeddings | Default matching labels available scoped structured signals. Strict requests with missing required embeddings return a conflict. |
| Unqualified runtime | The Market route performs no inference. Structured signals, guarded pricing and independent catalogue guidance remain available. |
| Hybrid ranking cannot qualify | Strict requests return a sanitized conflict for missing or stale required inputs. Existing default matching shows structured results when available. Genuine runtime failure injection was outside the unavailable runtime path. |
| FX unavailable | Native-currency results remain available. An explicit rate reference returns `422 CONVERSION_RATE_UNAVAILABLE`. Cross-currency positioning stays unavailable. |
| Insufficient gap coverage | The affected market finding is withheld with its reason and denominator where available. Independent catalogue checks remain available with a verified empty cohort. |
| Stale product revision | The API returns `409 PRODUCT_VERSION_CONFLICT`. The workspace refreshes product state and clears the obsolete result. |
| Authentication denied | The protected workflow returns a sign-in or unavailable state and withholds evidence. |
| Cross-owner request | The API returns generic `404 RESOURCE_NOT_FOUND` before reading commercial evidence. The workspace receives no foreign product or evidence. |

## Verification commands and release register

| Verification | Result |
| --- | --- |
| Backend | `python -m pip check`, `python -m ruff check .` and `python -m ruff format --check .` passed using the project Python 3.14 virtual environment. The five focused Market suites passed 220 tests. `python -m pytest -q` passed 1,379 tests, including existing security and OpenAPI count tests, with the existing Starlette TestClient deprecation warning. |
| Frontend | `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test -- tests/unit/market-intelligence.test.ts` and `npm.cmd run build` passed. Vitest passed 9 cases. Playwright reported 4 passed with controlled server responses and fictional data. The dedicated Next.js test server needed a manual stop during Windows teardown. Existing screenshots were left in place. |
| PostgreSQL and local API | The original read-only projection probe and fixture arithmetic passed. The four local FastAPI routes used controlled admission and real restricted read-only database roles, with zero observed offers and 15 WDI context rows. The original SQL ledger inventory recorded 14 migrations. The two temporary probes and their inventories are Git-ignored under `backend/test-results/r6-market/`. R6.1 reran the four route checks with the saved fictional identities and verified the prepared SELECT through the permanent loopback command below. The original Docker-backed storage and ledger inventory was outside the R6.1 recheck. |
| R6.1 automated verification | The 223 focused backend tests and all 1,382 backend tests passed. `pip check`, Ruff lint and format checks, frontend lint and typecheck, and all nine Market frontend unit tests passed. The backend suite emitted the existing Starlette TestClient deprecation warning. The browser and build results above are from the original R6 run. |

The focused backend and browser commands were run from their respective application directories.

```powershell
.\.venv314\Scripts\python.exe -m pytest -q tests/test_market_intelligence.py tests/test_market_feed.py tests/test_market_pricing.py tests/test_market_matching.py tests/test_market_gaps.py
```

Run the projection verification separately with the existing local market reader and ingestion login configured. The command uses loopback PostgreSQL, read-only transactions and statement-local fictional fixtures.

```powershell
.\.venv314\Scripts\python.exe -m scripts.verify_market_delivery_projection
```

```powershell
$env:CEYLON_MARKET_SKIP_SCREENSHOTS = '1'
npm.cmd exec -- playwright test --config playwright.market.config.ts --grep 'protected Atelier|connects the dashboard|cancels older|recovers from outage' --output tests/products/test-results/r6-market-browser
```

| Gate | Disposition and evidence needed |
| --- | --- |
| Commercial evidence and rights | Blocked pending written permission, scoped registry approval and independent reconciliation of a current real partner cohort. |
| Migration application and verification | Prepared. Obtain separate approval to apply on an authorized target. Verify view ownership, effective role grants, lock duration and live revocation under realistic load. Measure retrieval and final rights checks against an authorized observed cohort. The API row cap limits returned rows. The view can still join, fingerprint and sort a wider eligible set for URL deduplication. |
| AI runtime qualification | Pending R4/R5 cold-start, cleanup, frozen evaluation and runtime parity evidence. Vision and substantive regulatory generation remain disabled. |
| Multimodal hybrid ranking | Blocked pending a qualified owner pair, a separately rights-cleared market vector projection and independent relevance judgments and approved ranking thresholds. |
| FX qualification | Blocked pending an approved rate source, quote provenance and freshness rules, direction, minor-unit rules and independent Decimal reconciliation. |
| Genuine authenticated workflow | Requires a fresh ordinary owner session with authorized commercial evidence, all four operations and a second-owner denial on the actual deployment target. |
| Deployment readiness | Blocked by applicable commercial, deployment, authorization and runtime gates. Hosted activation remains separately approved. |

Review the migration and secure a written single-source pilot grant before requesting permission to apply it. Use a dedicated authorized cohort for the first genuinely signed-in verification. Suggested commit message `feat: prepare rights-gated commercial market delivery ✅`.

## Changed files

- `backend/app/modules/market_intelligence.py` binds final delivery to safe row fingerprints.
- `backend/app/api/routes/market_intelligence.py` and `backend/app/modules/market_gaps.py` check pricing and gap evidence after the final owner read.
- `backend/tests/test_market_intelligence.py` verifies unchanged, changed and revoked projection snapshots.
- `backend/tests/test_market_pricing.py` and `backend/tests/test_market_gaps.py` cover the final rights-check order, revoked comparison fallback and rarity boundaries.
- `backend/scripts/verify_market_delivery_projection.py` reproduces essential SQL and pricing assertions in read-only PostgreSQL.
- `supabase/migrations/20261213120000_project_approved_market_offers.sql` prepares the forward-only projection.
- `docs/api/market-intelligence-contract.md` records the delivery recheck contract.
- `docs/architecture/development-roadmap.md` records local and commercial release status.
- `docs/architecture/functional-recovery-audit.md` records recovery status and remaining acceptance work.
- `docs/architecture/functional-recovery-r6-commercial-market.md` records implementation and verification.
