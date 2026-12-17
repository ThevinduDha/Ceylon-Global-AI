# Phase 10.5 protected Export Consultant API verification

**11 December 2026 (Asia/Colombo). Ready for technical approval of the backend integration.** The implemented operation is `POST /me/export-consultant/query`. It returns deterministic application responses and typed errors. Substantive regulatory output and citation delivery remain disabled. The Next.js proxy and workspace are Step 10.6 work.

## Repository baseline

The worktree and index started clean on `feature/multilingual-rag` at `e542a1301fc7c6e1e3bf3ed93b3e815199067e5f`. Parent `5b4e1e31c91677aced3d0876f78c838d883c6514` contains the approved response provider. Local, tracking and live heads matched for the feature branch, `develop` at `808635d623920f622356e6765f6b44d57e770948`, and `main` at `9d3182adc695f9e9cbe437e6c509922dcf1d898e`. The 13 live heads matched their tracking refs. The earlier local-only differences for the two UI branches remain. The index stayed empty. [Response provider verification](phase-10-response-provider-verification.md)

## HTTP and orchestration

The route admits the ordinary password-origin Supabase session before request validation, account access or retrieval. It uses the existing signed ES256 verification and live provider session lookup with no positive admission cache. Browser requests that supply an Origin must use a configured origin. Server-to-server requests can omit Origin and still require the bearer. Per-process admission allows one in-flight request per admitted owner and six attempts per rolling minute. The quota map holds at most 128 owners. There is one active restricted evidence job per app instance, with an explicit busy outcome.

The route reads at most 16 KiB of uncompressed UTF-8 JSON, including for chunked delivery. It rejects duplicate keys at any object level, unexpected fields, explicit nulls, invalid UTF-8 or query controls, and blank or oversized questions. The question uses the existing normalization rules and remains in request memory. The request either uses an explicit `en`, `si` or `ta` locale or the existing query planner's selection. The destination field accepts `EU` and the 249 assigned ISO alpha-2 codes. This validates identifiers without adding jurisdictional coverage. An optional product reference requires a canonical nonzero UUID and the exact positive integer revision. [Wire contract](../api/export-consultant-contract.md#request) · [ISO country codes](https://www.iso.org/iso-3166-country-codes.html)

A short read-only owner-bound transaction verifies the display profile and completed business. A product-scoped request reads one owned draft or active product by business and product ID. It reads revision and the owner-supplied catalogue category. The category maps to the existing textile category. Intended use, non-textile animal parts, sales context and production context remain unknown unless an approved source can establish them. The query uses no image, media, cost or unrelated catalogue data. The owner transaction closes before evidence processing.

The orchestrator uses `export-retrieval-v1`, `eur-lex-export-terms-v1` and `export-evidence-v1` through their existing typed contracts. The separate PostgreSQL connection is scoped to the loopback `cgai_retrieval_login`. The verified projection and pinned corpus checks establish the two edition identities, complete parent sets, fingerprints, current internal retrieval rights and the exact locator index. No privileged reader is available as a fallback. Without a prewarmed E5 worker, the existing lexical degradation returns `lexical` with `SEMANTIC_UNAVAILABLE` as applicable. An already approved, prewarmed `VectorWorker` can be passed to `create_app(export_worker=…)`. Its caller owns lifecycle and resource admission. HTTP startup and requests do not start that worker. The restricted snapshots retain the existing four-second retrieval and two-second evidence limits. [Retrieval verification](phase-10-retrieval-verification.md) · [Evidence verification](phase-10-evidence-verification.md)

The provider receives the minimized decision. The delivery boundary validates the predefined payload again and checks status, request identity, language, jurisdiction, retrieval mode and clarification codes against the decision. Before returning a success or an answerability-related `GENERATION_UNAVAILABLE` error, FastAPI repeats ordinary-session admission and the owner-scope snapshot. An inaccessible product returns the same 404 for absence, archive or another owner. A stale revision returns `409 PRODUCT_VERSION_CONFLICT`. The public product ID and verified revision are attached only after the recheck, and general requests perform no product query. Independent Auth and PostgreSQL reads do not provide an atomic snapshot across systems. A change immediately after the final check remains possible.

