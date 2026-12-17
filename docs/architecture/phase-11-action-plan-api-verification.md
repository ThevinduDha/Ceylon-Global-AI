# Phase 11 Step 11.4 action planning and protected assessment verification

Implemented for technical review on 11 December 2026. The clean starting branch was `feature/export-readiness-eligibility` at the approved Step 11.3 commit `08ab43b2c44ad4b10a56b7e688eecb9726b1c851`. The Git index was empty.

## Action policy

`export-actions-v1` reads the existing `export-readiness-v1` rows and separately reads authorized `export-requirements-v1` rows. Preparation actions carry a typed reference to each contributing row. Those rows supply the explanation, evidence class and scope limitations. Only fixed identifiers, safe codes and bounded arrays cross the wire. Priorities describe preparation order.

| Observed state | Action category | Priority and operation |
| --- | --- | --- |
| Missing operational information | `missing_information` | `next` to collect. Unknown packaging and inventory planning are `later`, with no fabricated fields or required documents. |
| Explicit operational failure | `operational_gap` | `next` to improve. Financial comparison requires checked positive amounts. |
| Stale or conflicting operational evidence | `missing_information` | `next` to refresh stale information, `first` to reconcile a conflict. |
| Supported documented requirement failure | `documented_requirement_gap` | `first` to obtain authorized proof. Currently exercised only with fictional rules. |
| Missing requirement proof or unknown applicability | `independent_verification` | `first` to verify a visible, authorized requirement. No negative finding is inferred. |
| Withheld market or outside scope | `independent_verification` or `unsupported_market` | One neutral `market:verify-externally` advisory at `later`. The scope reference contains the selected destination only. |
| Met, satisfied or confirmed non-applicable | No corrective action | Existing result remains visible at its allowed granularity. |

Stable topological ordering uses priority, descending effective criterion weight, stable source ID and stable action ID. Visible prerequisites precede dependents and are recorded in response order. Availability precedes a pending lead-time action. Where availability is unresolved, the lead-time guidance is conditional. Entering cost and price precedes comparison. An unresolved comparison caused by missing or unusable prerequisites produces no comparison instruction. The engine rejects invalid dependency graphs instead of returning a partial checklist.

### Approved cross-source amendment

The Step 11.4 approval adds `related_sources` to preserve traceability when genuinely equivalent actions are combined. The existing typed `source` remains primary and `depends_on` remains a list of prerequisite action IDs. Primary selection uses greatest criterion weight then ascending source ID. Additional references use the same typed shape, exclude the primary, are unique and authorized, and sort by kind and ID. The cap of 17 accommodates all 18 readiness criteria including the primary. The up to 16 visible requirements each retain their own evidence boundary. Requirement and market advisories are standalone. An unsupported grouping or out-of-bounds policy fails closed.

The current equivalence combines only selling price and production cost when both have missing owner input and share the catalogue pricing workflow. Equal weights select `FIN_COST` as primary. The stable ID remains `readiness:FIN_COST:collect`, with `FIN_PRICE` in `related_sources`. A conflicting cost or an explicit pricing failure is a separate gap. This keeps one shared task actionable while preserving the reasons it appeared.

### Fictional examples

| Input | Observed results |
| --- | --- |
| Complete fictional catalogue | Score 94.00 and coverage 94.00%. Two lower-priority actions address the unknown packaging and document inventory fields. With an EU destination, a separate neutral advisory follows. |
| Missing price, cost, materials, description and order quantity | Score withheld at 61.00% coverage. One combined finance collection action retains both criteria. The cost comparison is absent while the required amounts are missing. |
| Availability missing | `readiness:FUL_OFFER:collect` precedes `readiness:FUL_MAKE_TIME:collect`; the latter refers to the former in `depends_on`. |
| In-stock case | Making time is confirmed non-applicable and generates no action. |
| Fictional permitted requirement failure | The independent `requirement:fictional_permission_check:obtain` action is visible only during permitted verification. A final changed or revoked grant produces a sanitized 503 with no partial result. |

The versioned action examples reuse the approved fictional Step 11.2 inputs. Controlled authorization and permission changes live in focused tests. These fixtures describe software behavior. [Action fixture](../../backend/tests/fixtures/export_actions_development_v1.json)

## Protected API

| Endpoint | Input | Response |
| --- | --- | --- |
| `GET /me/products/{product_id}/export-readiness/availability` | Ordinary session, canonical nonzero lowercase product UUID, no query fields | Product ID, same-snapshot business and product revisions, readiness scope and advertised market options. |
| `POST /me/products/{product_id}/export-readiness/assessment` | Same path and admission, one exact configured origin, uncompressed UTF-8 JSON object up to 4 KiB. The only fields are the two required expected revisions and optional valid `target_jurisdiction`. | Shared revisions, `assessed_at` in UTC, the three policy versions, readiness and coverage breakdown, market result or null, and up to 40 ordered actions. |

The route validates the streaming size limit, rejects duplicate or unknown JSON keys, numeric coercion and explicit null destinations, and uses private, non-cacheable success and sanitized error envelopes. It uses the same ordinary-session admission and a separate bounded quota based on the existing consultant quota policy. A twelve-second end-to-end budget includes admission, reads, computation and final verification. Disconnects during a body read or in-flight assessment cancel processing. Transaction cancellation closes the restricted connection and avoids delivering stale partial responses. Unexpected failures log a fixed message.

