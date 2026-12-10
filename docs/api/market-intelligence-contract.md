# Market Intelligence API design

Step 9.1 technically approves these four owner-scoped read-only operations for later implementation in one integrated Market Intelligence workspace. FastAPI owns the contracts and uses authorized market observations and an owner-scoped product snapshot. The Next.js workspace forwards requests through same-origin handlers, renders the selected evidence mode, and keeps access tokens on the server. [Architecture, eligibility and formulas](../architecture/phase-09-market-intelligence-architecture.md)

## Routes and authorization

All paths are relative to `/me/products/{product_id}/market-intelligence`. Use the existing canonical product UUID and ordinary-session admission. Require a completed business and load a product owned by that business before checking revision or retrieving evidence. Allow private draft and active products. Archived products are ineligible. Apply default-deny source rights to every scope and modality before scoring. Check collection, retention, analytics, display, redistribution, text embedding and image embedding independently where applicable. Requests never persist an analysis, alter a catalogue, publish a portfolio or call an embedding provider. Use the existing same-origin protection for POST and `Cache-Control: private, no-store` on all responses.

| Method and suffix | Input | Result |
| --- | --- | --- |
| `GET /availability` | Common scope in query parameters | Qualified availability and exclusions within the scope, missing product criteria, available signals and optional aggregate trade context |
| `POST /matches` | Common scope and optional bounded ranking controls | Comparable listings with per-group ranks, score breakdowns and coverage |
| `POST /pricing` | Common scope, optional cost inputs and optional approved rate reference | Separate asking-price statistics, deterministic owner cost calculation and compatible positioning |
| `POST /gaps` | Common scope and optional comparison market and owner asking price | Versioned rule results with evidence references and limitations |

The proposed same-origin prefix is `/api/products/{productId}/market-intelligence`. Machine-readable codes and raw values are locale-independent. Browser messages use the existing language catalogs. If a product revision or an included source’s permissions change while a response is assembled, discard the affected results and return the relevant refresh or unavailable state.

## Common request scope

| Field | Proposed shape and validation |
| --- | --- |
| `expected_revision` | Required integer using the existing product revision bounds. |
| `evidence_mode` | Required enum `observed` or `synthetic_demo`. The workspace initially selects `observed` and asks before switching. The API never switches modes on an empty result. |
| `target_market` | Required pilot market code `AUS`, `DEU`, `FRA`, `GBR` or `USA`, matched to the listing’s market field. |
| `currency` | Required requested evidence currency. Provisional supported set `AUD`, `EUR`, `GBP`, `USD` and `LKR`. This specifies the comparison scope, so a supported currency may yield no eligible observations. Cost currency may differ. |
| `offer_basis` | Required enum initially limited to `each`. Unit conversion and bundles require an approved mapping, and this first version does not normalize them. |
| `comparison_type` | Optional reviewed category-compatible subtype code. The initial codes are `batik_scarf`, `batik_clothing`, `textile_bag`, `cushion_cover` and `table_textile`. Otherwise use an approved mapping of a current, confirmed product type when available. M06 requires an established subtype. An explicit code changes query scope only. |

Validate strict objects, reject unknown fields and reject ambiguous or lossy conversions. Propose the existing 32 KiB bounded JSON input limit for these POST handlers. Use Decimal with canonical nonnegative decimal strings for money and decimal strings for fractional rates. Apply the existing evidence money bounds and scale, with currency-specific minor units for displayed prices. Non-finite and binary float inputs are rejected. The analysis-only currency list leaves the catalogue’s existing LKR and USD fields in place. Read policy chooses the evidence cutoff and freshness window. An observed query uses a server UTC cutoff. A demo query uses the end of the frozen fixture reference date in UTC and current source rights.

## Common successful response

A successful HTTP `200` includes valid requests that cannot produce a result in one or more sections.

