# Phase 11 Step 11.3 market requirement assessment verification

**Status:** Implemented for technical review on 11 December 2026. The starting branch was `feature/export-readiness-eligibility` at the approved Step 11.2 commit `647d31cd50bdf53273e1c141dfb2c7791fb240f3`, with a clean working tree and an empty Git index.

## Methodology and current coverage

`export-requirements-v1` evaluates individual documented requirements in the batik and handmade textile pilot. The backend accepts the existing admitted `ReadinessContext` and authoritative `ProductDetail`, verifies the product ID and revision, and binds one timezone-aware assessment instant in UTC. The result retains the business and product revisions. The assessment takes no readiness scores and exposes no aggregate regulatory score, compliance percentage, certification, or permission-to-export verdict.

| Destination or product | Applicable scope | Current result |
| --- | --- | --- |
| `EU` | Limited EU pilot | `withheld` with `LIMITED_EU_SCOPE`, `RIGHTS_UNCLEARED` and `NO_APPROVED_RULES`. The requirements list is empty. |
| `DE`, `FR` | Same limited EU pilot | Same withholding outcome. Any future cleared finding in this policy has `EU` jurisdiction. German and French national requirements are outside this policy. |
| `GB`, `US`, `AU`, other unreviewed destinations | Outside scope | `outside_supported_scope` with `SCOPE_UNSUPPORTED`. |
| Archived or non-pilot product | Outside scope | `outside_supported_scope` with `PRODUCT_SCOPE_UNSUPPORTED`. |

The engine reuses the existing consultant jurisdiction validator. A syntactically invalid or unknown jurisdiction fails validation. Unsupported destinations and the current empty registry perform no evidence lookup or inference.

| Existing pinned EUR-Lex edition | Document area | Phase 11 inventory |
| --- | --- | --- |
| `02011R1007-20180215` | Textiles | `review_required` for substantive use. No rule definition activated or disclosed. |
| `02023R0988-20260529` | General product safety | `review_required` for substantive use. No rule definition activated or disclosed. |

