# Phase 10 final integration and development closure

**11 December 2026, Asia/Colombo.** Step 10.7 is submitted for technical review. Recommend conditional integration of the deterministic pilot into `develop`, subject to reviewer approval. Production release remains unapproved.

## Baseline and implemented scope

The clean baseline was `feature/multilingual-rag` at `4e4690ddf1f2f11af086bf2003eb2cfa15e71f82`, parent `25ad1861509586247abfe97f123eabf3f106a137`. Local, tracking and live refs agreed for the feature branch, `develop` at `808635d623920f622356e6765f6b44d57e770948`, and `main` at `9d3182adc695f9e9cbe437e6c509922dcf1d898e`. All 13 live heads matched the tracking refs. Two earlier differences on the local UI branches remained outside this checkpoint.

The approved workspace uses the fixed same-origin Next.js proxy, independently protected FastAPI POST, owner-scoped product and revision checks, multilingual query planning, restricted lexical and optional hybrid retrieval, evidence applicability and sufficiency checks, and localized deterministic outcomes. The current delivery policy accepts only predefined public success. Citation integrity checks and fail-closed delivery are implemented. General semantic claim support validation and substantive generation remain open. [API contract](../api/export-consultant-contract.md) · [Step 10.6 verification](phase-10-frontend-verification.md)

## Environment and authentication

Docker Desktop's Linux engine and the six containers for `Ceylon-Global-AI` were running. PostgreSQL, Auth, Kong, Mailpit and Storage reported healthy. PostgREST was running. The Supabase gateway, PostgreSQL and Mailpit UI ports `54321`, `54322` and `54324` were bound on IPv4 and IPv6 loopback. The existing runbook verified the pinned local gateway and credentials in process memory. Next.js `/login`, FastAPI `/health` and `/openapi.json` returned 200. OpenAPI reported 26 paths, 34 operations and a single POST on the consultant path. The check used the local gateway and loopback API with the deterministic provider, no generation capability and no E5 worker. [Local runbook](../deployment/local-supabase-development.md#start-the-apps-for-manual-dashboard-review)

The operator signed in manually with the authorized local test account. The resumed check used the existing browser session, reopened the protected dashboard, followed the workspace navigation, and selected a current owned product in the consultant catalogue. The submitted revision matched both the selected product and the FastAPI response. The test cleared the selection and verified general queries in the same session. Requests passed both ordinary-session admission checks through the real Next.js proxy and the fixed FastAPI endpoint. The browser query carried no `Authorization` header, and the responses used `Cache-Control: private, no-store`. The temporary observer recorded only outcome codes, locales, retrieval modes and timings. A harness-only event-constructor error interrupted the first attempt before a query. The corrected run completed in the same session. The earlier unattended verification windows had timed out.

Separately, unmodified FastAPI admission rejected anonymous and malformed bearer requests. An isolated process used controlled retained-owner identities with the real read-only owner and restricted evidence paths to verify additional cases. The controlled Chromium suite used synthetic signed sessions and controlled services. Neither controlled lane supplies the evidence for the resumed genuine workflow.

## Outcome and language verification

The frontend schemas accepted 14 live HTTP envelopes, including the actual public response codes and available request metadata. They covered the following outcomes with no public source passages, claims, citations or next steps in predefined replies.

| Outcome | Observed public behavior | Verification lane |
| --- | --- | --- |
| Clarification required | 200 `CLARIFICATION_REQUIRED` | Genuine browser returned detected English with the owned product and detected Tamil without a product. Both prompts rendered in their effective locale. |
| Insufficient evidence | 200 `INSUFFICIENT_EVIDENCE` | Genuine browser and restricted lexical path with explicit Sinhala. The browser rendered the localized result. |
| Out of scope | 200 `OUT_OF_SCOPE` | Genuine browser returned and rendered explicit English for a destination outside pilot coverage. |
| Answered | 503 `GENERATION_UNAVAILABLE` | Genuine browser and live restricted reader used an approved development question and displayed the Sinhala unavailable status. |
| Partial | 503 `GENERATION_UNAVAILABLE` | Genuine browser used the frozen development partial case and displayed the Tamil unavailable status. The public envelope excluded the internal decision. |
| Service unavailable | 503 `SERVICE_UNAVAILABLE` | Controlled busy assessment in the real FastAPI route. Chromium also verified service and retrieval errors and explicit retry. |
| Cancelled | Obsolete responses discarded | Controlled browser and component tests verified cancellation, replacement and late suppression. Controlled ASGI tests verified no response events on disconnect. |

The localization regression reproduced an English generation-unavailable status when Sinhala was explicitly selected in an English workspace. Backend error prose is intentionally stripped at the proxy and the workspace had used its own locale for every error. The fix uses the explicit language captured by that submission for the generation-unavailable status and marks the content with `lang`. Detection keeps the workspace fallback for an error with no effective locale on the wire. Successes still use the server-provided locale. The component regression reproduced the defect before the fix. Sinhala and Tamil application copy remain provisional.