- `product_id` and `product_revision` identify the authoritative snapshot.
- `evidence_mode`, `target_market`, `currency`, `offer_basis` and resolved `comparison_type` echo the scope. `comparison_type_origin` distinguishes `owner_selected`, `current_confirmation` and `unknown`. Every comparable, distribution, or gap signal carries its mode. Raw owner inputs and cost results carry `origin: owner_cost_inputs`, even when displayed beside demo data.
- `status` is `ok`, `partial`, `insufficient_evidence` or `missing_product_information`. Use `partial` when one independent requested result is available while another is withheld. Aggregate trade context alone leaves the commercial result insufficient. Section-level status and reasons explain omissions. `reasons` is an array of `{code, field?}`. Example codes include `no_authorized_evidence`, `no_eligible_observations`, `insufficient_comparables`, `missing_comparison_type`, `missing_cost_component`, `missing_price`, `unknown_tax_basis`, `incompatible_offer_basis`, `stale_observation`, `stale_product_embedding`, `incompatible_profile`, `text_embedding_missing`, `visual_embedding_missing` and `incomplete_coverage`. `limitations` is an array of stable labels such as `asking_prices_only`, `synthetic_demonstration_only` and `possible_cross_source_duplicates`.
- `config_version` identifies the immutable combined filter, mapping, rank, pricing and rule policy. `coverage` includes `eligible_listing_count`, `priced_comparable_count`, `source_count`, `first_observed_at` and `last_observed_at` (nullable UTC instants), `observations_as_of`, `rights_checked_at`, `window_days`, `complete` and aggregate exclusion counts by reason. Counts are distinct listings after applicable filtering. Current commercial quotes are recent at UTC ages 0 to 30 days and eligible with age disclosed at 31 to 90 days. Unknown, future and older dates are excluded. The synthetic reference date is 8 December 2026, and WDI reporting periods follow their own rules. If computation is bounded before the cohort is fully evaluated, counts are lower bounds, `complete` is false, and complete-sample statistics and signals are withheld. Never interpret missing or zero counts as proof of no demand.
- `sources` is a bounded list of safe references with `source_code`, `attribution`, `permission_revision`, associated observation counts and a public rights or source URL only if approved for display. A comparable can reference `listing_id`, `observation_id`, `run_id`, `observed_at` and permitted source details. Exclude provider internals, raw payloads, unapproved links and private product media paths. Use UTC timestamps for stored observations and locale-aware presentation in the workspace.

## Operation-specific shapes

### Evidence availability

Include mode-specific coverage and `modalities` for `structured`, `text` and `visual` as `{status, reason?}`, where status is `available` or `unavailable`. Also report whether an eligible asking-price cohort can be formed and which criteria remain missing. If shown, `trade_context` is labelled `kind: aggregate_trade` and contains authorized WDI `indicator_code`, `economy_code`, `reporting_year`, `unit`, nullable decimal `observed_value`, `observation_status`, `source_revision`, `retrieved_at` and attribution. Keep trade rows out of comparable counts and price or demand rules. An empty observed result stays observed.

Step 9.2 implements `GET /me/products/{product_id}/market-intelligence/availability`. Supply each of the five required query fields once, with optional `comparison_type`. Unknown or duplicate fields, invalid modes, unsupported markets and category-incompatible subtypes return `422 VALIDATION_ERROR`. Currency and offer-basis validation use their dedicated error codes. The server resolves the catalogue category, revision and eligible confirmation. The response adds `category`, `taxonomy_version`, `coverage.reference_date`, `asking_price_cohort`, `price_groups` and `missing_product_criteria`. Asking-price cohort availability requires complete coverage and five distinct eligible comparables. The initial operation omits optional WDI context. All responses use `Cache-Control: private, no-store`. [Step 9.2 verification](../architecture/phase-09-evidence-retrieval-verification.md)

### Market matches

Step 9.3 implements `POST /me/products/{product_id}/market-intelligence/matches` with the common scope as a strict JSON object. If neither a category-compatible selection nor a current confirmed subtype resolves, return `200 missing_product_information` without a commercial read. Coverage has a null `rights_checked_at` in that case. A ranked structured result requires at least two comparable attributes. Eligible rows below that minimum appear in unscored groups, with null rank and score and a coverage reason. `display_truncated` describes the result limit independently of cohort coverage. [Ranking policy and verification](../architecture/phase-09-market-matching-verification.md)

