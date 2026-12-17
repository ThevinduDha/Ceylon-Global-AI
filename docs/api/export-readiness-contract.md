# Export Readiness API contract

**Step 11.5 workspace and Next.js proxy implemented for technical review.** Readiness scoring, market requirement outcomes and the action checklist are separate response sections of one assessment. The consolidated compute operation shares an authoritative snapshot and action dependencies. The lightweight availability operation supports selection and explicit conflict recovery. [Scoring and architecture](../architecture/phase-11-export-readiness-architecture.md) · [Frontend verification](../architecture/phase-11-readiness-frontend-verification.md)

## Routes and admission

| FastAPI | Same-origin Next.js route | Purpose |
| --- | --- | --- |
| `GET /me/products/{product_id}/export-readiness/availability` | `GET /api/products/{product_id}/export-readiness/availability` | Read the current owner-scoped business and product revisions, assessment scope and selectable destinations. No scoring or knowledge lookup. |
| `POST /me/products/{product_id}/export-readiness/assessment` | `POST /api/products/{product_id}/export-readiness/assessment` | Validate scope and revisions. Compute readiness, optionally assess a destination and return the action plan in one read-only request. |

Use the product UUID path parameter and derive the business from admission. No business or owner identifier is accepted from the client. Use `GET /me` and the current product selector to resolve account and catalogue context. The initial assessment requires one current owned product. A business-only view can display its profile and selection prompt, with no overall score until a product is selected. Require independent ordinary-session admission at the Next.js and FastAPI boundaries, with the bearer confined to the server-side proxy. Require exact configured origin for the POST and keep the existing protected workspace and no-store conventions. Enforce owner isolation with the established restricted profile transaction. Only current eligible draft or active products are accepted. Archived, missing and cross-owner products share 404 behavior.

The FastAPI POST checks one explicit `Origin` header against the configured origins. The Next.js proxy validates its incoming origin and forwards the exact configured value to FastAPI. Exact origin matching is required alongside authenticated admission.

## Input and availability

`product_id` is a canonical lowercase nonzero UUID. Availability accepts no query fields. Assessment accepts `Content-Type: application/json` with UTF-8 and no compression, at most 4 KiB including chunked delivery. Require strict object validation, reject duplicate and unknown keys, null in optional fields, and numeric coercion. There are no free-form questions, material inputs, external URLs, evidence uploads or override hooks. Path and body inputs stay out of application logs. The assessment body contains the fields below.

| Field | Type and constraints |
| --- | --- |
| `expected_business_revision` | Required integer `1..2147483647` from availability for the admitted owner's business. |
| `expected_product_revision` | Required integer `1..2147483647` from availability for the selected product. |
| `target_jurisdiction` | Optional `EU` or officially assigned ISO 3166-1 alpha-2 uppercase code. Omit for readiness and actions without a selected market. Syntax validity grants no scope. `GB`, `US`, `AU`, `DE` and `FR` are valid identifiers. An EU-level rule is not a review of German or French national requirements. |

The availability response is a closed object with `product_id`, `business_revision`, `product_revision`, `readiness_scope` (`pilot` or `outside_supported_scope`) and `market_options` as up to ten `{jurisdiction, advertised_scope}` entries. `advertised_scope` is `limited_eu_pilot` or `outside_supported_scope`. The initial UI offers `EU`, `AU`, `FR`, `DE`, `GB` and `US`. A valid jurisdiction outside the suggested options still resolves to outside scope unless an approved policy covers it. Availability describes scope configuration and supplies no guarantee that a rule will be deliverable on assessment.

## Assessment response

Return HTTP 200 for a completed bounded decision, including a withheld score, an unsupported market or a rights-withheld requirement assessment. All sections share the revisions and policy versions below. Use strict objects with closed enums. All fields are required unless explicitly optional. Absent sections are represented with explicit null or an empty array as described.

| Field | Type and constraints |
| --- | --- |
| `product_id`, `business_revision`, `product_revision` | Same shapes as availability. Return the checked revisions after the final recheck. |
| `assessed_at` | UTC ISO 8601 instant. Metadata only, except the dated market evidence uses a single bound `as_of` instant. |
| `policies` | `{readiness: "export-readiness-v1", market: "export-requirements-v1", actions: "export-actions-v1"}`. |
| `readiness` | Readiness result, or outside-scope object described below. |
| `market` | Market result, or `null` when destination was omitted. If readiness scope excludes the selected product, an explicit destination produces `outside_supported_scope` with reason `PRODUCT_SCOPE_UNSUPPORTED`. |
| `actions` | Ordered `Action[]`, max 40. Versioned input registry limits bound the array. Fail closed on an invalid policy rather than truncating actions or references. |