## Retrieval and resource evidence

The genuine lexical development evaluator matched all 20 frozen cases and all 20 deterministic repeats. It checked exact reference, edition and document resolution on 10/10 judged cases, applicability and selection on 20/20, and both partial cases. The restricted reader could read the verified projection and lacked direct raw chunk and vector SELECT. The evaluator validated the pinned two-edition projection and parent provenance. Of the 20 cases, 16 used lexical retrieval and four stopped before ranking. The response language groups were English 17/17, Sinhala 2/2 and Tamil 1/1. These are authored development cases. Their outcomes supply no independent retrieval-quality or native-language verdict. [Evidence policy](phase-10-evidence-verification.md) · [Retrieval policy](phase-10-retrieval-verification.md)

| Measurement | Observed result |
| --- | --- |
| Lexical pipeline, warm, 15 timed retrieved cases | p50 53.085 ms, p95 and maximum 72.982 ms |
| First lexical pipeline case | 75.543 ms |
| Live HTTP with controlled identity, seven assessment responses including the controlled busy case | 13.22–160.98 ms. Includes loopback, owner/scope work and response delivery. |
| Genuine browser proxy requests, six sequential consultations | Owned English clarification 1,078 ms, general Tamil clarification 251 ms, Sinhala lexical insufficiency 369 ms, English out of scope 344 ms, Sinhala unavailable for an answered decision 401 ms, and Tamil unavailable for a partial decision 479 ms. These are browser-to-proxy observations for one session. |
| Combined stack RAM at the worker decision | 1,311 MiB available with Docker, Supabase, FastAPI, Next.js and Chromium running |
| Worker admission | Blocked using the existing 3,072 MiB local worker host floor. This is the existing combined-stack precaution used here. The E5 worker itself has a 90-second startup cap and has no separate numeric RAM admission constant. |
| Integrated hybrid mode, startup and cancellation measurement | Pending on a passing host. No E5 worker started and no lexical fallback was counted as hybrid. |

The previously viewed historical hybrid fixture remains a regression. Recall@5 was English 6/6 (100%), Sinhala 3/6 (50%) and Tamil 2/6 (33.3%), against the 80% target in each language. Historical overall MRR@5 was 0.542 against the 0.65 target. No authorized independent native-reviewed final set was found in the existing evaluation material. No model or retrieval tuning was performed. [Historical retrieval results](phase-10-retrieval-verification.md)

## Security, privacy and lifecycle

Live HTTP confirmed private, non-cacheable envelopes for ordinary 401 rejection, owner-scoped context, cross-owner 404, stale revision 409, and strict language, field and length rejection. The genuine browser also checked the private 422 response for invalid language and an unknown request field. Its six consultation requests checked the submitted context, empty claims, citations and next steps for predefined results, code-only errors and absence of question text from browser storage. Focused tests covered ineligible and revoked sessions, same-origin enforcement, admission and ownership rechecks after processing, bounded request and response decoding, forged claim and citation rejection, delivery rights, controlled dependency failure and disabled model dispatch. The Next.js proxy attaches the admitted bearer in its server-side FastAPI request. The code and test review found no question persistence, analytics or application logging path.

