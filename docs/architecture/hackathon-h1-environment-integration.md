# H1 · Hackathon environment and functional integration

14 December 2026, Asia/Colombo · Branch feature/hackathon-environment-integration · Baseline f1aef42f760f9c3e7f671e8edf966deaed83268a

**H1 verdict: PASS for the local hackathon demonstration. Local commit readiness: PASS.** The genuine local journey reached the owner-only preview, published the approved fictional portfolio, and withdrew it after verifying anonymous delivery and private data exclusion.

The branch and its local upstream reference matched the PR #35 merge, with zero commits ahead or behind. The owner supplied the post-merge CI #54 result. The resumed working tree contained the 13-line roadmap update and this report's startup draft. The original actors are the artisan business owner, the anonymous portfolio visitor and the internal ingestion operator. [Roadmap](development-roadmap.md#h1h6-hackathon-completion-sprint) · [R2 integration](functional-recovery-r2-core-integration.md) · [R9 fixture-only boundary](functional-recovery-r9-consultant-generation.md)

## Environment and startup

Use the existing Windows checkout, Node 22.18.0, npm 10.9.3 and the backend CPython 3.14.11 virtual environment. The initial H1 session used process-only Auth and Storage bootstrap. The resumed session reused both app processes, the Supabase gateway, PostgreSQL and Mailpit on loopback. The frontend, FastAPI, Auth, Storage and Mailpit health requests returned 200. A fresh ordinary login and restricted database reads confirmed connectivity beyond the health checks. The retained apps and Supabase were left available for the demonstration.

