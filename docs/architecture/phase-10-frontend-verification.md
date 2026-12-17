# Step 10.6 Export Consultant frontend verification

**11 December 2026, Asia/Colombo.** Implemented for technical review. Step 10.7 remains pending.

## Workspace and API

The protected `/export-consultant` page uses the Artisan Atelier workspace shell, Consultant navigation entry and a link from current product details. The product picker searches the existing owner-scoped catalogue. The server projects the product name, category, ID and revision for the selected context. An archived or inaccessible product is unavailable. A revision conflict keeps the draft and requires a separately loaded revision and explicit confirmation before submitting again.

The composer counts up to 2,000 Unicode code points, preserves Sinhala and Tamil composition, and requires an explicit submission. Suggested questions fill the editor. Response language defaults to API detection, with explicit English, Sinhala and Tamil options. The jurisdiction selector offers an unset value, EU, Sri Lanka, the United Kingdom and the United States. The pilot covers EU-level questions. Product, jurisdiction and language changes abort obsolete work. The workspace holds consultation state in component memory and drops late responses after cancel, replacement or unmount.

`POST /api/export-consultant/query` uses the established exact local origin, ordinary-session admission and the admitted server bearer. Both consultant routes use the existing local session refresh middleware. The proxy forwards at most 16 KiB of UTF-8 JSON to the fixed loopback `/me/export-consultant/query` operation, with no cache, redirects or automatic retries. FastAPI retains authorization, revision and delivery control. The proxy passes cancellation to the upstream fetch and bounds response decoding. Other methods receive 405. Validated error codes pass through with their known status, and upstream prose stays server-side. Unrecognized responses use a sanitized frontend error. [Protected API contract](../api/export-consultant-contract.md)

The result distinguishes empty, invalid, pending and cancelled states, clarification, insufficient evidence, out of scope, generation unavailable, retrieval and service failures, expired and ineligible sessions, profile and onboarding requirements, product access and revision conflicts, rate limits, network errors and malformed responses. A predefined response must carry empty claims, citations and next steps. The interface displays localized application copy and coverage descriptions. It uses the backend effective locale for predefined results. Sinhala and Tamil copy is provisional pending native-speaker review.

## Verification

- **Frontend automation.** The focused Vitest run passed 37 tests. The full frontend suite passed 247 tests in 29 files, including locale and ICU placeholder parity. ESLint, TypeScript and the production build passed. The existing Chromium workspace suite passed seven tests. The first full Vitest run found shared locale labels and identical character-count copy. The locale catalogs now pass the existing translation checks.
- **Controlled Chromium.** Four consultant workflows passed with synthetic signed sessions and controlled service responses. They covered protected navigation, product selection and reconfirmation, question validation, composition, explicit submission, result states, retry, cancellation, late replies, locale and theme. The browser run caught a missing feature message provider and a validation locator that also matched the Next.js route announcer. Both were corrected before the passing run.
- **Live FastAPI.** The frontend schemas validated eight real loopback HTTP envelopes. Unmodified admission rejected anonymous and malformed bearer requests. Controlled retained-owner identities then exercised the real owner-scoped database and restricted reader. Tamil clarification, Sinhala lexical insufficiency and English out of scope returned 200. Cross-owner access returned 404, stale revision returned 409, and a Sinhala answerable decision returned 503 `GENERATION_UNAVAILABLE`. Fresh genuine password sign-in and the resulting browser-to-FastAPI journey remain pending.
- **Resources.** Docker and the local Supabase services remained running. During frontend verification, available physical memory was 2.036 GiB out of 15.709 GiB in a spot measurement. The loopback harness had generation disabled and no E5 worker. Genuine hybrid retrieval and combined-stack inference feasibility remain unverified.
- **Preservation.** The existing read-only audit matched 107/107 historical entries, 14 supplemental comparisons and 54 Storage files. The retrieval and evidence digests were `1b1eb6f8f5b4a777a67f457ba4887242258accd155ec5683734d64d679134ae2` and `8666ee3d8dbe477584081fe052041b802036f3ce3d09d07d62afa68ec67d07da`. All four frozen evaluation fixtures checked matched Git after line-ending normalization. The 14 migrations and backend source are preserved. [Step 10.5 verification](phase-10-api-security-verification.md)
- **Git.** The clean starting branch was `feature/multilingual-rag` at `25ad1861509586247abfe97f123eabf3f106a137`, parent `e542a1301fc7c6e1e3bf3ed93b3e815199067e5f`. The final local, remote-tracking and live feature, `develop` and `main` refs matched their starting values. All 13 live branch heads matched tracking refs. The index remained empty.

## Visual inspection

Six screenshots were captured and inspected in the ignored `frontend/tests/products/test-results/export-consultant/` directory.

| Width | Screenshots | Observations |
| --- | --- | --- |
| 1440 px | Desktop initial, clarification and generation unavailable | Active navigation, aligned Atelier panels and visible keyboard focus. The submitted question, clarification prompt and generation-unavailable status have distinct visual roles. |
| 768 px | Sinhala dark theme | Two columns kept the editor and context visible together. Long headings and prompts wrapped. The automatic-language label was shortened after the first captures to fit the select. |
| 375 px | English mobile and Tamil system theme | The stacked layout kept labelled controls and the full Tamil text readable. The Tamil result was rendered in Tamil, and the system theme resolved to light. |

Chromium checked horizontal fit at all three widths, keyboard submission and focus, composer validation, and reduced motion. The screenshot review covered typography, spacing, alignment, contrast, clipping and mobile usability. Independent design, accessibility and native-language review remain pending.

Substantive generation and citation delivery remain gated. Both EUR-Lex editions remain `review_required` for generation and substantive delivery. Step 10.7 carries the genuine authenticated journey and independent multilingual evaluation forward under the existing release requirements. [Phase 10 release gates](phase-10-rag-architecture.md#evaluation-and-release-gates)