| Outcome | Public result |
| --- | --- |
| Clarification, insufficient evidence or out of scope | 200, `mode: predefined`, effective language and approved message/limitation codes. Claims, next steps and citations are empty. |
| Answered or partial | 503 `GENERATION_UNAVAILABLE`. The internal decision retains its actual status and evidence. |
| Retrieval failure, source permission failure, evidence verification failure or an upstream evidence deadline | Sanitized unavailable response. The provider preserves typed internal causes and maps them to the approved public error codes. |
| Missing, malformed, expired or revoked session | 401 `AUTH_REQUIRED` with `WWW-Authenticate: Bearer`. Recovery, signup and ineligible claims return 403. |
| Request validation or capacity | Approved 413, 415, 422 or 429 as applicable. An E5 token limit result is `422 QUERY_TOO_LONG`. |
| Shared deadline, account/database service outage or invalid internal response | Sanitized 503 `SERVICE_UNAVAILABLE`. |
| Client disconnect or terminal cancellation | No success or problem body is sent. |

The route uses the approved JSON error envelope with a request UUID. Successes and errors use `Cache-Control: private, no-store`. A non-POST request to the exact path uses the typed 405 response and `Allow: POST`, subject to existing CORS preflight handling. The response carries locale and message codes for frontend presentation. It has no additional success field for internal copy, source text, provider configuration, or evidence. The route stores no question or result, and unexpected errors are logged with a fixed operational message.

## Claims, citations and rights

Only `clarification_required`, `insufficient_evidence` and `out_of_scope` can produce the predefined schema. An unexpected status, empty answered/partial success, claim, citation, unexpected product context or mismatched metadata is rejected. A syntactically valid result cannot bypass the final authorization recheck.

The internal substantive-draft boundary checks the request ID, unique server-issued evidence and citation keys, approved catalogue source and canonical edition URL, document/version/chunk UUIDs, exact locator, current decision fingerprint, and matching component requirements and support roles. A claim must reference evidence issued for its own supported component. Exact-only provenance stays in the evidence package. The boundary creates no rank or public citation for it. Citation identifier membership and integrity checks supply no semantic entailment verdict.