1. Check the loopback listeners with `netstat -ano -p tcp` and use the health URLs below. Reuse healthy services. If the established Supabase stack is stopped, follow the approved runbook with the existing database volume and private bucket. Confirm the local migration ledger is current before starting if migrations might be pending. Preserve Mailpit separately if the stack needs to stop. Use free ports 3000 and 8000 only for app processes you need to start. [Local Supabase runbook](../deployment/local-supabase-development.md#start-and-stop)
2. From the repository root, use separate backend and frontend PowerShell terminals. In each terminal, read the verified local gateway key into a variable without displaying it. The helper verifies the Docker project and checkout before accessing the loopback key.

~~~~powershell
$env:DOCKER_HOST = 'npipe:////./pipe/docker_engine'
Remove-Item Env:DOCKER_CONTEXT -ErrorAction SilentlyContinue
Push-Location backend
try {
    $h1LocalKey = & .\.venv314\Scripts\python.exe -B -c "from scripts.smoke_local_supabase_auth import read_cli_key; print(read_cli_key())"
    if ($LASTEXITCODE -ne 0 -or $h1LocalKey -cnotmatch '^sb_publishable_[A-Za-z0-9_-]+$') {
        throw 'The approved loopback Supabase publishable key could not be verified.'
    }
} finally {
    Pop-Location
}
~~~~

3. Set `CEYLON_PUBLICATION_SIGNING_KEY` in the backend terminal before starting the API. The following command generates it in memory with the PowerShell-compatible instance API. A fresh signing key invalidates pending preview approvals. [Publication credential procedure](../deployment/local-supabase-development.md#step-66-public-showcase)

~~~~powershell
$h1SigningBytes = New-Object byte[] 32
$h1SigningRng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try {
    $h1SigningRng.GetBytes($h1SigningBytes)
    $env:CEYLON_PUBLICATION_SIGNING_KEY = [Convert]::ToBase64String($h1SigningBytes)
} finally {
    $h1SigningRng.Dispose()
    [Array]::Clear($h1SigningBytes, 0, $h1SigningBytes.Length)
}
~~~~

For public delivery, the owner supplies the existing `CEYLON_PUBLICATION_DB_PASSWORD` for `cgai_publication_login` from approved credential storage. Enter it through a hidden prompt in the backend terminal before startup. Reprovisioning uses the runbook's hidden `\password cgai_publication_login` command on the verified local database, with separate owner approval. Keep both publication settings and the Storage credential out of browser settings, command history and saved environment files. When the reader password is unavailable, end the demonstration at private preview.

~~~~powershell
$h1PublicationPassword = Read-Host 'Existing local publication reader password' -AsSecureString
$env:CEYLON_PUBLICATION_DB_PASSWORD = [System.Net.NetworkCredential]::new('', $h1PublicationPassword).Password
Remove-Variable h1PublicationPassword
~~~~

In the same PowerShell terminal, confirm both process settings before launching the backend. The check reports only success or failure.

~~~~powershell
if ([string]::IsNullOrWhiteSpace($env:CEYLON_PUBLICATION_DB_PASSWORD)) {
    throw 'The local publication reader password is missing.'
}
if ([System.Text.Encoding]::UTF8.GetByteCount([string]$env:CEYLON_PUBLICATION_SIGNING_KEY) -lt 32) {
    throw 'The publication signing key is missing or too short.'
}
~~~~

4. Start FastAPI in the backend terminal. The existing ignored files `backend/.env`, `backend/.env.market` and `backend/.env.retrieval` supply `CEYLON_PROFILE_DB_PASSWORD`, `CEYLON_MARKET_DB_PASSWORD` and `CEYLON_RETRIEVAL_DB_PASSWORD`, respectively. `CEYLON_EVIDENCE_DB_PASSWORD` in `backend/.env.ingestion` belongs to the separate operator CLI. The Storage-enabled runner obtains `CEYLON_LOCAL_PRODUCT_STORAGE_SECRET` through the checkout-verified helper and injects it into the API settings.

~~~~powershell
$env:CEYLON_ENVIRONMENT = 'development'
$env:CEYLON_LOCAL_AUTH = 'true'
$env:CEYLON_LOCAL_SUPABASE_URL = 'http://127.0.0.1:54321'
$env:CEYLON_LOCAL_SUPABASE_PUBLISHABLE_KEY = $h1LocalKey
$env:CEYLON_CORS_ALLOWED_ORIGINS = '["http://localhost:3000"]'
$env:CEYLON_LOCAL_VISION_ENABLED = 'false'
$env:CEYLON_EXPORT_RESPONSE_PROVIDER = 'deterministic'
Set-Location backend
.\.venv314\Scripts\python.exe -B -m scripts.run_local_api --product-storage
~~~~

5. In the frontend terminal, start Next.js in development mode. Use localhost as the browser origin. The configured browser origin and the backend CORS origin must agree.

~~~~powershell
$env:NODE_ENV = 'development'
$env:NEXT_TELEMETRY_DISABLED = '1'
$env:NEXT_PUBLIC_CEYLON_LOCAL_AUTH = '1'
$env:NEXT_PUBLIC_LOCAL_SUPABASE_URL = 'http://127.0.0.1:54321'
$env:NEXT_PUBLIC_LOCAL_SUPABASE_PUBLISHABLE_KEY = $h1LocalKey
$env:CEYLON_API_ORIGIN = 'http://127.0.0.1:8000'
Set-Location frontend
npm.cmd run dev -- --hostname 127.0.0.1 --port 3000
~~~~

| Service | URL or check |
| --- | --- |
| Next.js | http://localhost:3000/login |
| FastAPI | http://127.0.0.1:8000/health returns 200. Anonymous GET /me returns 401. |
| Supabase | http://127.0.0.1:54321/auth/v1/health and http://127.0.0.1:54321/storage/v1/status |
| PostgreSQL | 127.0.0.1:54322. Application reads run through the configured restricted logins. |
| Mailpit | http://127.0.0.1:54324. Read only the message addressed to the new fictional account. |

To rehearse with the retained product, look up the first fictional owner's address in the ignored H1 evidence file, use `/forgot-password` and `/reset-password` with Mailpit, then sign in through `/login` and search Products for `Indigo Tide`. Follow Market Intelligence, Export Readiness, and the saved draft at `/portfolio`. For a fresh registration walkthrough, open `/register` with a disposable `@example.test` address and a strong password. Confirm through Mailpit, sign in, save the display profile and complete onboarding. Use a dedicated fictional batik product and an approved fictional image. Use a second isolated browser profile and a second disposable owner for denial tests. Keep login material and OTPs out of screenshots, transcripts and Git.

If Docker inspection reports access denied, use an approved Windows terminal with access to the Docker engine. The resumed sandbox could not inspect the Docker pipe. The existing loopback services remained reachable. If business or product access returns unavailable, check development flags, the exact gateway and frontend origins, the restricted profile password, and whether the backend used the Storage-enabled runner. If a product mutation conflicts, reload its current revision and review pending edits before retrying. If a publication link cannot load, verify the publication reader separately. Keep a working private preview available for the demo.

Stop the two app terminals with Ctrl+C and wait for their listeners to close before restarting. Keep Supabase running for short interruptions. Follow the runbook if stopping the local stack is required. Close the process-only secret-bearing terminals after the demo.

## Local acceptance matrix

The journey used the retained fictional **H1 Indigo Tide Batik Scarf** in the fictional **H1 Fictional Indigo Loom Studio**. The original browser evidence is in the ignored `backend/test-results/h1/evidence.json`, alongside resumed assertions and local harnesses. The earlier attempt stopped after profile setup and is kept separately as `evidence-attempt1.json`. The resumed run recovered the original owner's password through Mailpit and continued with the existing product, revision and WebP. A second fictional owner was enrolled in a separate browser context for authorization tests.

| Journey step | Result | Evidence |
| --- | --- | --- |
| Registration and email verification | PASS | Retained browser evidence for the original owner, including an OTP session denied admission. Fresh second-owner signup and verification used the same local Auth and Mailpit. |
| Login, owner profile and business onboarding | PASS | Retained ordinary password login, saved display profile and completed onboarding. Fresh login after recovery reopened the existing owner dashboard. A second owner completed the same flow independently. |
| Dashboard and session | PASS | The dashboard and completed business survived reload. Original owner logout and the second owner's logout returned protected navigation to login. The retained evidence establishes reload persistence. It does not establish token renewal after expiry. |
| Password recovery | PASS | Fresh Mailpit recovery and ordinary password login for the original owner. |
| Product creation and management | PASS | Retained draft creation, edit, HTTP 409 stale-write denial, activation, archive, restore and reactivation. Fresh catalogue search and detail navigation reopened the same active product at revision 7. |
| Image upload and retrieval | PASS | Retained upload. Fresh owner retrieval returned the 271,286-byte WebP with `private, no-store`. Anonymous reads were denied with 401. |
| Market Intelligence | PASS | Fresh product handoff, Germany and US destination checks, attributed WDI tables, explicit observed empty state and labeled fictional comparisons. |
| Pricing and break-even | PASS | Fresh browser calculation from explicit EUR inputs yielded EUR 44.45 break-even and EUR 55.56 target price. |
| Export Readiness | PASS | Fresh Market-to-Readiness handoff and Germany assessment from saved catalogue and onboarding answers. The provisional result reproduced after reload and resubmission. |
| Portfolio draft and private preview | PASS | Fresh selection, cover, draft revision 2 and rendered owner preview. The preview survived reload. An anonymous browser landed on login, and the second owner saw their own empty portfolio. |
| Approval and publication | PASS | H1.1 signed in to the retained fictional account, reviewed the exact saved draft, confirmed publication and copied the public link. |
| Anonymous approved showcase and media | PASS | The showcase, public API and WebP each returned HTTP 200 in the H1.1 anonymous context. The WebP matched the owner's approved image byte for byte. The public JSON matched the field allowlist. |
| Withdrawal and post-withdrawal denial | PASS | The owner confirmed withdrawal. Reloading the showcase and fetching the API and prior public image URL each returned 404 with `no-store`. The owner still received HTTP 200 for the private image. |
| English, Sinhala and Tamil | PASS | Fresh protected browser checks at 390 CSS pixels with locale switch, reload, localized navigation, labels and validation, and document-width checks. |
| Product Studio, Export Consultant and regulatory boundaries | PASS | Studio and Consultant displayed their expected unavailable states. Readiness withheld regulatory findings. Genuine inference and regulatory activation were out of H1 scope. |

## Actor boundaries and evidence

- **Artisan owner.** The second verified artisan received HTTP 404 for the first owner's product, image, Market Intelligence availability and readiness availability, and for attempts to edit the product or remove the image. The owner's revision and image remained available. Anonymous `/me`, Consultant and product mutation calls returned 401. FastAPI allowed the designated localhost browser origin and denied an unlisted origin. The exercised private JSON responses used `no-store`, and the portfolio preview omitted the production cost and internal Storage identifiers. The streamed anonymous preview response contained no draft title and redirected the browser to login. API responses and harness output were checked within this scope. A historical server-log scan was unavailable because the retained launcher discarded its output.
- **Anonymous visitor.** The protected preview required a session. The approved edition and image were accessible in a clean browser. The public response followed the allowlist, and the showcase and its asset became unavailable after withdrawal. The private preview used the existing owner image route.
- **Internal operator.** The separate `cgai_ingestion_login` connected and lacked direct `SELECT` on products and portfolios. World Bank dry-run reported zero external requests. Retained World Bank and fictional market artifact integrity checks passed. Etsy and eBay each reported an authorization denial. No ingestion or data reload ran.

## Market Intelligence and pricing

The restricted trade reader returned 90 observations across six economies for 2021–2025. Every key and value matched the hash-verified retained World Bank payloads, including 89 numeric values and the missing US 2025 trade share. The live UI/API returned 15 rows each for Germany and the United States with World Bank attribution. Those rows cover goods imports, goods exports and trade as a share of GDP. They describe economy-level context.

Observed Germany showed zero eligible commercial comparables. The restricted market projection contained 300 fictional listings and 900 observations, all in `synthetic_demo`. After changing mode explicitly, Germany's batik scarf query returned 10 displayed matches from 18 eligible fictional listings. Germany–UK insights returned eight signals with a partial result. Assortment, attribute and sparse coverage signals describe the fictional cohort. Catalogue review signals identified missing owner facts and price positioning remained unavailable. The fictional-mode notice remained visible during comparison. Holding the browser request exposed the loading state, and interrupting it exposed the error and retry. Retry used a real local response and restored the tables.

The owner cost scenario used EUR 40 per item, a 10% fee, a 25% markup and four other cost components explicitly marked inapplicable. Using the pre-tax per-item basis, `40 / 0.90` rounded up to EUR 44.45, and `40 × 1.25 / 0.90` rounded up to EUR 55.56. The response attributed both values to owner inputs. [Market contract](../api/market-intelligence-contract.md) · [Evidence scope](phase-12-market-intelligence-integration.md)

## Export Readiness

The implemented assessment form takes a product and destination and evaluates 18 criteria from saved business and product answers. The Market Intelligence action suggested Germany, preserved the product ID and opened the readiness form. Its provisional readiness score and evidence coverage were both 90%, with 90 of 100 weighted points resolved and met. Actions called for item measurements, inventory documentation, a packing plan and independent market verification. The market section showed the regulatory assessment withheld, with zero requirement findings. Refresh retained the selected product via its route, cleared the current result and required resubmission. Resubmission returned the same score, coverage and revisions. The result is computed for the current snapshot and has no saved questionnaire or assessment history. [Readiness contract](../api/export-readiness-contract.md)

## Portfolio and publication configuration

The owner saved one active product with its selected image and cover, then reopened the saved preview with the image loaded. Initially, the retained backend had a process-only `CEYLON_PUBLICATION_SIGNING_KEY` and lacked `CEYLON_PUBLICATION_DB_PASSWORD`, and the valid-slug public probe returned HTTP 503. In H1.1 the owner configured the existing password through the hidden PowerShell procedure and started a fresh FastAPI process. Use a fresh preview after a signing-key change, approve the selected fictional edition, check the copied link and media in a clean browser, then withdraw the edition and confirm that the showcase and previous image URL both become unavailable.

For a read-only check after backend startup, request `/public/portfolios/artisan-0000000000000000` directly on loopback FastAPI. A 404 for this unused, valid-format slug establishes that the restricted reader reached the publication lookup. A 503 means delivery is still unavailable. The complete acceptance requires publishing the saved draft and checking its actual showcase and image before and after withdrawal.

## Functional UI and multilingual checks

- English, Sinhala and Tamil each survived locale switching and reload. At 390 CSS pixels, the localized dashboard, mobile navigation, catalogue search, Market destination and table, readiness product label, Consultant empty-question error and private portfolio preview fit within the document width. The navigation dialog closed with Escape. Market Intelligence also passed reflow checks at 768, 1024 and 1440 CSS pixels. Native-speaker terminology review remains outside this smoke check.
- Product Studio opened with the selected catalogue product and image. Its real Analyze action returned `503 SERVICE_UNAVAILABLE` and rendered the localized unavailable message. Market Intelligence handed the same product into the Consultant. A reference question returned `503 GENERATION_UNAVAILABLE` with the corresponding result panel. The portfolio and catalogue remained usable with the unavailable AI features.
- No critical application defect was confirmed in the exercised paths. The resumed harness corrected its selectors, used decimal fractions for pricing rates, and checked authorization by the actual redirect and response behavior. The startup guide now sets the signing key before API launch and documents the owner-only publication configuration.

## Verification and Git inventory

| Check | Result |
| --- | --- |
| Backend Ruff lint and format, `pip check` | PASS. All 173 Python files formatted. No broken requirements. |
| Focused Pytest | PASS. 505 cases across profile, business, products, Studio, Market Intelligence, pricing, gaps, evidence feeds, readiness, Consultant, portfolio and publication. One existing Starlette TestClient/httpx deprecation warning. |
| Frontend ESLint, TypeScript and production build | PASS. Production build used process-only public settings with local Auth disabled. The retained live demo continued on the development server. |
| Focused Vitest | PASS. 157 tests across 11 files. |
| Tracked Playwright auth and public UI suites | PASS. 12 passed and four skipped by viewport on mobile and desktop. The isolated test server on port 3100 needed PID-specific cleanup after assertions. The runner exited successfully. The original app listeners stayed active. |
| Genuine local Chromium | PASS through publication and withdrawal, including owner isolation, Market, pricing, readiness and multilingual UI. |
| Git | HEAD `f1aef42`, branch `feature/hackathon-environment-integration`, upstream divergence `0/0`. Whitespace checks passed. The work is unstaged. |

The exact Git inventory consists of the pre-existing modified [development roadmap](development-roadmap.md) and this new untracked report. The resumed verification used ignored scripts and evidence under `backend/test-results/h1/`. Existing fictional records were retained, including the saved draft and the second test owner. The last successful browser probe signed out the original owner. No application source, dependency, migration or frozen evaluation fixture changed.

## H1.1 publication follow-up

On 14 December 2026, the owner reported that startup preflight validated the signing key and authenticated `cgai_publication_login` in read-only mode. FastAPI restarted from PID 39972 to 31796. Its health endpoint returned HTTP 200 and the unused valid-slug probe changed from HTTP 503 to HTTP 404. This completed the controlled backend cold start against the running Next.js, Supabase and Mailpit services. Those services retained their original processes.

Live Chromium used the retained fictional artisan and batik scarf. The owner approved the saved draft and copied the showcase link. A clean browser loaded that link, and the backend public JSON and WebP both returned HTTP 200. The 271,286-byte image matched the approved owner image byte for byte. The JSON contained only the allowed portfolio, product and public-asset fields. The JSON and HTML omitted the private cost, owner address, internal product and image identifiers, Storage keys, and credential fields. After confirmed withdrawal, the showcase reload, public JSON and prior public image URL each returned HTTP 404 with `no-store`. The owner's private image still returned HTTP 200. The fixture ended signed out and withdrawn.

No H1 blockers remain. The approved local credential was reused and no application source changed. The H1.1 test harness and evidence remain in the ignored `backend/test-results/h1/` directory. The IDE's `frontend/tests/products/test-results/visual/cleanup-candidates.json`, both `test-results` trees, the Playwright report, local research artifacts and private dotenv files are ignored and absent from Git's index.

## H2 prerequisites

This Windows host reported 15.71 GiB physical RAM and approximately 1.7–2.2 GiB free in sampled H1 runs. The measurements cover the current mixed workload. The reviewed offline candidate calls for at least 4 GiB free, plus validated GPU headroom if applicable. Before H2, obtain separate scope approval and select a supported host. Verify the retained artifact and runtime pins, measure a cold start and resource recovery under the intended workload, and review one authorized image for correctness, provenance and abstention. Pair compatibility must pass before new vector writes. Preserve manual entry and the established unavailable states until the runtime is qualified. [R4 qualification and host prerequisites](functional-recovery-r4-ai-runtime.md#reproduce-on-an-approved-host)