The genuine configuration has **zero active rules and zero deliverable documented outcomes**. The two editions are source candidates excluded from assessment under the current permissions. There are no approved per-rule records to itemize as withheld. Phase 07 permits designated internal knowledge operations. Phase 10 retains its default-deny delivery policy, including the restrictions on derived claims, quotation, translation, public display and citation metadata. Repository metadata and policy checks verified this configuration without a live database query, regulatory text processing or external acquisition. [Phase 10 gate register](phase-10-final-verification.md#release-gate-register)

## Rule evaluation and evidence

Each bounded, versioned registry entry binds a stable requirement ID, rule version, EU scope, confirmed product predicates, evidence keys and accepted evidence classifications, exact source dependencies, required permissions and a review validity window. A dependency binds the canonical source and official document IDs, pinned edition and version, whole-provision locator, permission revision, parent-group SHA-256 and vetted reference URL. Registry validation rejects duplicate rule and evidence IDs, duplicate dependencies and incomplete or invalid review definitions.

1. Resolve destination and authoritative product scope. For a candidate rule, require an unambiguous, current approval of assessment, derived findings and requirement metadata on every exact dependency. A missing, expired, changed, revoked or uncleared grant yields only a neutral section reason. Rule IDs, evidence keys and provenance for such a rule are withheld together.
2. Compare every source dependency with an exact verified resolution. The internal adapter reuses the Phase 10 restricted, verified locator index and pinned editions, and fingerprints the complete parent group. A missing dependency or identity mismatch yields insufficient evidence and suppresses the row. Citation metadata, locator and reference URL have separate disclosure permissions. The closed contract has one optional provenance object. Where multiple dependencies support a rule, the first registered dependency supplies that reference at the intersection of all granted disclosure permissions.
3. Evaluate the product category and craft predicate and any reviewed applicability check. A known exclusion gives `not_applicable`. A missing, stale or conflicting accepted applicability fact gives `applicability_unknown`. Only current supporting facts of accepted classes can establish satisfaction or an explicit negative for an applicable rule. Missing, stale or conflicting supporting facts give `insufficient_evidence`, even when another check has a verified negative. Owner-reported information keeps its original classification. Images and unconfirmed suggestions supply no regulatory facts.
4. Emit `documented_satisfied`, `documented_not_satisfied`, `insufficient_evidence`, `applicability_unknown` or `not_applicable` for authorized rows. The contract also allows the requirement-level `outside_supported_scope` state. The implemented pilot reports outside scope on the market section with an empty requirements list. Visible rows and evidence keys have stable ordering. Explanations and internal action keys are derived from the approved rule ID and typed outcome. Responses contain no raw text, private proof, raw storage IDs, permission records or draft action text.

The internal evaluator uses a trusted context-bound fact and grant snapshot. It supports deterministic before-delivery recomputation when revisions or permissions change. Step 11.3 registers no production source grants and has no live grant acquisition or delivery path.

## Fictional development results

`backend/tests/fixtures/export_requirements_development_v1.json` is an authored development fixture. It uses fictional rules, exact references, permissions, applicability and proof, with synthetic product and business context from the approved Step 11.2 fixture. These results verify implementation behavior.

| Fictional cases | Observed outcomes |
| --- | --- |
| Authorized applicable rule with complete affirmative or negative proof | `documented_satisfied` or `documented_not_satisfied` inside `limited_assessment`. |
| Confirmed exclusion or missing applicability | `not_applicable` or `applicability_unknown`. |
| Missing, conflicting, stale or unconfirmed supporting information | `insufficient_evidence`. |
| Wrong edition or incomplete source dependencies | `insufficient_evidence` with no visible requirement row. |
| Unapproved or revoked grant | `withheld` with no visible requirement row. A repeated assessment removed a previously visible fictional finding after revocation. |
| Unsupported destination | `outside_supported_scope` with no evidence resolution. |
| 94.00 readiness, 56.00 readiness and a withheld readiness score | Respectively `applicability_unknown`, `documented_satisfied` and `documented_satisfied` under each case's separate fictional evidence. |

## Verification

| Check | Result |
| --- | --- |
| Focused market requirement tests | 54 passed, zero skipped |
| Affected readiness, consultant, evidence, retrieval, response, knowledge ingestion/retrieval and Market Intelligence/Matching tests | 482 passed, zero skipped |
| Full backend regression | 1,257 passed, zero skipped. Approved baseline was 1,203. |
| Ruff lint and format | Passed. All 150 Python files were formatted. Ruff found one unused import during the first pass and the import was removed. |
| Dependency check | `pip check` passed |

The affected and full suites reported the existing Starlette TestClient `httpx` deprecation warning. The full backend suite ran once. Verification used local backend tests and repository files. It did not start Chromium, run frontend suites, contact live data services, or change data, migrations, dependencies, permissions, Auth or Storage.

## Step 11.4 handoff and release gates

After technical approval, the consolidated assessment can use the admitted, read-only owner snapshot for both policies and a server-owned UTC instant for market assessment. Step 11.4 owns the availability and assessment routes, final session, ownership, product scope, business and product revision and relevant evidence permission rechecks, and the action plan. Action sources must refer only to visible safe criterion or requirement IDs. A withheld or unsupported result supplies a general market-scope action. If an approved rule becomes available, integrate its current purpose-specific grant snapshot and the restricted exact resolver, and discard stale results before delivery. Activation requires reviewed rule scope, authorized permissions, sufficient authoritative proofs and pinned source provenance. The current adapter is limited to whole-provision locators. A finer locator requires scoped review and exact verification.

Both EUR-Lex editions remain `review_required`. Substantive LLM generation, semantic claim validation, integrated hybrid retrieval feasibility, Sinhala and Tamil retrieval quality, native-speaker review, independent evaluation and hosted or production approval remain open. The three unexplained historical Auth fingerprint differences remain unresolved. Authorized commercial market evidence, representative Product Studio evaluation, all Phase 09 limitations and all Phase 12 requirements remain in force. The fictional fixtures do not establish market requirements or legal outcomes. [Phase 10 gate register](phase-10-final-verification.md#release-gate-register) · [Phase 11 architecture](phase-11-export-readiness-architecture.md) · [API contract](../api/export-readiness-contract.md)
