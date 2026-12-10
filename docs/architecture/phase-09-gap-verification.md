# Step 9.5 market gap analysis

Step 9.5 is complete and technically approved for continued local development. The approval covers the read-only `market-gap-v1` rules, structured explanations, optional comparison scopes and independent catalogue review.

`POST /me/products/{product_id}/market-intelligence/gaps` implements the read-only `market-gap-v1` policy. Ordinary-session admission and the restricted product runtime authorize the owner and current revision. The endpoint uses `cgai_market_reader` through `market-retrieval-v1`, rechecks evidence rights and rereads the owner snapshot before responding. The primary cohort is scoped to the resolved subtype. An optional assortment comparison reads two category-level cohorts through the same bounded reader, with a shared cutoff, explicit pilot native currency per market, and subtype unset. Eligibility, deduplication and the UTC 0–30 and 31–90 day freshness bands remain in the retrieval service. [API contract](../api/market-intelligence-contract.md#market-gap-analysis)

## Rules and thresholds

| Rule | Input and rule | Output |
| --- | --- | --- |
| `sparse_comparable_coverage` | Complete subtype cohort with at least five distinct eligible listings | Cohort counts, source coverage and exclusions, or an insufficient-evidence reason |
| `attribute_differentiation` | At least five compatible known values and known coverage of at least 80% in the subtype cohort. Uncommon means strictly below 20% of known listings. | Individual canonical value membership for colours and materials, plus exact set equality for owner combinations of two or more codes. Production technique and confirmed pattern use exact canonical equality. |
| `assortment_difference` | A complete category cohort in each market with at least five distinct eligible listings with known compatible subtype values and at least 80% known-subtype coverage. Flag an absolute share difference of at least 20 percentage points. | Each reviewed subtype's count divided by known-subtype listings in its own market. Each market retains its native currency and separate provenance. |
| `price_positioning` | A scope-compatible owner item asking price and a complete Step 9.4 cohort with at least five price comparables | Reuses `market-pricing-v1` for unrounded quartiles, inclusive Q1 and Q3 boundaries, and currency, unit, tax and condition checks. Displayed quartiles retain Step 9.4 rounding. |
| `missing_catalogue_attributes` | Missing relevant owner catalogue inputs | Independent review for optional materials, colours, technique, confirmed pattern, selling price or production cost. A zero amount is known. The rule leaves unrelated optional fields and saved values untouched. |

The attribute denominator is the number of distinct scoped listings with a nonempty compatible value set. A set containing an incompatible code is excluded from that denominator. The exact-combination numerator excludes supersets, while an individual-value numerator includes listings with additional values. Thresholds compare exact fractions, and reported ratios use six decimal places. Incomplete or insufficient samples retain known counts and use null for unavailable frequencies. Each evidence object carries full counts and exclusions, up to four source summaries and three example observation references. The pricing rule uses price-cohort references. The matching display limit plays no role in analysis.

Findings sort by unavailable market analysis, catalogue review, supported analysis and finally the omitted optional comparison. Ties use rule code and stable finding ID. Rules supply conditional action codes. Observed uncommon attributes can prompt investigation of preferences, while fictional frequency findings describe the sample. Sample rarity and sparse coverage leave buyer demand, competitiveness and revenue unmeasured.

## Local verification

For the retained revision-3 USA / USD / `each` / `textile_bag` scope, observed mode returned HTTP 200, zero eligible listings, and `no_authorized_evidence` for market coverage. The overall response was partial because independent catalogue review remained available. The observed request surfaced missing materials, production technique and production cost as optional inputs. It preserved the observed evidence mode.

Explicit demonstration returned HTTP 200 and **12 eligible fictional listings with 12 price comparables**. Independent queries against the restricted projection verified all four attribute denominators at **12 known and zero missing**. Orange appeared **0/12**, purple **2/12**, exact orange plus purple **0/12**, and striped pattern **2/12**. Both broader cohorts had **30 known listings**. The USA/USD and GBR/GBP samples each contained **18 batik scarves** and **12 textile bags**, with a zero share difference for either subtype. Step 9.4 supplied fictional USD Q1 **44.26**, median **66.32** and Q3 **83.14**. Direct positioning was withheld with `unknown_tax_basis`. Repeated responses matched apart from the rights-check timestamps.

Actual admission denied missing and malformed credentials. Successful and cross-owner requests used retained identities at the admission boundary and real database connections. The owner received 200, the other owner 404 and a stale revision 409. Health and OpenAPI returned HTTP 200 from inference-disabled Uvicorn, with **25 paths and 33 operations**. Fresh successful provider sign-in and genuine browser integration remain Phase 12 checks. The ledger retains 14 migrations, and this step adds no grants or migrations.

All **39 focused gap tests**, **324 affected tests** and **878 full backend tests** passed. Ruff lint, Ruff formatting and `pip check` passed. Pytest reported the existing Starlette TestClient deprecation warning. Before and after verification, all **107 historical fingerprints** and **14 supplemental comparisons** matched, including **54 Storage files**. The ledger retained **14 migrations**. PostgreSQL retained 300 fictional listings, 900 fictional observations, 90 WDI rows with 89 numeric and one missing value, four product vectors and 130 knowledge vectors. The frozen Step 9.3 judgment fixture retained its SHA-256 digest.

## Step 9.6 handoff

Step 9.6 is ready to begin. The protected Artisan Atelier workspace uses four operations under `/me/products/{product_id}/market-intelligence`. [Exact request and response contracts](../api/market-intelligence-contract.md)

| Operation | Workspace use |
| --- | --- |
| `GET /availability` | Use the common query scope to show eligible counts, evidence availability and coverage. |
| `POST /matches` | Use the common JSON scope and optional ranking controls to show grouped matches, explanations and unavailable modalities. |
| `POST /pricing` | Use the common JSON scope and optional pricing inputs to show independent cost guidance, asking-price statistics and compatible positioning. |
| `POST /gaps` | Use the common JSON scope and optional comparison and price inputs to show scoped findings and independent catalogue review. |

Provide English, Sinhala and Tamil labels for stable reason and action codes. Support light, dark and system themes and accessible controls at mobile, tablet and desktop widths. Show loading, empty evidence, insufficient evidence, partial results, unavailable modalities, incompatible currency or unit, unknown tax or condition, stale revision, unauthorized access and reader unavailability as distinct states. Preserve the requested mode, explicit fictional labels and source provenance throughout the workspace.

Send the common scope and authoritative `expected_revision`. Optional `comparison_market` and `comparison_currency` must be paired. `comparison_condition` and `owner_asking_price` follow the pricing contract. The UI can render `signals` using their IDs, statuses, origins, evidence modes, metric codes, denominators, evidence references, limitations and explanation/action codes. Relevant codes include `no_authorized_evidence`, `no_eligible_observations`, `incomplete_coverage`, `insufficient_known_attribute_coverage`, `comparison_market_unavailable`, `unknown_tax_basis` and `PRODUCT_VERSION_CONFLICT`. Actions include `confirm_materials`, `review_confirmed_cost_inputs`, `collect_more_authorized_evidence` and `review_price_compatibility`. Render catalogue findings independently and label fictional market findings in every language. Verified empty evidence is HTTP 200, a primary reader outage is 503, and a stale revision is 409. Observed commercial and multimodal evidence remain unavailable, and all 15 existing Phase 12 requirements remain in force.
