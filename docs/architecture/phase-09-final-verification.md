# Phase 09 final integration verification

Step 9.7 is complete and technically approved for continued local development and subsequent integration into `develop`. Phase 09 implementation and local verification are complete. Integration is pending. The verification started from a clean `feature/market-intelligence` checkout at `11ff9a2ae5d853d6d6030bbc6cffddf737cc312c` with an empty index. Local, remote-tracking and live GitHub refs agreed for that branch, `develop` at `4d4ab85` and `main` at `9d3182a`. [Roadmap](development-roadmap.md#phase-09-market-intelligence)

## Integrated workspace and real local API

The protected picker at `/market-intelligence` and product workspace at `/products/{productId}/market-intelligence` use same-origin `/api/products/{productId}/market-intelligence` handlers. The handlers forward `GET /availability`, `POST /matches`, `POST /pricing` and `POST /gaps` to the same suffixes under `/me/products/{product_id}/market-intelligence` on FastAPI. The operations share `market-taxonomy-v1` and `market-retrieval-v1` and retain `market-ranking-v1`, `market-pricing-v1` and `market-gap-v1`. [Architecture](phase-09-market-intelligence-architecture.md) · [API contract](../api/market-intelligence-contract.md)

Inference-disabled Uvicorn returned HTTP 200 for health and OpenAPI with 25 paths and 33 operations. A read-only check extended the existing local gap smoke runner in memory. It reused the retained revision-3 disposable bag, a second retained owner, real owner-scoped database connections and the restricted local reader. All eight success responses across the two evidence modes passed the existing frontend request, response and scope schemas. FastAPI agreed across operations on product identity, revision, reviewed subtype, USA, USD, `each`, mode, shared scope counts, source provenance and freshness. Current rights-check timestamps can differ between requests.

| Retained USA / USD / `each` / `textile_bag` scope | Observed | Explicit fictional demonstration |
| --- | --- | --- |
| Eligible listings and price comparables across all four operations | 0 and 0, `no_authorized_evidence` | 12 and 12 |
| Matching | Empty groups | 10 displayed by default and all 12 at limit 25 |
| Asking-price statistics | Withheld | USD 25.35 minimum, 44.26 Q1, 66.32 median, 83.14 Q3 and 96.63 maximum |
| Independent results | Catalogue review and valid owner-cost scenarios remained available | Findings and prices were scoped to the fictional sample |

The default 10 ranked rows were an exact prefix of the 12-row result. The leading fictional bags were 0191 at 0.50, 0181 at 0.50 and 0196 at 0.25. All five returned pricing provenance references agreed with the full ranking on listing, observation, run, source, date and freshness. The display limit left the price statistics unchanged. Controlled backend tests covered at least two comparable fields, equal field weighting, omission of unknowns, zero for known differences, eight-decimal scores, recency and UUID tie-breakers, compatible same-modality signals and weight renormalization. Real demo matching was structured-only, with text and visual unavailable and strict hybrid returning `409 EMBEDDINGS_REQUIRED`. [Ranking policy](phase-09-market-matching-verification.md#ranking-policy)

With confirmed cost 40 and fee 0.10, the observed-mode cost scenario returned 44.45 break-even, 53.34 at 20% markup and 57.15 at 20% margin, using backend Decimal arithmetic. A missing fee or unknown required cost withheld the floor. Explicit zero stayed distinct from unknown and from a declared non-applicable cost. Pricing and gaps agreed on `incompatible_currency` and `unknown_tax_basis` for identical positioning inputs, and gaps returned the same quartiles. Tax and condition gates were exercised separately in the controlled tests. An explicit unavailable FX reference returned `422 CONVERSION_RATE_UNAVAILABLE`. [Pricing policy](phase-09-pricing-verification.md)

Independent counts reproduced orange 0/12, purple 2/12, exact orange plus purple 0/12 and striped pattern 2/12. Tests covered missing-value exclusion and the strict below-20% uncommon threshold. The separate category comparison found 18 scarves and 12 bags out of 30 known listings in each of USA/USD and GBR/GBP, for a zero-point difference. The category samples remain distinct from the primary subtype cohort. Coverage, attributes, assortment, price positioning and independent catalogue review were exercised. [Gap rules](phase-09-gap-verification.md)

## Frozen fictional matching evaluation

The existing `python -m scripts.evaluate_market_matching` runner reproduced two development and two held-out cases, 48 distinct fictional listings and zero eligibility violations. It validated each frozen cohort digest. The frozen judgment file SHA-256 is `88ea7a6a66be0d5ec3c479c7c4597b4f36d19dfbefdbffec2d1025b051c843c8`. [Frozen fixture and evaluation method](phase-09-market-matching-verification.md#frozen-fictional-evaluation)

| Split and method | Recall@5 | Precision@5 | MRR@5 | nDCG@5 |
| --- | ---: | ---: | ---: | ---: |
| All four, structured | 0.875 | 0.550 | 1.000 | 0.945 |
| All four, recency baseline | 0.313 | 0.250 | 0.396 | 0.136 |
| Held-out, structured | 1.000 | 0.500 | 1.000 | 1.000 |
| Held-out, recency baseline | 0.250 | 0.200 | 0.125 | 0.090 |

These scores measure structured ranking on four fictional briefs. The thresholds remain provisional for commercial use.

## Evidence policy and authentication

The restricted SQL projection requires current collection, retention and analytics rights, verified source status, the approved revision, unexpired permission and the frozen fictional artifact. The approved fictional-only display and redistribution scope is enforced by the reviewed source and revision allowlist. Current grants enable the reader to select the projection in read-only transactions. Local privilege checks denied writes and direct reads of the source observations, private products and Storage, and denied anonymous and authenticated Data API roles access to the market schema. Shared retrieval applies reviewed taxonomy, UTC freshness, future and undated exclusions, currency and offer basis, distinct latest-listing deduplication and evidence-mode isolation. Final rights checks safeguard delivery. WDI aggregates remain outside product-level matching, prices and demand. [Restricted reader and evidence policy](phase-09-evidence-retrieval-verification.md)

Actual ordinary-session admission returned private HTTP 401 for missing and malformed credentials on all four routes. With retained identities supplied by the existing verification harness, all four returned HTTP 404 for the other owner and HTTP 409 for a stale revision. The same-origin allowlist, request validation, server-only token forwarding and private `no-store` responses were checked. Controlled browser authentication used the isolated development test proxy. Fresh provider sign-in and the genuine authorized browser-to-FastAPI journey remain pending because no authorized disposable sign-in credentials were supplied. Historical accounts and sessions were preserved.

## Browser, visual review and regressions

Controlled Chromium exercised the protected picker, market and product changes, explicit fictional mode, comparisons, cost scenarios, accessible quartile values, optional assortment scope, catalogue actions, provenance, switching back to observed, stale revision refresh and service retry. It also held an old fictional matching request while the user changed market and returned to observed. Chromium reported the request aborted, and the later observed result stayed in scope.

The three locale catalogs have 358 workspace keys each. Catalog tests verify key and interpolation parity. The renderer uses a localized fallback for unknown codes. Browser verification covered visible keyboard focus, reduced motion, light, dark and system appearance and reflow without horizontal overflow at 375, 768 and 1440 px. The six existing controlled screenshots were visually inspected for hierarchy, typography, spacing, alignment, contrast, clear fictional labels, empty states, controls and readable numerical chart alternatives. Some closed comparison-type selects clip long translated text at narrow widths. The native options retain their labels and are selectable when opened. Carry this minor limitation into Phase 12 localization and responsive polish. The archived insights screenshots show an older controlled fixture that incorrectly marked 25% as uncommon and inferred an opportunity. The corrected fixture uses zero out of five known values and identifies the fictional result as sample evidence. The production rule remains strictly below 20%. [Ignored screenshots](../../frontend/tests/products/test-results/market-intelligence/)

| Verification | Result |
| --- | --- |
| Focused backend and frontend | 202 market Pytest cases and 22 Vitest cases passed |
| Final backend | 878 tests passed, with the existing Starlette TestClient deprecation warning |
| Final frontend | 210 Vitest tests passed across 27 files |
| Static checks and build | Ruff lint and format, pip check, ESLint, TypeScript typecheck and production build passed |
| Controlled browser | 3 Market Intelligence and 7 existing workspace Chromium tests passed |

## Preservation and Phase 10 handoff

The existing audit matched 107 historical fingerprints, 14 supplemental comparisons and 54 Storage files. Read-only counts verified 14 migrations, 300 fictional listings, 900 fictional observations, 90 WDI observations with 89 numeric and one missing, four product vectors and 130 knowledge vectors. The historical data, permissions, model and environment files, frozen evaluations and cleanup manifests remained at their recorded baselines.

Phase 10 is ready to begin after successful Phase 09 integration into `develop`. It can use two approved official document editions, 122 versioned knowledge chunks, 130 multilingual E5-small vectors and restricted pgvector retrieval with citation provenance. Preserve the frozen knowledge evaluation. Its recorded held-out Recall@5 was 5/6 in English, 3/6 in Sinhala and 2/6 in Tamil, with overall MRR@5 of 0.528. Carry forward native-speaker review, bilingual terminology, query translation and hybrid retrieval evaluation, and measure answerability and abstention separately from ranking. [Phase 07 retrieval handoff](phase-07-data-architecture.md#later-phase-interfaces) · [Local knowledge baseline](../deployment/local-supabase-development.md#step-76-local-official-vector-retrieval)

All 15 Phase 12 requirements remain in force. Fresh provider sign-in and genuine authenticated browser verification, native-speaker review, independent visual approval and translated select clipping review remain pending. Observed commercial listings, approved FX and authorized commercial embeddings remain unavailable. Commercial relevance, genuine multimodal commercial retrieval and commercial threshold validity remain unmeasured. [Release requirements](development-roadmap.md#phase-12-release-blocking-ai-product-studio-verification)