### Readiness and score detail

- `Readiness = {status, measure, dimensions, criteria}`. Status is `scored`, `provisional`, `withheld`, `not_applicable` or `outside_supported_scope`. For outside scope, the measure is null and both arrays are empty. Otherwise `measure` contains `status` (matching the readiness status), `applicable_weight`, `met_weight`, `resolved_weight`, `score_bp`, and `coverage_bp`. Weights are integers `0..100`, with `met_weight <= resolved_weight <= applicable_weight`. Basis points are integers `0..10000` or `null`. Use `null` score for withheld or zero applicable weight and `null` coverage only for zero applicable weight. Basis points encode two-decimal display percentages, so `9355` displays as `93.55%`.
- `dimensions` contains six `{id, measure}` entries in policy order (IDs `business`, `product`, `fulfilment`, `finance`, `market`, `documentation`). The same thresholds and statuses apply to each respective dimension as to overall scoring. Zero denominator yields `not_applicable`.
- `criteria` contains one `{id, dimension, weight, state, evidence, reasons, message_key}` per configured criterion in the architecture registry. `id` uses the fixed architecture IDs, `dimension` is one of the six IDs above, `weight` is its integer configured weight, and `state` is `met`, `not_met`, `unknown`, `not_applicable`, `stale` or `conflicting`. `evidence` is `system_verified`, `owner_reported`, `owner_confirmed`, `independently_verified`, or `none`. `independently_verified` is reserved until v1 has an approved input of that kind. If a criterion holds mixed sources, label the weakest relied-on evidence class. No raw answers or owner data are included. `reasons` is a bounded list of up to four registry-backed codes such as `MISSING_FIELD`, `PARTIAL_INPUT`, `UNCONFIRMED_INPUT`, `EVIDENCE_STALE`, `SOURCE_CONFLICT`, `PRECONDITION_MISSING`, `FIELD_NOT_COLLECTED`, `SCOPE_CONFIRMED_NOT_APPLICABLE`, `RULE_NOT_MET` or `DOCUMENTED_INPUT`. `message_key` is a static locale-catalog key derived from the criterion and state.

### Market requirement detail

Step 11.3 implements the closed backend market and requirement types. The consolidated response shares the checked revisions and methodology versions. [Market assessment verification](../architecture/phase-11-market-eligibility-verification.md)

- `Market = {jurisdiction, status, as_of, reasons, requirements}`. `status` is `limited_assessment`, `insufficient_evidence`, `withheld` or `outside_supported_scope`. `as_of` is the UTC instant at which rule validity and permissions were evaluated. `reasons` is a bounded set of up to four allowed codes including `LIMITED_EU_SCOPE`, `SCOPE_UNSUPPORTED`, `PRODUCT_SCOPE_UNSUPPORTED`, `RIGHTS_UNCLEARED`, `NO_APPROVED_RULES`, `APPLICABILITY_UNRESOLVED` and `EVIDENCE_MISSING`. `requirements` contains up to 16 visible, reviewed rules in stable ID order. Use an empty list for the initial rights-withheld EU response and for unsupported scopes. Results and the UI state the limited coverage and provide no overall legal verdict.
- `Requirement = {id, jurisdiction, state, needed_evidence, missing_evidence, reasons, provenance, message_key}`. IDs and evidence keys come from the approved registry, with up to eight evidence keys per list. `state` is `documented_satisfied`, `documented_not_satisfied`, `insufficient_evidence`, `applicability_unknown`, `not_applicable` or `outside_supported_scope`. Reasons are fixed and up to four rule-specific codes. An unknown applicability result cannot be released as a negative or satisfied finding. `provenance` is null or `{source_key, edition, locator, reference_url}`. Allowed values are vetted by the registry and checked against the current permission record. `locator` and `reference_url` are individually nullable if their display is uncleared and the rest is independently permitted. Any entry whose existence or result cannot be disclosed is withheld in full. No quotes, chunks, private proof, internal permission keys or raw candidate data cross the wire. Owners see limitations and evidence keys only at their authorized granularity.