Controlled component, browser and ASGI checks verified duplicate prevention, loading, explicit retry, cancelled or replaced requests, late results, revision recovery, unmount cleanup and the shared deadline. Disconnect sets the downstream cancellation signal and withholds the response. The blocking reader retains its slot until connection cleanup, so a cancelled browser request gives no guarantee of immediate downstream I/O termination. [Request safeguards](phase-10-api-security-verification.md#deadlines-and-cancellation)

## Automated verification

| Suite | Step 10.7 result |
| --- | --- |
| Focused backend consultant, retrieval, evidence and provider tests | 252 passed |
| Complete Pytest suite | 1,130 passed |
| Backend lint, format and package consistency | Ruff passed, 144 files already formatted, `pip check` clean |
| Focused frontend consultant tests after the locale fix | 38 passed |
| Complete Vitest suite | 248 passed across 29 files |
| Frontend lint, route types, strict TypeScript and production build | Passed |
| Chromium consultant and workspace suites | 4 consultant workflows and 7 workspace tests passed |

The final Python, Vitest and Chromium suites had zero skips. Pytest reported the existing Starlette `httpx` TestClient deprecation warning. Chromium subprocesses reported the existing `NO_COLOR` and `FORCE_COLOR` precedence warning. The pre-fix single-test reproduction intentionally filtered out two other component tests. An initial controlled FastAPI probe expected a retrieval code for the busy assessment. The repository maps that condition to `SERVICE_UNAVAILABLE`. The corrected probe passed without a backend change.

## Visual and accessibility review

Reviewed the existing English desktop, Sinhala dark tablet and Tamil system mobile screenshots. The controlled rerun checked 375, 768 and 1440 px, keyboard navigation and visible focus, loading and response states, reduced motion, and long localized copy without horizontal overflow. Captured and inspected one new screenshot, `frontend/tests/products/test-results/export-consultant/07-desktop-requested-sinhala-generation.png`, to verify the Sinhala heading and body in the English workspace. Existing screenshots were retained and the new capture is ignored. Screen-reader and native-speaker review remain pending.

## Data and repository preservation

The existing read-only procedure passed before and after verification. The comparisons matched 107 historical fingerprints, 14 supplemental comparisons and all 54 Storage files. The 14 tracked migrations, historical Auth records, catalogue and portfolios, market datasets, published editions and knowledge embeddings were preserved. The audit found no Auth fingerprint changes attributable to the browser attempts. The pinned E5 weight, Qwen GGUF and runtime archive matched their documented SHA-256 hashes. No model worker was started.

The Step 10.2 manifest matched `1b1eb6f8f5b4a777a67f457ba4887242258accd155ec5683734d64d679134ae2`. The Step 10.3 fixture matched `33361933191bc008f7ef84d7989700143f5925d9a55b11bdd81568fa58ada552` and its combined freeze matched `8666ee3d8dbe477584081fe052041b802036f3ce3d09d07d62afa68ec67d07da`. The historical EUR-Lex and market fixtures and the frozen deterministic response fixture matched their published digests and Git. The Phase 09 limitations and the 15 Phase 12 requirements matched the baseline roadmap. The branch and HEAD remained at baseline, and the Git index stayed empty.

At the resumed manual checkpoint, the comparison matched 104/107 historical fingerprints, all 14 supplemental comparisons and all 54 Storage files. The three differences were `auth.users`, `auth.sessions` and `auth.refresh_tokens`. The comparison retained the existing `.env.market` exception. The local Auth user and identity totals were both still 27. Compared with the previous aggregate, sessions had changed from 35 to 31 and refresh-token rows from 45 to 31. The user fingerprint also differed after excluding `last_sign_in_at` and `updated_at`. These differences were observed before the resumed consultant probes. The evidence does not attribute them to a single sign-in. The Auth counts and aggregate fingerprints matched before and after the genuine queries. The verification left those records in place.

## Release-gate register

| Gate | Status | Remaining requirement |
| --- | --- | --- |
| Limited deterministic pilot and fail-closed delivery | Passed | Technical review of conditional development integration. |
| Source processing, quotation, citation and display rights | Pending | Both EUR-Lex editions remain `review_required` for uncleared scopes. Obtain use-specific approval before any such processing or delivery. |
| Tested Qwen3-1.7B Q8_0 | Failed | Keep the rejected configuration disabled. |
| Approved substantive response renderer | Pending | Step 10.4 stays open. Approval requires rights, measured fit and demonstrated quality. |
| General semantic claim support validation | Pending | Add and independently verify claim-level support, dependencies and applicability before any substantive delivery. |
| Historical multilingual retrieval quality | Failed | Sinhala and Tamil missed Recall@5 and overall MRR@5 missed its target. Reassess using independently prepared cases. |
| Native-language review | Pending | Qualified Sinhala and Tamil review before release. |
| Independent final multilingual evaluation | Pending | Prepare, review and freeze the authorized set before final evaluation. |
| Genuine authenticated browser workflow | Passed | A manually authenticated local session completed both owner-scoped and general workflows through the real proxy and FastAPI. Hosted verification remains separate. |
| Historical Auth fingerprint differences | Pending | Review the three differences observed before the resumed consultant probes. The genuine queries introduced no measured Auth differences. |
| Integrated hybrid retrieval | Blocked | Rerun on a host that passes the existing resource safeguard with the stack running. |
| Combined model and deployment feasibility | Not evaluated | Measure whole-stack resource use, deadlines and cancellation on the intended deployment. |
| Production readiness | Pending | Resolve the release gates and obtain separate deployment approval. Phase 09 limitations and all 15 Phase 12 requirements continue to apply. |

Local integration evidence supports the bounded predefined workflow and its controlled security boundaries. It supports **conditional development integration only**. The resumed browser check closed the local authentication gap. Retrieval quality, source delivery authorization and the Auth audit differences require separate review. [Phase 10 release requirements](phase-10-rag-architecture.md#evaluation-and-release-gates) · [Phase 12 requirements](development-roadmap.md#phase-12-release-blocking-ai-product-studio-verification)

## Phase 11 handoff

The next separately authorized milestone can reuse the authenticated business profile, owner-scoped catalogue, confirmed product attributes, Market Intelligence results, regulatory evidence-decision boundary, Artisan Atelier design system and multilingual infrastructure. Keep evidence provenance, missing facts and review requirements explicit. Export readiness describes the business and product's preparation against versioned criteria. Legal and regulatory eligibility requires its own authoritative evidence and decision process. Phase 11 implementation remains pending.
