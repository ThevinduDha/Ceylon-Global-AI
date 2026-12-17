# Export Consultant API contract

Technically approved by Step 10.1. Steps 10.5 and 10.6 implement the protected FastAPI query, the fixed same-origin Next.js proxy and the workspace. The current public wire behavior is specified under [Implemented API surface](#implemented-api-surface). Substantive delivery requires separate authorization. [API verification](../architecture/phase-10-api-security-verification.md) · [Workspace verification](../architecture/phase-10-frontend-verification.md)

## Routes and admission

| Surface | Route | Responsibility |
| --- | --- | --- |
| Next.js App Router | `/export-consultant` | Protected Artisan Atelier workspace under the existing Consultant navigation item. |
| Same-origin Next.js handler | `POST /api/export-consultant/query` | Exact configured-origin check, bounded JSON forwarding and sanitized responses. No generic backend forwarding or browser-visible provider bearer. |
| FastAPI | `POST /me/export-consultant/query` | Independent ordinary-session admission, owner context, retrieval, evidence checks and predefined response validation. |

Use the existing verified password-origin session and current provider lookup. Require an owned display profile and completed business for a query. Apply the existing restricted profile transaction for owner context. A query without a history opt-in and a workspace visit perform no history writes. The existing platform health endpoint remains independent of the Consultant. [Authentication contract](authentication-contract.md) · [Product access conventions](product-portfolio-contract.md)

Return `Cache-Control: private, no-store` for successes and errors, with no shared framework cache or caching of answer bodies. The backend derives owner identity from admission. The browser uses the existing session transport through the same-origin handler.

## Request

Require `Content-Type: application/json` with UTF-8, an uncompressed body of at most 16 KiB and a strict object. Reject unknown keys, duplicate keys, invalid Unicode and disallowed control characters. Newlines and tabs in the question are allowed and normalized for retrieval. Reject explicit nulls for optional request fields.

| Field | Type and behavior |
| --- | --- |
| `question` | Required string, 1–2,000 Unicode scalar values before normalization and nonblank after normalization. Retain the original in request memory. The base retrieval query including the E5 prefix must fit 512 tokens. Reject a larger query with `QUERY_TOO_LONG` without truncating qualifying facts. If the tokenizer is unavailable, only the separately reviewed lexical degradation policy can proceed, under the same character and byte limits. |
| `response_language` | Optional `en`, `si` or `ta`. A supplied value wins. Otherwise use Sinhala or Tamil when that script is unambiguous, English for clear Latin-script English, and English for unresolved mixtures or transliteration. The workspace defaults to API detection and lets the owner select a response language. The choice controls answer language and leaves retrieval language and source identity intact. |
| `target_jurisdiction` | Optional `EU` or ISO 3166-1 alpha-2 country code in uppercase. Pilot coverage is EU-level only. A recognized other destination yields `out_of_scope` for its rules. An omitted destination can resolve to EU from explicit language such as an unambiguous EU act reference. An absent, conflicting or ambiguous destination prompts clarification when needed. The server never silently substitutes EU for a national or other jurisdiction. |
| `product_context` | Optional strict object with exactly `product_id` and `expected_revision`. Require a canonical nonzero UUID and an integer from 1 to 2,147,483,647. Resolve an eligible owned draft or active product and its current revision. Use only relevant confirmed facts. Archived, missing and cross-owner products share `404`. A stale revision on an otherwise accessible product returns `409`. Recheck access and revision before release. |
| `history_save_id` | Optional canonical lowercase UUID v4. Its presence explicitly opts in for this submission. Use the same key for a retry of that submission. The server binds deduplication to the session owner. Omit it to leave history unchanged. |

Absent product context permits general questions in the pilot scope. Uploaded media, free-form catalogue data, prior chat turns, untrusted links, user-supplied evidence, prompts, retrieval limits and model settings are outside the request schema. A question can contain an official link as text, and the system treats it as a reference rather than fetching it.

## Successful response

The full success contract below describes the planned substantive modes. The [implemented API surface](#implemented-api-surface) covers predefined outcomes and the opt-in H3.2 Article 1 response.

HTTP `200` represents a completed assessment, including a determination that there is insufficient evidence. The response is a strict object with all fields below present. Empty arrays and nulls have explicit meanings.

| Field | Type and bounds |
| --- | --- |
| `request_id` | Server-generated UUID for diagnostics. It is not a conversation or retrieval key. |
| `status` | `answered`, `partial`, `clarification_required`, `insufficient_evidence` or `out_of_scope`. |
| `mode` | `generated`, `extractive` or `predefined`. Generated text passed the adapter and validation. Extractive text uses approved passages or a reviewed passage extract. Predefined content uses localized application messages. |
| `language` | Effective response language `en`, `si` or `ta`. Source language is separate. |
| `target_jurisdiction` | Requested or safely resolved jurisdiction, or null if unresolved. For a scope conflict, preserve the explicit request value if it was supplied. |
| `product_context` | Null or `{product_id, revision}` for the authorized context evaluated. No private catalogue or business values are echoed. |
| `retrieval` | `{mode, policy_version}`. Mode is `none`, `semantic`, `lexical` or `hybrid` and reports the channels used in the assessment. The server reports `export-retrieval-v2` for Phase 12.4. The browser also accepts `export-retrieval-v1` responses during local version transitions. The response carries zero similarity or confidence values. |
| `message_code` | Null for `answered`. Required for other statuses as listed below. |
| `claims` | Up to six `{text, citation_ids}` objects. Plain text up to 480 characters each. References are unique within a claim, nonempty, and resolve to provided citations. |
| `next_steps` | Up to three `{text, citation_ids}` objects. Plain text up to 240 characters each. Regulatory guidance requires citations. An empty citation list is reserved for server-owned housekeeping such as confirming an input. |
| `citations` | Up to five unique citation objects, in first-use order. Include only sources used to support content, one entry per selected evidence span. |
| `limitations` | Up to eight unique codes from the list below. |
| `clarification` | Up to three unique clarification codes, chosen by the application and rendered as questions from reviewed locale messages. |
| `model` | Null for extractive and predefined responses. Otherwise `{provider, model_id, revision, configuration_version}` with server-owned public identifiers for the executed model and configuration. Record an immutable local pin and retain artifact hashes internally. A future approved service must disclose snapshot reproducibility limits. |

| Status | Required behavior |
| --- | --- |
| `answered` | `generated` or `extractive`, supported claims and citations present, null `message_code`, empty `clarification`. |
| `partial` | `generated` or `extractive`, at least one supported claim and citation, `PARTIAL_EVIDENCE`, and at least one limitation. Optional clarification for the unresolved part. |
| `clarification_required` | `predefined`, `CLARIFICATION_REQUIRED`, at least one clarification, and empty claims, next steps and citations. |
| `insufficient_evidence` | `predefined`, `INSUFFICIENT_EVIDENCE`, and empty claims, next steps, citations and clarification. |
| `out_of_scope` | `predefined`, `OUT_OF_SCOPE`, and empty claims, next steps, citations and clarification. Official link-only referrals may be presented by the workspace from its reviewed catalogue and are separate from analytical citations. |

Clarification codes are `TARGET_JURISDICTION_REQUIRED`, `CONFIRM_TARGET_JURISDICTION`, `PRODUCT_MATERIAL_REQUIRED`, `PRODUCT_USE_REQUIRED`, `SALES_CONTEXT_REQUIRED`, `PRODUCT_FACTS_CONFLICT`, `PRODUCT_CATEGORY_REQUIRED` and `REGULATION_REFERENCE_REQUIRED`. The last two map directly from existing evidence reasons for missing product category or ambiguous document and article references. Limitation codes are `STORED_EDITION_ONLY`, `COVERAGE_GAP`, `UNRESOLVED_CONFLICT`, `APPLICABILITY_UNCERTAIN`, `SEMANTIC_UNAVAILABLE`, `LEXICAL_UNAVAILABLE`, `GENERATION_FALLBACK` and `EXCERPT_NOT_CLEARED`. Require `STORED_EDITION_ONLY` for answers with citations. For an unavailable component, return a successful result only if the remaining path independently meets the same evidence, rights and language checks. Localized informational scope copy remains visible for all statuses.

## Citation object

| Field | Source and validation |
| --- | --- |
| `id` | Request-local `E1` through `E5`, assigned by the server from selected evidence. The generator may reference these identifiers only. |
| `source_key`, `official_id` | Reviewed registry/catalogue identities, initially `eur-lex` and the two approved act IDs. |
| `document_id`, `version_id`, `chunk_id` | UUIDs from the authorized retrieval result or projection. Only released supporting citations are included. |
| `edition`, `edition_date`, `title`, `language`, `jurisdiction`, `issuing_authority` | Canonical source metadata joined to the pinned edition. `edition_date` is its consolidation date in YYYY-MM-DD, distinct from retrieval time and any legal applicability date. Pilot source language is `en` and jurisdiction `EU`. |
| `section`, `page_number` | Stored reference or null for each. Require at least one usable locator. The server does not synthesize articles, pages or fragments. |
| `source_url`, `attribution`, `license_url` | Canonical edition HTTPS URL, attribution and licence from eligible metadata and the reviewed edition catalogue. Never supplied by a model or user. |
| `retrieval_channels`, `segment` | Nonempty unique subset of `semantic`, `lexical` for the selected evidence. `segment` is the verified nonnegative stored span ordinal for the selected semantic span, or null for a lexical parent excerpt. |
| `excerpt` | Null by default. At most 240 characters of verified source-language text when expressly cleared for this delivery surface and quotation. Its bytes must correspond to the stored normalized passage. Show extraction or segmentation and mark translated explanations as explanations. |

Keep internal fingerprints, raw candidate sets, ranks, full source text and authorization snapshots behind FastAPI. Citation validation independently verifies identifier membership, source rights, edition, locator, relevance and claim support. [Citation and sufficiency design](../architecture/phase-10-rag-architecture.md#citations-and-claim-validation)

## Errors and retry

Use the existing sanitized `{"error":{"code":"…","message":"…","request_id":"…"}}` envelope with optional safe field details drawn from predefined fields. The request ID is a server-generated UUID. Frontend catalogs map stable codes to accessible feedback. Omit raw inputs, authorization diagnostics, provider details and stack traces. Admission precedes field and ownership details.

| HTTP | Code | Handling |
| --- | --- | --- |
| 401 | `AUTH_REQUIRED` | Missing or invalid session. Offer sign-in. Use `WWW-Authenticate: Bearer` at FastAPI. |
| 403 | `FORBIDDEN` | Ineligible session or rejected browser origin. |
| 404 | `RESOURCE_NOT_FOUND` | Missing, foreign or otherwise inaccessible product context. |
| 405 | `METHOD_NOT_ALLOWED` | Only POST accepted. Return `Allow: POST`. |
| 409 | `PROFILE_REQUIRED`, `ONBOARDING_REQUIRED`, `PRODUCT_VERSION_CONFLICT` | Route to the relevant account setup or refresh and explicitly reconfirm product context. Never auto-resubmit against a newer revision. |
| 413 / 415 | `PAYLOAD_TOO_LARGE`, `UNSUPPORTED_MEDIA_TYPE` | Reduce body size or submit supported JSON. |
| 422 | `VALIDATION_ERROR`, `QUERY_TOO_LONG` | Invalid JSON, shape, field, or E5 token bound. Return safe field keys. Use 422 consistently for these application validation failures. |
| 429 | `RATE_LIMITED` | Verified owner's rate or in-flight quota exceeded. Respect `Retry-After` when a reliable interval is available. |
| 503 | `SERVICE_UNAVAILABLE`, `RETRIEVAL_UNAVAILABLE`, `GENERATION_UNAVAILABLE` | Admission, safe capacity, rights verification, retrieval or generation dependency could not complete. Use generation unavailable when a supported answer requires generation and no approved fallback can deliver it. Keep the question for a deliberate retry. A trustworthy empty result is HTTP 200. |

The initial synchronous deadline is 30 seconds end to end. Cancel on disconnect, stop outstanding work, and discard late results. No automatic generation retries. An explicit retry rechecks admission, scope, rights and revision. A clarification is a new full question, with relevant prior facts restated by the owner. [Resource policy](../architecture/phase-10-rag-architecture.md#resource-and-deployment-plan)

## Implemented API surface

Predefined clarification, insufficient evidence and out-of-scope outcomes return `200`. All three have empty `claims`, `citations` and `next_steps` and a null `model`. Other answered or partial decisions map to `503 GENERATION_UNAVAILABLE` unless the exact local Article 1 scope below is eligible. The browser proxy retains the approved error code and status while keeping the FastAPI message and request identifier on the server. The workspace uses the effective locale for predefined results. For generation unavailability it uses the explicitly requested language, or the workspace locale when the request used automatic detection. [Final verification](../architecture/phase-10-final-verification.md)

The opt-in development response is `200` with `mode: local_generation`, `status: answered`, `target_jurisdiction: EU`, `product_context: null` and `model: Qwen3.5-2B-Q4_K_M`. It carries one validated claim with `citation_ids: [E1]` and one server-generated `E1` citation for Article 1 of `02011R1007-20180215`. The citation includes the edition URL, European Union attribution and CC BY 4.0 link. The response language is English, Sinhala or Tamil. The browser marks the result as an unofficial informational adaptation. The route admits ordinary sessions and applies the exact approved source and scope, lexical retrieval and final source and owner checks. [H3.2 evidence](../architecture/hackathon-h3-ai-export-consultant.md#h32--local-inference-and-approved-article-1-scope)

The private `export-generation-draft-v1` and fixture release are outside the HTTP response schema. FastAPI OpenAPI and the browser decoder accept the predefined branch and the narrow local branch. The same localized limitation and error codes support clarification, abstention, cancellation and deliberate retry. [Private contract and delivery checks](../architecture/functional-recovery-r9-consultant-generation.md#private-contract-and-delivery)

## Private consultation history

Successful queries retain the existing response body. For opt-in queries, `X-Consultation-History` reports `saved`, `not_eligible` or `unavailable`. A valid answer can still be displayed when the save is ineligible or cannot be confirmed. A retry with the same key does not add another live row for that owner. The server only persists its own validated response projection.

| FastAPI path | Next.js path | Operation |
| --- | --- | --- |
| `/me/export-consultant/history` | `/api/export-consultant/history` | `GET` returns up to 20 items and a nullable `next_cursor`. Send the cursor as `before` for older entries. The order is creation time descending, then ID descending. |
| `/me/export-consultant/history/{id}` | `/api/export-consultant/history/{id}` | `GET` returns `{item, response}`. An unavailable Article 1 answer uses `response: null`, so the item can still be deleted. |
| `/me/export-consultant/history/{id}` | `/api/export-consultant/history/{id}` | `DELETE` takes no body and returns `204`. The browser proxy requires the configured same origin. |

Each item has `id`, `language`, `status`, `created_at` and `expires_at`. Lists carry neither answer bodies nor citations. Details use the original validated Consultant response shape with no product context. Anonymous requests return `401`. Missing or foreign detail and delete IDs return `404`. Expired detail also returns `404`. All operations use ordinary-session admission and private, no-store responses.

Predefined history stores the display codes and retrieval metadata. The distinct local-only Article 1 grant applies only to the same owner, the approved EN/SI/TA wording and citation, and a 30-day window. The server rebuilds the citation after checking its current source identity, exact edition, digest and permissions. Disable `CEYLON_LOCAL_CONSULTANT_ARTICLE1_HISTORY_ENABLED` and restart to withdraw that purpose from reads and writes. [Database policy and expiry](../architecture/supabase.md#private-consultation-history)

## Illustrative examples

These examples describe the proposed wire format. They use sample identifiers and model metadata and are not live responses or legal determinations.

Request

```json
{
  "question": "What does the stored EU textile edition say about a fibre-composition label on a batik scarf?",
  "response_language": "en",
  "target_jurisdiction": "EU"
}
```

Illustrative generated response

```json
{
  "request_id": "11111111-1111-4111-8111-111111111111",
  "status": "answered",
  "mode": "generated",
  "language": "en",
  "target_jurisdiction": "EU",
  "product_context": null,
  "retrieval": {"mode": "hybrid", "policy_version": "export-retrieval-v2"},
  "message_code": null,
  "claims": [
    {"text": "The stored textile edition describes legibility and accessibility for fibre-composition labels on textile products made available on the market.", "citation_ids": ["E1"]}
  ],
  "next_steps": [
    {"text": "Confirm the scarf's fibre composition before drafting the label.", "citation_ids": []}
  ],
  "citations": [
    {
      "id": "E1",
      "source_key": "eur-lex",
      "official_id": "32011R1007",
      "document_id": "11111111-1111-4111-8111-111111111112",
      "version_id": "11111111-1111-4111-8111-111111111113",
      "chunk_id": "11111111-1111-4111-8111-111111111114",
      "edition": "02011R1007-20180215",
      "edition_date": "2018-02-15",
      "title": "Regulation (EU) No 1007/2011 on textile fibre names and related labelling and marking",
      "language": "en",
      "jurisdiction": "EU",
      "issuing_authority": "European Parliament and Council of the European Union",
      "section": "Article 14",
      "page_number": null,
      "source_url": "https://eur-lex.europa.eu/eli/reg/2011/1007/2018-02-15/eng",
      "attribution": "European Union, EUR-Lex, CC BY 4.0. EU consolidated text extracted and split into passages.",
      "license_url": "https://creativecommons.org/licenses/by/4.0/",
      "retrieval_channels": ["semantic", "lexical"],
      "segment": 0,
      "excerpt": null
    }
  ],
  "limitations": ["STORED_EDITION_ONLY", "EXCERPT_NOT_CLEARED"],
  "clarification": [],
  "model": {"provider": "local", "model_id": "Qwen/Qwen3-1.7B-GGUF", "revision": "illustrative-pin", "configuration_version": "example-v1"}
}
```

Illustrative clarification for a question about labelling with an unresolved destination

```json
{
  "request_id": "22222222-2222-4222-8222-222222222222",
  "status": "clarification_required",
  "mode": "predefined",
  "language": "si",
  "target_jurisdiction": null,
  "product_context": null,
  "retrieval": {"mode": "none", "policy_version": "export-retrieval-v2"},
  "message_code": "CLARIFICATION_REQUIRED",
  "claims": [],
  "next_steps": [],
  "citations": [],
  "limitations": [],
  "clarification": ["TARGET_JURISDICTION_REQUIRED"],
  "model": null
}
```

Illustrative HTTP 503 response

```json
{
  "error": {
    "code": "RETRIEVAL_UNAVAILABLE",
    "message": "Evidence retrieval is temporarily unavailable.",
    "request_id": "33333333-3333-4333-8333-333333333333"
  }
}
```