R8 adds optional `rule_version` and ISO-date `applicable_from` fields to the requirement row, optional `official_id` on an approved source reference, and up to seven authorized `supporting_sources` alongside a primary provenance record. Absent optional fields are omitted. The runtime exposes fields only within the approved rule and current grant scope. Evidence key arrays are empty if key disclosure is uncleared. Drafts, hidden sources, raw product proof and permission records stay private. The default registry remains empty. [R8 delivery boundary](../architecture/functional-recovery-r8-regulatory-rules-evidence.md#engineering-and-delivery-boundary)

### Action plan detail

`Action = {id, kind, priority, source, related_sources, depends_on, message_key, destination}`. IDs are registry-derived. `kind` is `missing_information`, `operational_gap`, `documented_requirement_gap`, `independent_verification` or `unsupported_market`. `priority` is `first`, `next` or `later`. The primary `source` and each `related_sources` entry use the same `{kind, id}` shape with a visible safe ID or jurisdiction. Kinds are `criterion`, `requirement` and `market_scope`. `related_sources` is a required array sorted by kind and ID with unique additional contributors. The array is empty for a standalone action. It is bounded at 17 because the readiness inventory has 18 criteria including the primary. The up to 16 requirement rows retain individual evidence and disclosure boundaries, and market advisories are standalone. An invalid policy fails closed. `depends_on` lists up to eight existing prerequisite action IDs in precedence order.

The primary source is the applicable contributor with the greatest criterion weight, breaking ties by stable source ID. Grouping preserves the primary action ID and every authorized contributor. It applies only to registered equivalent operational actions that share a category, intended outcome and evidence boundary. The initial equivalence combines the `FIN_COST` and `FIN_PRICE` collection actions when both amounts are missing. Requirement and scope actions keep independent references. `message_key` is a fixed localization key. Explanation and evidence context come from the referenced assessment rows. `destination` is one of `business_settings`, `product_editor`, `product_studio`, `market_intelligence`, `export_consultant`, or null. The client resolves coded destinations to existing protected routes with validated context. Unsupported or rights-withheld scopes use one general market-scope action without hidden references. Action IDs, messages and order are reproducible from the final assessment, with prerequisites preceding their dependents.

## Errors, freshness and cancellation

Use `Cache-Control: private, no-store` for all outcomes. Return a sanitized FastAPI envelope `{error:{code,message,request_id}}` with fixed prose and server-generated request UUID. The Next.js proxy validates the exact status and allowed code, preserves status with `{error:{code}}`, and uses a generic service failure for malformed or unknown upstream responses. Do not echo submitted values, credentials, stack traces or private diagnostics. Share contracts between Pydantic, OpenAPI, frontend Zod validation and fixtures once approved.

| HTTP | Allowed codes and recovery |
| --- | --- |
| 401 | `AUTH_REQUIRED`. Offer ordinary sign-in. |
| 403 | `FORBIDDEN`. Ineligible session or rejected origin. |
| 404 | `RESOURCE_NOT_FOUND`. Uniform missing/foreign/archived behavior. |
| 405 | `METHOD_NOT_ALLOWED`. Unsupported HTTP method. |
| 409 | `PROFILE_REQUIRED`, `ONBOARDING_REQUIRED`, `BUSINESS_VERSION_CONFLICT`, `PRODUCT_VERSION_CONFLICT`. Resolve admission or reload current availability and ask for explicit reconfirmation. If both revisions differ, report business conflict first. |
| 413 | `PAYLOAD_TOO_LARGE`. Enforce body cap during reads. |
| 415 | `UNSUPPORTED_MEDIA_TYPE`. Use the expected JSON encoding. |
| 422 | `VALIDATION_ERROR`. Invalid fields, shape, identifiers or unknown jurisdictions. A valid jurisdiction outside reviewed scope is a 200 market outcome. |
| 429 | `RATE_LIMITED`. Preserve bounded existing capacity practices and allow explicit retry. |
| 503 | `SERVICE_UNAVAILABLE`. Owner snapshot, permission recheck, required verification or bounded execution could not be completed. No partially verified registry results. A validated lack of deliverable rules is a 200 market outcome. |

Check current revisions before calculation and immediately before delivery, in addition to verifying the same ordinary session and owner throughout. A stale product access change resolves to 404. Other stale states resolve to deterministic 409. The R8 runtime binds a current grant to the exact reviewed rule definition and evaluates proof only after its verification instant. Before releasing visible requirement rows it rechecks owner and product context after the final proof read, then rereads grants and exact provisions. A change or verification failure withholds the regulatory section. Operational readiness and its actions can still be returned. An empty `insufficient_evidence` section includes a generic `market:verify-externally` action without a requirement reference. Use bounded reads and existing lifecycle safeguards, propagate aborts through the proxy, and avoid automatic retry. Discard a late result if the product, destination, revision or request generation changed in the workspace. Independent Auth, proof and database checks are sequential and establish separate verified last observations.

The acceptance contract distinguishes readiness, coverage, requirement evidence and preparation actions. Render in English, Sinhala or Tamil from fixed keys. An explicit localized unsupported/withheld message is required where no usable market result exists. No score or action is a legal finding, and the contract exposes no overall eligibility flag.
