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
## H4.3 public artisan discovery and source verification

**FULL PASS for the local H4.3 milestone.**

The landing navigation leads anonymous visitors to `/artisans`. Cards use the approved business name, bounded introduction, current cover image, craft labels and up to three approved product names. Search matches the published name or existing taxonomy. Category and craft filters use the existing English, Sinhala and Tamil labels. Pages contain at most 12 businesses, sorted by case-insensitive name and slug. Detail links open the existing showcase, where publication-approved contact and social links remain available. [Discovery API](../api/product-portfolio-contract.md#public-artisan-discovery)

After publishing, an owner can explicitly list that edition. Direct-link publication remains available with the directory turned off. Each replacement edition starts opted out. Consent affects only the current edition and uses the same owner, transaction lock and revision as publication. Withdrawing an edition or revoking it because a published source was removed also removes the directory card and its authorized image delivery. The directory never projects contact fields or private owner records.

The forward migration `20261215180000_add_portfolio_discovery.sql` defaulted existing editions to directory opt-out. The isolated PostgreSQL schema-clone probe covered required grants, foreign-owner RLS, explicit opt-in and withdrawal. The H4.2 contact-withdrawal SQL also passed there. With separate owner approval, only this migration was applied to the loopback database, increasing the ledger from 16 to 17 entries. The local rollback-only discovery probe passed. Hosted deployment and native-language review remain pending.

### Source and integration status

| Source | Classification and observed status |
| --- | --- |
| World Bank World Development Indicators | Authorized external API ingestion exists. H4.3 used retained real-world data. Capture on 8 December 2026 reports provider update 11 November 2026. Three indicators, six economies and five reporting years produced 90 rows. All 90 matched the hash-verified Bronze and Silver artifacts and the local persisted records, including provenance and one null value. |
| Fictional textile cohort | Synthetic dataset. Local PostgreSQL contained 300 listings and 900 synthetic observations, with zero observed commercial rows. The market UI labels the fictional demonstration and keeps it separate from observed trade and commercial scopes. Pricing calculations retain their existing illustrative or estimated basis. |
| EUR-Lex | Downloaded regulatory corpus, with two retained document versions in the local registry. H3 and H4.1 permissions still govern the narrow reviewed Article 1 paths. The directory does not access this corpus. |
| Access2Markets, Sri Lanka Customs, EDB and Department of Commerce | Official link-only resources. Existing document review gates remain in effect. |
| Etsy and eBay | Inactive commercial integrations. Both restricted operator checks denied collection. |
| UN Comtrade and CBSL | Deferred. No new integration or approval was introduced. |
| Supabase | Local persistence and Auth, Storage, provenance and restricted read roles. H4.3 introduced no hosted access or dataset refresh. |

The market trade panel identifies retained World Bank data and shows retrieval dates and missing values. It keeps its existing product-specific and availability limitations. The retained data check made zero external API requests and did not write evidence rows. The hosted OpenAI and Gemini adapters remained inactive. [Existing source assessment](phase-07-source-assessment.md) · [Market contract](../api/market-intelligence-contract.md)

### Operator demonstration

Run from `backend/` with the existing restricted operator configuration. These commands inspect the registry, preview capture scope without HTTP, and validate the retained bundle without writing data. The marketplace commands should exit 3 with an authorization denial.

```powershell
.\.venv314\Scripts\python.exe -B -m scripts.ingest_evidence source world-bank-wdi
.\.venv314\Scripts\python.exe -B -m scripts.ingest_evidence world-bank --dry-run
.\.venv314\Scripts\python.exe -B -m scripts.etl_evidence quality b7113e24-025c-438f-af36-3ed996f2dead
.\.venv314\Scripts\python.exe -B -m scripts.ingest_evidence synthetic --dry-run
.\.venv314\Scripts\python.exe -B -m scripts.ingest_evidence marketplace etsy
.\.venv314\Scripts\python.exe -B -m scripts.ingest_evidence marketplace ebay
```

The quality, ingestion and market regression tests exercise validation, rejected or quarantined input, duplicate/replay prevention, failure handling and observed versus synthetic separation. The retained local verification compared the payloads, transformation and persisted data without refreshing the datasets.

### Verification

- 360 focused backend tests and 19 frontend unit/component tests passed. Ruff lint and format, frontend lint, TypeScript and the production build passed.
- Six controlled Chromium tests passed. They covered English discovery, Sinhala and Tamil labels on a mobile viewport, search, pagination, filters, malformed payloads, approved and withdrawn showcase contact, and retained trade provenance with a missing observation.
- Local verification confirmed that the exact application query executes under the restricted publication reader. The first live attempt used the authenticated-response helper, which requires `private, no-store`, for an anonymous directory response. The live directory delivered the documented `Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow`, and `X-Content-Type-Options: nosniff`. The verifier now requires all three public headers and continues to use the existing private helper for protected responses. The focused directory and publication run passed 23 tests.
- The retained Chromium verifier scopes the Artisans link to primary navigation and waits for a successful owner withdrawal with a null publication before checking anonymous delivery. These are verifier changes.
- The live two-artisan Chromium run exited 0 using local Auth, PostgreSQL, Storage and the restricted publication reader. Private and direct-link-only editions were absent from discovery. Owner opt-in and category and craft filters exposed the approved card. The anonymous showcase and approved WebP returned 200, and the approved contacts rendered while the sign-in email stayed private. The second artisan had an independent draft. Anonymous discovery writes returned 401, a supplied foreign portfolio identifier was rejected with 422, and foreign product selection returned 404.
- Opt-out removed the card and left the direct showcase and WebP available. After re-enabling discovery, explicit withdrawal removed the card and returned 404 for both the showcase and the previously public image. The fixture image and both disposable accounts were removed. The sanitized live evidence is `backend/test-results/h4/h43-local.json`. This run made zero inference and paid API requests.

Start the backend using the H1 hidden-prompt procedure. Leave port 3000 free for the retained verifier, then run it from `backend/`. It writes sanitized results to the ignored `backend/test-results/h4/h43-local.json`.

```powershell
$env:DOCKER_HOST = 'npipe:////./pipe/docker_engine'
Remove-Item Env:DOCKER_CONTEXT -ErrorAction SilentlyContinue
.\.venv314\Scripts\python.exe -B -c "import runpy; runpy.run_path('test-results/h4/verify-h43-local.py', run_name='__main__')"
```
