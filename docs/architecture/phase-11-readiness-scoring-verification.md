# Step 11.2 export readiness scoring verification

The deterministic `export-readiness-v1` engine is implemented for technical review. The clean starting branch was `feature/export-readiness-eligibility` at `2e40cfc125533889aa8ec29b3abc234db8d49159`, the approved Step 11.1 architecture commit. [Approved scoring policy](phase-11-export-readiness-architecture.md#readiness-policy-export-readiness-v1) · [Proposed API contract](../api/export-readiness-contract.md)

## Implemented boundary

`assess_readiness` accepts existing `Business` and `ProductDetail` models loaded under the same admitted owner boundary. It revalidates them with their original schemas, retains the product ID and both revisions, and optionally checks Product Studio `Analysis` records from the owner-scoped presentation path. There are no data access calls. The caller will own authentication, revision and ownership checks when the route is built. An archived or out-of-pilot product yields an outside-scope result at the engine boundary. The future route still returns the existing uniform 404 for archived, missing and foreign products. [Scoring engine](../../backend/app/modules/export_readiness.py) · [Typed results](../../backend/app/schemas/export_readiness.py)

The immutable results use the approved readiness, measure and criterion shapes. The internal result supplies a deterministic policy-and-revision context identifier. Applicability and recommendation message keys are derived properties, so the documented wire fields stay unchanged. An identifier gives context for the result and does not serve as a cache key. Existing typed business facts and catalogue amounts are owner-reported. Product lifecycle and onboarding facts are system-verified. Current matching human confirmations supply `owner_confirmed` provenance for materials and technique. Unconfirmed suggestions and analysis-only values cannot add score. Obsolete confirmations leave usable catalogue facts intact. If an obsolete confirmation is all that remains for a missing field, mark the criterion `stale`. Conflicting current values earn no credit. The pilot has no independently verified scoring input.

## Criterion inventory

| Criterion | Dimension | Weight | Required source fields |
| --- | --- | ---: | --- |
| `BUS_PROFILE` | Business | 8 | Scoped business record, `onboarding_completed_at`, `revision` |
| `BUS_CHANNEL` | Business | 6 | Business `sales_channels` |
| `BUS_STAGE` | Business | 6 | Business `business_stage` |
| `PRD_ACTIVE` | Product | 8 | Catalogue `status` |
| `PRD_DESCRIPTION` | Product | 5 | Canonical catalogue `description` |
| `PRD_MATERIAL` | Product | 8 | Catalogue `materials`, optional current matching confirmation |
| `PRD_TECHNIQUE` | Product | 4 | Catalogue `production_technique`, optional current matching confirmation |
| `FUL_OFFER` | Fulfilment | 8 | Catalogue `availability` |
| `FUL_MOQ` | Fulfilment | 5 | Catalogue `minimum_order_quantity` |
| `FUL_MAKE_TIME` | Fulfilment | 7 | Catalogue `availability`, `lead_time_days` |
| `FIN_PRICE` | Finance | 6 | Catalogue `selling_price`, `currency` |
| `FIN_COST` | Finance | 6 | Catalogue `production_cost`, `currency` |
| `FIN_COST_COVER` | Finance | 3 | Catalogue `selling_price`, `production_cost`, `currency` |
| `MKT_EXPERIENCE` | Market | 4 | Business `market_experience` |
| `MKT_INTENT` | Market | 6 | Business `objectives` |
| `DOC_ITEM_MEASURES` | Documentation | 4 | Catalogue `length`, `width`, `dimension_unit`, `weight`, `weight_unit` |
| `DOC_PACK_PLAN` | Documentation | 3 | No collected packaging-plan field. Always unknown. |
| `DOC_INVENTORY` | Documentation | 3 | No collected document inventory. Always unknown. |

## Arithmetic and worked results

The registry validates canonical criterion order, positive integer weights, dimension totals of 20/25/20/15/10/10 and a total of 100. `W` is applicable weight after excluding affirmed non-applicability. `M` is met weight and `R` is the sum of met and not-met weights. Score is `100 × M / W` and coverage is `100 × R / W`. Unknown, stale and conflicting rows remain in `W`. The exact threshold is `100 × R >= 70 × W`. The score is provisional when the threshold is met and unresolved criteria remain. At zero applicable weight, both measures are null. Integer half-up rounding produces basis points for display, and money is compared using `Decimal`. The same formulas apply to each dimension. An explicit zero making time meets its criterion. An explicit zero price or cost fails its own criterion and leaves cost coverage unknown.

| Approved fictional case | `W / M / R` | Score | Coverage | Status |
| --- | --- | --- | --- | --- |
| Complete supported inputs | 100 / 94 / 94 | 94.00 | 94.00% | Provisional |
| Insufficient coverage | 100 / 61 / 61 | Withheld | 61.00% | Withheld |
| Conflicting evidence and failed cost check | 100 / 83 / 86 | 83.00 | 86.00% | Provisional |
| Making time genuinely non-applicable | 93 / 87 / 87 | 93.55 | 93.55% | Provisional |

The versioned fixture is a transcription of the approved Step 11.1 examples using a fictional scarf and workshop. It defines expected criterion states and arithmetic independently of the implementation. Synthetic arithmetic tests check 0.00, 100.00, all unknown, zero denominator, coverage below, at and above 70%, and half-up rounding. The hypothetical all-satisfied arithmetic case is outside the callable v1 methodology because packaging and document inventory are uncollected. No weight, threshold, criterion or worked expectation changed. [Fictional fixture](../../backend/tests/fixtures/export_readiness_development_v1.json) · [Focused tests](../../backend/tests/test_export_readiness.py)

## Verification and handoff

The first focused run found eight failures caused by the fictional `Analysis` fixture omitting its required nullable `suggestions` field. The fixture was corrected without changing the approved expectations. The stabilized focused suite passed 73 tests. It covers all 18 criteria, ordering, authority boundaries, evidence classification, repetition, invalid weights and non-applicability, and monotonicity under a fixed denominator.

| Verification | Result |
| --- | --- |
| Focused readiness tests | 73 passed |
| Affected account, business, catalogue, Product Studio, Market Intelligence and export evidence tests | 432 passed |
| Full backend suite | 1,203 passed, including all 73 new readiness tests, with no skips |
| Ruff lint and format, `pip check` | All checks passed, 147 files formatted, no broken requirements |

The affected and full suites reported the existing Starlette TestClient `httpx` deprecation warning. Frontend tests and Chromium were outside this backend-only step. The change introduces no routes, writes, workers, dependencies, fixtures containing real records, or storage and migration changes. Existing Phase 07–10 data and source permissions and the Phase 12 checklist remain in scope for preservation.

Step 11.3 may reuse the typed readiness context, revisions and result types after technical approval. Market eligibility, full action planning, transport, browser behavior and persistence remain future work. This check validates deterministic software behavior. It does not validate whether the weights are representative or predictive for artisans. The lawful source-delivery, multilingual and independent evaluation, integrated hybrid retrieval, Auth review and production gates remain active. [Phase 10 gates](phase-10-final-verification.md#release-gate-register) · [Step 11 sequence](development-roadmap.md#phase-11-export-readiness-and-eligibility)