The two approved internal editions, `02011R1007-20180215` and `02023R0988-20260529`, remain `review_required` for generation. The runtime has no ability to authorize substantive delivery, derived answers, citation metadata, quotation, public display, translation or external processing. A structurally valid supported draft still reaches the closed delivery gate. No permission records or provider configuration controls were added for these uses. Future delivery needs an approved claim validator and fresh use-specific permission and fingerprint checks at release. [Source rights](phase-10-generation-strategy.md#source-rights-decisions)

## Deadlines and cancellation

The 30-second absolute budget starts before admission and covers request reading, authorization, evidence, response validation and final rechecks. Each stage uses the remaining budget. After the body is read, an ASGI receive watcher detects `http.disconnect`. Cancellation sets a thread-safe stop signal and discards any result that races it. A bounded test verified no ASGI send events after disconnect. The profile transaction uses the existing cancellation cleanup. The synchronous reader thread checks cancellation cooperatively and retains its sole slot until it closes the connection. An in-progress libpq call can finish only when its existing connect or query timeout or server operation returns. Client cancellation does not interrupt all OS-level I/O immediately. The route does not retry, start workers or hold an owner transaction through that cleanup. Provider admission and body reads are bounded by the shared deadline before the post-body watcher starts.

## Controlled and local verification

| Check | Outcome |
| --- | --- |
| Focused new route and delivery tests | 84 passed. Synthetic ES256 JWTs and a controlled provider covered missing, malformed, expired, revoked, recovery and signup sessions, and revocation before release. Controlled cases also covered cross-owner reads, revision changes, withdrawn products, wire validation, quota, disconnect, deadline, provenance, unapproved rights and absence of inference side effects. |
| Affected regressions | 359 passed across admission, profile data, products, market, retrieval, evidence, response, startup and vision API-surface coverage. |
| Backend regression | Final run passed all 1,130 tests. The first run had 1,126 passes and two failures in vision startup tests that still expected 25 paths. Both assertions now verify 26 paths and the single approved POST. |
| Ruff and packages | Ruff lint and format passed for all 144 files. `pip check` found no broken requirements. |
| Real loopback HTTP | Inference-disabled Uvicorn returned HTTP 200 for health and OpenAPI with 26 paths and 34 operations. Unmodified admission returned 401 for missing and malformed credentials. |
| Real local owner and retrieval database | With a controlled retained-owner identity, read-only owner transactions returned an owned Tamil 200 clarification, cross-owner 404, and stale revision 409. The genuine restricted reader returned Sinhala lexical 200 insufficiency and an answerable decision mapped to localized 503. The login could read the verified projection and lacked raw chunk and vector SELECT privileges. |
| Disabled runtime | No optional inference imports or E5 worker in the loopback check. Controlled tests guarded network, weight access and inference subprocesses. No generation listener or llama.cpp process remained. |

The controlled admission tests verified the production admission logic with synthetic keys and mocked provider responses. The local owner, revision and retrieval observations used live PostgreSQL with a controlled identity seam. A fresh authorized password session was unavailable, so genuine authenticated provider integration and browser sign-in remain unverified. No credential reset, signup, catalogue addition or provider session write was attempted. The initial loopback attempts reached the expected HTTP results. Their harness assertions needed corrections for Windows pipe encoding of the Sinhala string and for the exact restricted login name. The final check compared the locale catalog and repository login constant. No application change was needed for those harness fixes.

The full and affected suites reported the existing Starlette TestClient/httpx deprecation warning. Sinhala and Tamil copy remains provisional. The live retrieval used lexical degradation. Genuine hybrid performance and combined-stack operation were outside the verification. Example responses reference only application copy.

| Example | Response |
| --- | --- |
| English fictional article with no document | `CLARIFICATION_REQUIRED` and `REGULATION_REFERENCE_REQUIRED`. “Which regulation does your reference belong to?” |
| Tamil localized general request without a destination | Live 200 with `TARGET_JURISDICTION_REQUIRED`. “உங்கள் கேள்வி எந்தச் சந்தை அல்லது அதிகார வரம்பைப் பற்றியது?” |
| Sinhala fictional question outside corpus coverage | Live 200 with `INSUFFICIENT_EVIDENCE`. “මෙම ප්‍රශ්නයට පිළිතුරු දීමට දැනට තිබෙන සාක්ෂි ප්‍රමාණවත් නොවේ.” |

## Preservation and Step 10.6 handoff

Step 10.2 reproduced `1b1eb6f8f5b4a777a67f457ba4887242258accd155ec5683734d64d679134ae2`. Step 10.3 reproduced fixture `33361933191bc008f7ef84d7989700143f5925d9a55b11bdd81568fa58ada552` and the combined freeze. All three historical fixture digests and the Step 10.4C fixture digest matched. The 14 tracked SQL migrations, Phase 09 limitations, all 15 Phase 12 requirements, the RAG release gates and ignored Qwen artifacts were preserved. The read-only checks matched the 14-entry ledger, 27 Auth users and identities, 50 product rows, 54 Storage objects and all 54 Storage file digests. Both named project volumes were present. No ingestion, vector regeneration, data, permission or storage writes were performed.

Step 10.6 can implement the protected Next.js query proxy and workspace using the exact-origin check, private no-store behavior, reviewed locale catalogs and the typed request and response codes. Preserve the question and selected product revision on deliberate retry, refresh and reconfirm after conflict, keep approved source links separate from claim citations, and discard stale results on cancellation or context change. Show generation unavailability distinctly from insufficient evidence. Keep subsequent authenticated browser verification, native-speaker review, independent evaluation, approved substantive delivery, resource fit and deployment approval as release checkpoints. [Roadmap](development-roadmap.md) · [RAG release gates](phase-10-rag-architecture.md#evaluation-and-release-gates)