Optional `limit` is an integer from 1–25, with a provisional default of 10. Optional `signal_policy` is `available` (default) or `require_hybrid`. The strict hybrid request requires current compatible product text and visual vectors and comparables with both eligible signals. Under the default, the pilot returns structured candidates when vectors are unavailable and explains the limitation.

Return ordered `groups[]` indexed by the set of comparable structured fields and modalities. Each group contains `compared_fields`, `modalities`, `pricing_status` (quoted or unpriced), and `items[]` with `rank_in_group`, listing and observation references, approved title and subtype, and optional `asking_offer` (`amount`, `currency`, `offer_basis`, `offer_kind`, nullable `tax_included` and permitted shipping details). Each item also includes `evidence_mode`, `observed_at`, `observation_age_days`, `freshness` (`recent` or `eligible_with_age`), `ranking_score` on the unit interval or null, and `explanation` with structured matches and differences, available modality values, normalized applied weights and excluded signals. Return `ranking_version: market-ranking-v1`. The provisional full-modality weights are 0.40 structured, 0.35 text and 0.25 visual. Normalize available weights within each comparable signal group and label structured-only results. Group families and ordering come from the versioned policy. An unscored group has null scores and it may list eligible rows by recency. Counts are independent of the display limit.

### Pricing analysis

Step 9.4 implements `POST /me/products/{product_id}/market-intelligence/pricing` with the common JSON scope and the options below. The response identifies `market-pricing-v1`. The owner cost scenario, summary and positioning have independent statuses. A missing subtype withholds the market sections and preserves any valid cost calculation. A reader failure returns `503 SERVICE_UNAVAILABLE` when no valid cost floor is available. If the owner has supplied sufficient cost inputs, HTTP 200 reports partial results with `market_reader_unavailable` and no market values or observation references. [Pricing policy and verification](../architecture/phase-09-pricing-verification.md)

