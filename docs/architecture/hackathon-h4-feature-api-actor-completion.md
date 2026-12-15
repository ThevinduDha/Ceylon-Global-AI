# H4 · Feature, API and actor completion

Issue #42 · `feature/hackathon-feature-api-actor-completion` · baseline `d70b8fb`

## H4.0 audit

The merged H1–H3 baseline supports the local artisan workflow and link-only public portfolio. The MVP gaps identified for H4 were consultation history, portfolio drafting, public contact and social fields, and opt-in public discovery. The data operator can use the existing restricted CLI. WDI remains authorized aggregate context. The fictional cohort supports the demo, and observed commercial listings and broader legal findings remain gated.

## H4.1 secure consultation history

**PASS for the local hackathon workflow.** The controlled-draft browser journey exercised genuine loopback authentication, persistence, redisplay and deletion. API spend was USD 0.

The owner can select **Save this consultation** for a single submission. The control starts unchecked and resets after submission. History opens from the protected Consultant workspace. The list shows result category, date and original language. Opening a saved result uses the existing localized result and citation presentation. Owners can confirm deletion even when the evidence has been withheld.

One forward migration adds owner-scoped RLS, restricted grants, per-owner duplicate prevention, creation and expiry timestamps, and an index for recent results. Opted-in queries save after the existing Consultant checks. The browser and backend preserve the H3 response body and signal the save outcome separately. No raw questions, prompts, source chunks, private product context or citation URLs are stored. [API contract](../api/export-consultant-contract.md#private-consultation-history) · [Database policy](supabase.md#private-consultation-history)

On 15 December 2026 the owner separately approved H4.1 local-only retention for up to 30 days and owner-only redisplay of the approved English, Sinhala and Tamil Article 1 wording and citation for consolidation `02011R1007-20180215`, digest `3085bbdcd635a85fbfa6c36bd3919e2db1d91cc62fcd798c0a85477a15a262af`. The grant is recorded as `h4.1-article1-local-owner-v1`. It requires European Union attribution, CC BY 4.0, and the unofficial-adaptation notice. The extra `CEYLON_LOCAL_CONSULTANT_ARTICLE1_HISTORY_ENABLED=true` setting is required for this scope. Expired or withdrawn inputs and scope mismatches withhold both the claim and citation. [H3 source scope](hackathon-h3-ai-export-consultant.md#h32--local-inference-and-approved-article-1-scope)

The owner also approved applying only the H4.1 migration to the existing loopback Supabase database after isolated policy verification. The version advanced from 14 applied entries to 15. The previously pending commercial-projection and regulatory-grant migrations were left pending. The SQL policy probe passed on both the disposable and local databases, with fixture transactions rolled back.

### Verification

- 330 focused backend tests passed, including opt-in, fabricated claims and citations, purpose-specific permission, exact source and claim identity, and existing Consultant and ordinary-session regressions. Ruff lint and formatting passed. The backend retained its existing Starlette TestClient deprecation warning.
- 41 focused Consultant Vitest cases and six controlled Chromium cases passed. The focused browser suite uses the real Next.js proxy. It verifies opt-in and reload, localized citations, withholding and deletion, and the existing EN/SI/TA generated-response and failure paths. Frontend lint, TypeScript and Git whitespace checks passed.
- With two disposable ordinary artisan accounts, the actual local Auth, FastAPI, Next.js and PostgreSQL path left history empty with saving off, saved with opt-in, and reopened the Tamil result and exact Article 1 citation after reload. The second owner saw an empty list and received 404 on the first owner's detail and deletion attempts. Direct local checks also verified anonymous 401, one row from duplicate submissions, forged fields rejected with 422, expired detail 404 and owner deletion 204 followed by detail 404. The controlled browser exited 0 and disposable accounts were removed. The ignored evidence is `backend/test-results/h4/h41-local.json`. This used a controlled draft and live evidence checks. H2 and H3 genuine inference were not repeated.

### Operating limits

The 30-day delivery cutoff applies even if the operator has not run physical cleanup. Saves purge that owner's expired rows. Use the checked-in expiry SQL for inactive accounts, since this local database has no configured expiry scheduler. After verification the local history table contained zero rows. Redisplaying approved history needs the local restricted evidence reader. A reader outage or permissions failure withholds the answer while leaving metadata and deletion available. Broader regulatory guidance, production deployment and hosted inference require separate qualification.

## H4.2 portfolio descriptions and business information

The owner explicitly selects and confirms craft, and optionally a product category and material. The protected portfolio editor requests a local draft in English, Sinhala or Tamil, then lets the owner adopt it into the editable introduction. Saving and publishing remain separate actions. No business free text, contact data, user identity, regulatory material or product records enter the worker input. Core generation is controlled by `CEYLON_LOCAL_PORTFOLIO_DESCRIPTION_ENABLED=true`.

The existing pinned **Qwen3.5-2B Q4_K_M** GGUF at revision `7d26695454df6de5fbcce2e58681e62dae06ce43` and **llama.cpp b13146** generated the following fictional runs offline. The server constrains each output to fact-specific phrasing and sentence ordering. It releases the native model output only after checking the language and complete wording. Manual introduction editing is available when the worker is unavailable. The existing 4 GiB admission threshold, deadline, worker cleanup and shared H2/H3 inference gates apply. [H3 runtime pins](hackathon-h3-ai-export-consultant.md#h32--local-inference-and-approved-article-1-scope)

| Language | Genuine offline result | Wall time | Peak worker | RAM before request |
| --- | --- | ---: | ---: | ---: |
| English | Passed. Batik textiles, accessories and cotton | 7.26 s | 1,998 MiB | 4.51 GiB |
| Sinhala | Passed. Same confirmed facts | 8.55 s | 2,000 MiB | 4.38 GiB |
| Tamil | Passed. Same confirmed facts | 6.46 s | 2,000 MiB | 4.49 GiB |

A portfolio owner may save a business email, website, Facebook page and Instagram profile. The contact fields remain private until the owner approves the preview. Contact removal or replacement revokes the published edition in the same transaction. The public serializer only reads the approved edition. Authentication email and consultation history stay outside the contact schema. [Portfolio API](../api/product-portfolio-contract.md#portfolio-descriptions-and-contact) · [Database policy](supabase.md#portfolio-contact-and-withdrawal)

With owner approval, `20261215160000` was the only migration applied to the loopback database. Its isolated PostgreSQL and local rollback probes passed. The original unpublished or published data and the previously pending migrations were left as they were.

### Controlled regressions

The focused backend run passed 310 tests across portfolio drafting, publication, authentication, Consultant and Studio, and consultation history. The existing Starlette TestClient deprecation warning remains. Fifteen focused frontend tests passed. A controlled Chromium run through the real Next.js public route covered legacy editions, approved contact links, rejection of a spoofed social domain and withdrawal. It used a fixture upstream. The genuine inference measurements above came from the pinned local worker. Ruff lint and formatting, frontend lint, TypeScript and Git whitespace checks passed.

### Live owner and publication checks

A disposable two-artisan API check used the actual loopback Auth, PostgreSQL and Storage services. The first owner saved and edited the retained English draft, added public contact details, and explicitly approved publication. Unpublished fields stayed outside the projection. The approved snapshot contained the edited introduction and exact contact and social links. The second artisan's foreign approval returned 409, and the foreign product selection returned 404. Removal of contact fields withdrew the projection. The test image and disposable accounts were removed. The ignored evidence is `backend/test-results/h4/h42-owner.json`.

**FULL PASS for the local H4.2 milestone.** The first live Chromium attempt reached the anonymous published showcase and checked the approved introduction and contact links. It stopped at the image probe with `apiRequestContext.get: Invalid URL`. The showcase correctly rendered a relative same-origin image URL. The standalone Playwright request client required an absolute URL. The ignored verifier now resolves the image URL against the showcase and uses the same URL for both publication and withdrawal checks. No application change was required.

The corrected live run used two new ordinary artisan accounts, the running loopback backend and its restricted publication reader, actual Supabase services, and the local Next.js server. The backend returned 200 for health, 404 for an unknown valid public slug, and 401 for an anonymous private portfolio request. Chromium returned 404 before publication and after a private save. After explicit approval it returned 200 for the showcase and its WebP and verified the edited introduction, business email, website, Facebook and Instagram links. The account sign-in email stayed private, and the second artisan saw empty introduction and contact fields on their own draft. Removing the published email revoked the edition. Both the showcase and the previously published WebP returned 404. Browser exit was 0. The fixture image and both disposable accounts were removed. The ignored evidence is `backend/test-results/h4/h42-local.json`.

The live publication run reused the retained genuine English draft and edited it in Chromium, with no new inference request. The genuine English, Sinhala and Tamil generation evidence comes from the offline runs above. Hosted deployment and production multilingual quality evaluation remain outside the verified local scope.

For a live local showcase, start the established H1 publication backend with the existing reader credential and set `CEYLON_LOCAL_PORTFOLIO_DESCRIPTION_ENABLED=true` in that backend terminal. Keep the publication credential and signing key server-side. An unknown valid slug returning 404 verifies the reader can reach the publication store. Use a disposable owner and leave the vision worker idle if requesting a local description. [H1 loopback startup](hackathon-h1-environment-integration.md)