The service reads the business and draft or active product in one owner-bound joined read under the restricted local profile transaction. Availability uses only scope and revisions. The assessment uses catalogue facts and loads bounded, previously confirmed Product Studio materials and technique provenance via the existing owner-scoped presentation path. It uses the selected photo's readiness and confirmed revision without starting a model. The owner transaction ends before action and market evaluation. Immediately before delivery, it independently re-admits the same bearer, then rechecks ownership, both revisions, scope and confirmation provenance. Lost visibility yields 404. A business revision conflict takes precedence over a product conflict. Final rights verification uses current policy and grant state. A changed or unverifiable decision yields 503. Auth and PostgreSQL checks are sequential.

The live policy has zero active rules. Both pinned EUR-Lex editions, `02011R1007-20180215` and `02023R0988-20260529`, remain `review_required`. EU, France and Germany retain the limited-scope withheld result. All other valid, unreviewed destinations return `outside_supported_scope`. No current route reads regulatory passages or loads live grants. An unexpected substantive rule in supported scope fails closed until an approved current grant provider is integrated. This is separate from the ordinary successful withholding outcome. [Step 11.3 coverage](phase-11-market-eligibility-verification.md)

## Localization inventory for Step 11.5

Use English, Sinhala and Tamil entries for these families. Criterion IDs and fixed reason codes are defined by the existing typed readiness and requirement contracts.

| Keys or codes | Rendering context |
| --- | --- |
| `export_readiness.criteria.<criterion_id>.<state>` and `export_readiness.recommendations.<criterion_id>.<state>` | Explain readiness results and localized operational actions. Resolve the primary and any related contributors through the matching criterion rows. |
| `export_readiness.actions.collect_price_and_cost` | Shared manual catalogue pricing action. |
| `export_readiness.requirements.<approved_id>.<state>` and `export_readiness.requirement_actions.<approved_id>.<state>` | Registry-backed only. No real requirement IDs are active. |
| `export_readiness.market_actions.withheld`, `export_readiness.market_actions.outside_supported_scope` | Neutral guidance without embedded source IDs. |
| Readiness status, measure, dimension, criterion state, evidence class and reason codes | Use stable code lookups. Keep score distinct from coverage, and make lead-time guidance conditional when `PRECONDITION_MISSING` appears. |
| Market status, advertised scope, reason codes, action kind, priority, destination and API error code | Use stable code lookups and safe country labels. No raw owner or regulatory text is a message parameter. |

Step 11.5 owns the same-origin proxy, independent frontend admission, exact origin forwarding, protected workspace, explicit stale recovery, no-store validation, localization and accessibility. It should display each affected row for shared actions and retain prerequisite order. Genuine authenticated end-to-end readiness verification is tracked for Step 11.6.

## Verification and preservation

The focused tests cover the action algorithm, closed schemas, controlled admission and the HTTP and ownership boundaries. The affected suites also cover account, catalogue, vision startup, consultant, readiness, evidence, retrieval and Market Intelligence. Fixed OpenAPI inventories were updated for the two approved new routes. Frontend suites and Chromium were outside this backend step.

| Check | Result |
| --- | --- |
| Focused action and assessment tests | 66 passed |
| Affected backend suites | 648 passed |
| Full backend regression | 1,323 passed, zero skipped. Approved baseline was 1,257. |
| Ruff lint and format | Passed, 155 files formatted |
| Dependency and Git whitespace checks | Passed |

The first affected pass found two outdated route inventories. The updated expectations reflect the approved endpoints. The affected and full suites reported the existing Starlette TestClient `httpx` deprecation warning.

The loopback FastAPI service returned 200 for health and OpenAPI. The registered routes match the contract. The unmodified admission path returned private 401 for missing and malformed credentials on both routes. Those rejects occur before provider verification. The local-auth environment lacked an active publishable-key configuration for the standalone server. A repeat used a shape-only probe key to reach the real malformed-token rejection branch. Automatic approval review timed out on the pinned Docker gateway and key check.

With two existing fictional retained owner IDs supplied by the established controlled admission method, the real local PostgreSQL restrictions and HTTP routes returned private 200 for availability and assessments using EU and GB. Both revisions matched an independent restricted read. EU was withheld and GB was outside scope. The score and operational actions matched across destinations. Each result had 16 actions including its neutral advisory. Cross-owner access returned 404 and stale business and product revisions returned 409. No genuine authorized bearer or provider sign-in was available for this backend-only run. Successful requests with a genuine owner session remain pending for Step 11.6.

Before and after the controlled HTTP checks, five owner-visible fingerprints matched for profiles, business profiles, products, product images and Product Studio analyses. All probes used read-only transactions. The broader Docker and Storage fingerprint audit was unavailable in the current shell. No reset, reseed, sign-in, Storage change, new Auth account, permission change, hosted operation or inference ran. The three unexplained historical Auth fingerprint differences remain unresolved.

All existing release gates remain in force, including EUR-Lex source rights, substantive generation and claim validation, integrated hybrid retrieval feasibility, Sinhala and Tamil quality, independent and native-speaker review, authorized commercial evidence, representative Product Studio evaluation, all Phase 09 limitations, the Phase 12 requirements, and production approval. [Phase 10 release gates](phase-10-final-verification.md#release-gate-register)