Optional `costs` contains `currency`, `offer_basis` and components `production`, `packaging`, `seller_shipping`, `fixed_fees` and `other`. A component is `{state: "known", amount}`, `{state: "not_applicable"}`, or `{state: "unknown"}`. Omitted components are unknown. Other expenses may be supplied as a confirmed aggregate per unit. A missing `percentage_fee_rate` is unknown, while `"0"` explicitly confirms zero. Costs are expressed per unit on the chosen price basis. An optional target is `{kind: "markup_on_cost" | "margin_on_price", rate}` using fractional decimal strings such as `"0.20"`. Validate rates and denominators under the [cost-floor assumptions](../architecture/phase-09-market-intelligence-architecture.md#deterministic-pricing).

Both `percentage_fee_rate` and `target` are nested in `costs`. Supply the exact catalogue amount and its currency in the explicit per-item production or owner asking price input to confirm reuse. An explicit different amount is an owner scenario input. Catalogue amounts with unconfirmed bases remain unused. The current API accepts `each` only and reports unsupported units with `422 UNSUPPORTED_OFFER_BASIS`.

Optional `fx_rate_id` refers to a separately approved, direction-specific conversion quote and never accepts a client-entered rate as market evidence. First delivery uses native currencies and has no rate repository. An explicit conversion request returns `CONVERSION_RATE_UNAVAILABLE` until an authorized quote can be resolved. Ordinary native analysis still displays separate currencies, with cross-currency positioning unavailable.

For observed comparables, `comparison_condition` is an optional caller-selected scope with the initial approved mapping limited to `new`. Pricing and price-positioning rules require a known equivalent condition from the request or an approved mapping of authoritative product data. The current catalogue has no condition field. Optional `owner_asking_price` is `{amount, currency, offer_basis, tax_basis, condition}` and supplies the explicitly comparable owner offer for positioning. The tax basis values for explicit price inputs are `excluded` or `included`. The initial observed M06 sample uses `excluded` only.

Return separate objects:

- `asking_price_summary` contains `status`, `evidence_mode`, `sample_count`, currency and unit, `offer_basis`, `quantile_method` (`linear_n_minus_one`), `price_basis` (`item_asking_price`), `tax_basis`, shipping exclusion, date bounds, limited provenance references, and nullable `minimum`, `q1`, `median`, `q3` and `maximum`. Emit statistics only for a complete cohort with at least five distinct eligible comparable listings on the same basis and one latest eligible quote per deduplicated listing. This approved minimum is provisional. Demo may expose fictional item prices with unspecified tax and condition using the labelled demo policy.
- `cost_guidance` contains `status`, `origin: owner_cost_inputs`, cost currency and unit, known cost total and fee rate where complete, nullable `break_even_price` and `target_price`, target kind, rounding policy, required assumptions and `missing_components`. Complete owner cost guidance can be returned alongside an empty observed price sample.
- `positioning` contains `status` and either `below_q1`, `q1_to_q3` or `above_q3` when a directly comparable owner item asking price excluding separate buyer shipping is available. The equality boundaries belong to `q1_to_q3` and use unrounded quartiles. `cost_floor_vs_q3` compares an independently calculated actionable floor with unrounded Q3 when the bases are compatible. The current demo withholds comparisons because condition and tax treatment are unspecified. Currency and unit mismatches have their own reason codes.

### Market gap analysis

Accept optional `comparison_market` from the same allowlist and distinct from the target, with required `comparison_currency` when supplied. Each market uses its own native-currency cohort for the assortment calculation. Accept optional `comparison_condition` and `owner_asking_price` in the pricing shapes for price-positioning rules. Return `signals[]` with `rule_code`, `rule_version`, `kind: "evidence" | "inferred_opportunity" | "insufficient_evidence"`, `evidence_mode`, market and category scope, observation dates, sample size, `metrics[]` (metric code, value and denominator when applicable), source and observation references, and `limitations`. For synthetic results, `kind` describes behavior within fictional data and supplies no commercial inference. An unavailable comparison market prevents only the rule requiring it. The initial rule codes are `sparse_comparable_coverage`, `attribute_differentiation`, `assortment_difference`, `price_positioning` and `missing_catalogue_attributes`.

## Errors and recovery

Use the product API’s sanitized `{ "error": { "code", "message" } }` envelope. Include only safe field paths, retry hints and the current revision for admitted owners when applicable. Provider-specific payloads and stack traces stay server-side.

| HTTP status and proposed behavior | Meaning |
| --- | --- |
| `200 insufficient_evidence` or `200 partial` | Valid request with no eligible observed evidence, insufficient comparables, or an unavailable optional section. The mode remains the requested one. |
| `200 missing_product_information` | Valid product with missing comparison or costing facts. Include fields the owner can review. |
| `401 AUTH_REQUIRED` / `403 FORBIDDEN` | Missing, invalid or inadmissible session. Unauthorized access never exposes another owner's product or evidence results. |
| `404 RESOURCE_NOT_FOUND` | Product missing or outside the admitted owner's catalogue. |
| `409 PROFILE_REQUIRED` / `409 ONBOARDING_REQUIRED` | Complete the existing account or business setup before continuing. |
| `409 PRODUCT_VERSION_CONFLICT` / `409 PRODUCT_NOT_EDITABLE` | Reload current product state or choose an eligible product. |
| `409 STALE_EMBEDDINGS` / `409 EMBEDDINGS_REQUIRED` | Explicit hybrid request failed its product freshness or required modality checks. Default matching reports exclusions instead. |
| `422 VALIDATION_ERROR` / `422 UNSUPPORTED_CURRENCY` / `422 UNSUPPORTED_OFFER_BASIS` | Invalid types, unknown codes, unsupported scope or incompatible pricing assumptions. |
| `422 CONVERSION_RATE_UNAVAILABLE` | Caller requested a conversion and the approved rate is missing, expired, incompatible or unavailable. |
| `503 SERVICE_UNAVAILABLE` | Market evidence or scoped runtime cannot be verified due to a dependency failure. This is distinct from a verified empty observed result. The initial design consumes stored evidence only, so an optional encoding provider outage cannot trigger automatic collection, inference or mode fallback. |

Validate the contracts with frozen synthetic response cases and authorized local read-only checks before enabling the planned routes. The approved architecture guides implementation. Retain the versioned policy and validate concrete status codes, supported currencies and limits against the implemented contract. [Existing product and error conventions](product-portfolio-contract.md)
