# Phase 10.4C response provider verification

**11 December 2026 (Asia/Colombo). Ready for technical approval.** The backend can render predefined Export Consultant responses from the existing evidence decision. Substantive generation remains disabled. Step 10.4 is open, and this checkpoint adds no public route.

## Repository baseline

The worktree and index started clean. `feature/multilingual-rag` was at `5b4e1e31c91677aced3d0876f78c838d883c6514`, with parent `dab31177477c376f07147fbae14cb7ac39aa5fea`. Local, origin-tracking and live GitHub refs agreed for the feature branch, `develop` at `808635d623920f622356e6765f6b44d57e770948`, and `main` at `9d3182adc695f9e9cbe437e6c509922dcf1d898e`. The thirteen live heads matched their tracking refs. The older local `feature/ui-auth-pages` and `feature/ui-landing-page` differences remained as recorded. The index stayed empty.

The prior isolated Qwen3-1.7B Q8_0 experiment is complete, and the tested configuration remains rejected. Strict validation passed 3/9 and overall quality passed 1/9 (English 1/3, Sinhala 0/3, Tamil 0/3). No alternative model was approved or evaluated here. [Runtime verification](phase-10-generation-runtime-verification.md#restoration-and-technical-disposition-on-11-december-2026) · [Approved strategy](phase-10-generation-strategy.md)

## Implemented boundary and default behavior

FastAPI selects the internal response provider from the server-only `CEYLON_EXPORT_RESPONSE_PROVIDER` setting. The default `deterministic` provider is available for English, Sinhala and Tamil. `disabled` disables predefined rendering as well. Both report `generation_enabled=False`. Settings reject unrecognized names, and the provider factory independently fails closed if called with an unsupported name. No configuration selects a generative implementation.

`respond_to_evidence` accepts an existing `EvidenceDecision`, a server-generated request UUID, the absolute request deadline and the caller's cancellation check. It validates the consumed status, versions, language, scope, reasons, timing input and supporting parameter shapes. It projects only the safe fields needed by the provider. The `ResponseProvider` protocol supplies availability, supported languages and a typed result with deadline and cancellation propagation. It can be replaced downstream of the frozen evidence engine. [Provider module](../../backend/app/modules/export_response.py) · [Predefined response schema](../../backend/app/schemas/export_response.py)

`RenderedResponse.payload` is the strictly validated predefined wire payload. Server-owned application copy is separate and versioned as `export-response-messages-v1`. It contains the main message plus controlled clarification and limitation messages. The provider does not serialize the localized strings into new success fields. `product_context` is null in this checkpoint because no protected route binds and rechecks the owner's product. Step 10.5 owns that integration. The only wire contract change is two additive clarification enum values, `PRODUCT_CATEGORY_REQUIRED` and `REGULATION_REFERENCE_REQUIRED`. Both already exist in the evidence decision. The latter covers a regulation, article or annex reference whose document cannot be resolved. Unknown reasons fail with a typed error. [API contract](../api/export-consultant-contract.md#successful-response) · [Locale catalog](../../backend/app/modules/export_response_messages.py)

### Decision mappings

| Evidence decision | Provider result |
| --- | --- |
| `clarification_required` | Predefined 200 and `CLARIFICATION_REQUIRED`. At most three distinct existing clarification reasons in evidence order. Includes jurisdiction, document reference, product category, material, intended use, sales/production and conflicting facts. |
| `insufficient_evidence` | Predefined 200 and `INSUFFICIENT_EVIDENCE`. Internal controlled messages distinguish coverage, unavailable editions or provisions, missing dependencies and annexes, incomplete evidence groups, uncertain applicability, retrieval degradation and other supported bounds. Public limitations remain within the existing enum. A corpus gap implies no conclusion about whether a requirement exists. |
| `out_of_scope` | Predefined 200 and `OUT_OF_SCOPE`. Localized copy describes the two-edition EU pilot and controlled topic or jurisdiction reasons. The provider issues no links. |
| `answered` or `partial` | 503 `GENERATION_UNAVAILABLE`. The evidence decision is immutable. There is no empty successful answer or fabricated citation. |
| `service_unavailable` | Typed 503. The adapter preserves retrieval unavailability, evidence verification failure, source permission failure, upstream deadline failure and general service unavailability internally. |

Predefined wire payloads have empty claim, next-step and citation arrays, and no model. Errors use the approved `error.code`, `error.message` and `error.request_id` envelope. The internal failure kind never appears in that envelope. Retrieval, verification, permission and upstream deadline failures share the safe `RETRIEVAL_UNAVAILABLE` public code. An exhausted response deadline, disabled predefined service or invalid internal decision maps to `SERVICE_UNAVAILABLE`. `QUERY_TOO_LONG` retains its specified 422. Cancellation maps to a typed terminal result without an HTTP payload. The provider reuses the absolute deadline and checks it and cancellation before dispatch and before releasing a completed result. There are no retries or worker restarts.

### Security and rights

The original question stays in the upstream request. The provider input excludes question text, facts, passages, source metadata, URLs, owner and product identifiers, fingerprints, prompt and provider settings, and credentials. Unavailable-annex handling uses the bounded structured locator and reason to select a fixed application phrase. It never interpolates the locator. The renderer makes no database or network calls and adds no persistence. The protected origin, ordinary-session admission, database roles and product revision contract are untouched.

`02011R1007-20180215` and `02023R0988-20260529` remain `review_required`. Neither edition is eligible for generator input or automatic translation, quotation or display through this module. Citation metadata delivery, extractive answer rights and any local or hosted generation require their separate approvals. No source permissions were changed.

## Frozen fictional development cases

The new [fixture](../../backend/tests/fixtures/export_response_development_v1.json) defines 19 synthetic cases, with expectations frozen before testing. Its LF-normalized SHA-256 is `496673aa061466044c3d059a59aaf8c4d579020f6164709551f31a250b43c4a3`. All 19 pass, covering the six decision statuses, evidence details, invalid reasons or locale, malformed packages, unapproved metadata, cancellation and deadline exhaustion. The fixture does not reuse production questions, prior evaluation judgments, or legal passages.

| Fictional example | Verified mechanical rendering |
| --- | --- |
| English, Starlight missing destination | “Which market or jurisdiction is your question about?” |
| Sinhala, Lotus ambiguous article | “ඔබ සඳහන් කරන යොමුව අයත් වන්නේ කුමන නියාමනයටද?” |
| Tamil, Pearl missing product category | “இது எந்த வகைப் பொருள்?” |

Replay verified stable codes, bounded text, locale selection, failure mapping and metadata withholding. Sinhala and Tamil templates and fixture outcomes remain provisional for language quality. No native-speaker or regulatory review was performed.

## Verification

| Check | Result |
| --- | --- |
| Focused response tests | 79 passed, including all 19 fixture cases. |
| Affected retrieval, evidence and health tests | 95 passed. |
| Full backend regression | 1,046 passed, up from the 967 baseline. |
| Ruff and dependency integrity | Lint passed, all 139 files passed the format check, and `pip check` found no broken requirements. |
| Inference-disabled Uvicorn | `/health` and `/openapi.json` both returned 200 over loopback. OpenAPI retained 25 paths and 33 operations. |
| Inference and I/O guards | Startup and renderer checks observed no optional inference imports, weight reads, worker creation or external connections. The API probe listener closed and all previously used generation ports were clear. No llama.cpp process remained. |

The focused and full runs each reported the existing Starlette TestClient/httpx deprecation warning. The first two guarded Uvicorn probes stopped in Windows environment setup. The process guard first intercepted import-time subclass setup and then the standard OS version probe. With Uvicorn imported and the Windows platform value primed before installing the guards, the clean probe passed with the application import, startup, HTTP requests and shutdown guarded.

### Preservation

The frozen Step 10.2 manifest reproduced `1b1eb6f8f5b4a777a67f457ba4887242258accd155ec5683734d64d679134ae2`. The Step 10.3 fixture reproduced `33361933191bc008f7ef84d7989700143f5925d9a55b11bdd81568fa58ada552`, and its combined freeze reproduced `8666ee3d8dbe477584081fe052041b802036f3ce3d09d07d62afa68ec67d07da`. All three historical fixture hashes matched. The retained model, runtime archive and evaluation artifact hashes and Git ignore rules were verified.

The read-only local snapshot matched earlier fingerprints for the applied ledger (14 migrations), Auth users (27), and Storage object metadata (54), with both named project volumes present. There was no database or Storage write in this checkpoint. The previous byte-level Storage audit remains the file-preservation evidence. The 14 tracked migrations, both original generation reports, Phase 09 limitations, all 15 Phase 12 requirements and RAG release gates stayed intact. Workspace changes were screened for credentials and binaries.

## Step 10.5 handoff

Use `respond_to_evidence` after the independently admitted owner request and evidence decision. Propagate the original deadline and disconnect signal, drop cancelled results, serialize the approved payload with private no-store headers and attach product context only after the existing owner and revision recheck. Qualify the two additive clarification codes in contract tests before exposing the route. Keep detailed application text internal unless its delivery is expressly agreed in the contract.

Step 10.5 owns claim-level validation, exact provenance and citation delivery decisions, permission and revision rechecks, request bounds, and the protected query integration. The current renderer supplies no claims or citations to validate. Native-reviewed locale copy, model quality, independent evaluation, combined-stack feasibility and deployment approval remain open. [RAG release gates](phase-10-rag-architecture.md#evaluation-and-release-gates)
