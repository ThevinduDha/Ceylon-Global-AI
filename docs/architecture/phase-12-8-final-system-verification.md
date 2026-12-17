# Phase 12.8 final local system verification

Verification began with a clean `feature/full-system-integration` at `270f934`. The scope is the existing loopback installation and dedicated fictional accounts. The retained environment uses Docker Desktop 29.10.1 with a Linux engine, PostgreSQL 17.12, a healthy local Auth gateway and Storage service, and Mailpit 1.31.3. The Windows API used `backend/.venv314`, CPython 3.14.11 and Pillow 13.0.0. The frontend used Node.js 22.18.0, npm 10.9.3 and Next.js 16.4.6. The worker interpreter was the isolated Phase 12.7C Windows environment with CPython 3.14.11, Pillow 13.0.0, Torch 2.10.0+cu126 and Transformers 4.57.6. [Local runbook](../deployment/local-supabase-development.md) · [Runtime qualification](phase-12-7c-secure-runtime-migration.md)

### Dependency security and permitted GPU scope

The qualified API started on loopback, returned 200 from health, denied anonymous catalogue access with 401, and returned the historical 144,249 OpenAPI bytes. The HTTP body SHA-256 was `8490d213b6a24c7bfbb7676b46fb2e7255e7bd4f1b3560651cdfdbe7ee46e11d`. The established normalization and private image controls remain in place. The declared Python runtime and patched Pillow pin are unchanged from Phase 12.7C.

| Advisory and affected application version | Applicability to the bounded local worker | Remediation and release disposition |
| --- | --- | --- |
| Torch 2.10.0+cu126. CVE-2025-3000 affects the upstream package through 2.12.1. CVE-2026-4538 lists 2.10.0 as last affected. | The worker uses eager tensor execution. Requests supply normalized RGB and bounded catalogue text, without JIT compilation, exported Torch programs or user-controlled model files. | Upstream identifies 2.13.0 for the JIT advisory, and its CUDA 12.6 index publishes a standard Windows x64 CPython 3.14 wheel. Qualifying a replacement still needs a large download, review of the exact CUDA build and worker parity. [JIT advisory](https://github.com/advisories/GHSA-rrmf-rvhw-rf47) · [Export advisory](https://osv.dev/vulnerability/PYSEC-2026-139) · [CUDA index](https://download.pytorch.org/whl/cu126/torch/) |
| Transformers 4.57.6. The affected ranges include X-CLIP conversion through 5.0.0rc0, Trainer before 5.0.0rc3, attention configuration before 5.3.0, LightGlue before 5.5.0, custom generation 4.49.0 through 5.8.1, and template saving before 5.10.0. | The route selects the pinned CLIP classes and six hash-checked local artifacts, requires Safetensors, uses explicit SDPA, disables remote code and blocks Python network access. It does not select user configurations, perform checkpoint conversion or training, call custom generation, or save templates. A changed or locally writable model snapshot remains a security boundary. | The cited fixes span the 5.x API. The 5.10.0 release itself is yanked. Review a non-yanked later release for advisory coverage and perform compatibility tests against the exact pinned model and tokenizer before promoting it. [X-CLIP](https://osv.dev/vulnerability/PYSEC-2025-217) · [Trainer](https://github.com/advisories/GHSA-69w3-r845-3855) · [Attention configuration](https://github.com/advisories/GHSA-29pf-2h5f-8g72) · [LightGlue](https://github.com/advisories/GHSA-fgcw-684q-jj6r) · [Custom generation](https://github.com/advisories/GHSA-x9r9-c232-4q39) · [Template saving](https://github.com/advisories/GHSA-xrqw-3rrv-vx5w) · [Release metadata](https://pypi.org/project/transformers/5.10.0/) |

The old worker versions are acceptable for a controlled local fictional run with the fixed artifact hashes and routes. That finding does not qualify the dependencies as patched or authorize hosted inference. Substantive generation stayed disabled. Release remediation belongs to a separately approved dependency qualification.

### Controlled and retained verification

- The final Windows backend suite passed 1,342 tests. `pip check`, Ruff lint and Ruff formatting across 156 files passed. Pytest retained the existing Starlette TestClient/httpx deprecation.
- ESLint and TypeScript passed. Vitest passed 283 tests across 31 files. The optimized frontend build succeeded.
- The critical production Chromium selection covered desktop, tablet and mobile. It logged 53 passes, four project-specific skips and three failures caused by the outdated landing assertion. The corrected assertion passed on all three viewports, bringing the distinct passing cases to 56. The Windows Playwright servers remained listening after the cases reported their results and were stopped on their two exact test ports.
- No GitHub Actions run was listed for the exact starting commit. Keep the GitHub-hosted Python 3.14.11 verification open.
- The live restricted-reader lexical evaluation returned all 122 pinned parent rows and matched 8/8 decision outcomes. On the existing development probes, Recall@5 and MRR@5 were 1.000/0.833 in English, 0.667/0.667 in Sinhala, 1.000/0.750 in Tamil and 1.000/1.000 on two mixed probes. Sinhala missed the 80% target on this set. These probes include exact references and were written by the implementation author. Independent natural-language and native-speaker evaluation, semantic hybrid compatibility and substantive delivery remain open. The two pinned EUR-Lex editions retain the existing internal-only evidence restrictions. [Phase 12.4 methodology and rights](phase-12-rag-generation-refinement.md)
- Retain the Phase 12.6 validation for the approved Lotus Bloom, Royal Navy and Sapphire Blue identity, public motion and imagery, responsive shell, and trilingual preferences. Phase 12.7 supplies prior public performance lab results. Authenticated protected photo LCP on a production build is unmeasured. The application admits loopback Auth only in development, and no approved authenticated production-mode provider was available. The production build retains its fail-closed Auth boundary. [Visual polish](phase-12-6d-final-visual-polish.md) · [Public lab measurements](phase-12-7-security-performance-integrity.md#performance)

### Genuine workflow matrix

| Workflow | Phase 12.8 result |
| --- | --- |
| Browser registration and admission | Two dedicated fictional browser accounts completed registration, Mailpit verification and genuine password login. The browser passed dashboard admission, owner separation and logout. Anonymous protected calls were denied. The first run had already created and onboarded a separate fictional account before the old test locator stopped the run. The two retained verification accounts were later recovered through their own Mailpit challenges to resume the product verification. |
| Business profile and onboarding | Passed the genuine local browser test. Profile creation, saved fields, ownership, protected navigation, a concurrent revision conflict and reload were covered. The completion retry used an actual committed response followed by a deliberately aborted browser response and idempotent replay. The viewport, theme, language, keyboard and unsaved form checks were exercised in this browser test. A developer-local 1440 px run reported layout shift 0.00016 and 1,342,523 bytes of script transfer with the browser cache disabled. |
| Product catalogue | Required-field feedback appeared on the browser form. The product was created through the signed-in browser API, edited, and reached Active at revision 5 with two fictional images. Uploads returned private WebP with `no-store`, malformed input returned 422, and a second signed-in owner received 404 for the original owner's photo and embedding endpoint. The dashboard showed the active product and the persisted business. |
| AI Product Studio | A genuine, authenticated browser analysis on photo 2 returned HTTP 503 `PROVIDER_UNAVAILABLE` after about 7.0 seconds. No valid analysis result was returned for review, and the confirmation workflow was blocked. The existing worker command was configured with the patched interpreter and the six pinned model files matched. The request used a fresh worker opportunity under a running stack. Filesystem cache temperature and the exact rejection stage were unmeasured. Free RAM reached 2,315 MiB at one combined-stack sample, below the 3,072 MiB entry floor. That reading establishes resource pressure without attributing the specific failure. |
| Embedding persistence | Blocked by analysis failure. The signed-in product returned `missing` and cross-owner reads returned 404. The Phase 12.7C isolated worker had produced two finite, normalized 512-dimensional vectors. Phase 12.8 genuine browser generation, pgvector persistence and stale-vector transition remain open. |
| Market evidence and pricing | With the same signed-in product revision, Germany returned 15 authorized aggregate trade rows and no eligible observed priced comparables. The explicitly fictional mode yielded 10 matches and partial gap evidence. Hybrid-required matching returned 409 while the product lacked embeddings. Invalid offer units returned 422. An owner-supplied LKR cost scenario returned a LKR 5,021.37 cost floor and LKR 6,025.65 target at 20% markup. Missing costs withheld pricing. The authenticated API destination change was verified. The corresponding browser control test did not complete. |
| Export Consultant | Genuine authenticated requests returned lexical insufficient evidence for scoped English, Sinhala and Tamil questions and requested clarification for the tested general and underspecified questions. Cross-owner context returned 404. The explicit stale request hit the request quota at 429, and the bicycle probe requested clarification. A browser fetch aborted, leaving downstream cancellation unmeasured for that request. Responses returned no outward citations or substantive advice under the retained rights restrictions. |
| Export readiness | The same signed-in product and business revisions returned six dimensions, eighteen criteria and ten actions for the EU pilot. Coverage was 64%, the score was withheld, and legal eligibility was separately withheld. A stale request returned 409. The API route passed. The browser destination handoff test stopped on the market control before reaching its assessment interaction. |
| Digital portfolio | The genuine signed-in owner created a draft, selected the fictional scarf photo, saw the private preview, explicitly approved publication and unpublished it. The anonymous browser reached the public route shell, which withheld the collection and its image. The local publication reader password was absent at process startup. Public gallery and image delivery remain blocked pending that restricted login. |
| Integrated journey | The same fictional owner and product flowed through catalogue, Studio, market and pricing, consultant, readiness, and portfolio. The Studio failure prevented the confirmation and embedding segment. Owner sessions remained confined to loopback development. |

The first live onboarding test exposed an older dashboard locator that matched both the summary and the setup panel. It was scoped to the business definition and the full test then passed. The original production browser run also found outdated landing copy and journey counts in the Foundation test. The assertion now reads the approved landing text and expects six journey items. Application copy, visual design and API contracts were preserved.

### Frozen model evaluation

The frozen runner checked its original script and generator hashes, relevance judgments, and the frozen source and normalized files. The harness selected the patched Phase 12.7C worker explicitly and wrote to a fresh ignored run directory. It retained the original serial policy, stop-on-first-failure behavior, scoring logic, fixtures and thresholds. The run reached its first analysis with 4,816 MiB host RAM and 3,965 MiB free VRAM. The worker reported admission with 4,792 MiB available, followed by `ANALYSIS_TIMEOUT` at 24.14 seconds before the Torch import marker. The supervisor reaped the child and closed the pipes. Filesystem cache temperature was unmeasured. The terminal result covers **0 of 25 completed analyses** and **0 of 21 completed embedding pairs**.

| Frozen metric | Established target | Phase 12.8 result |
| --- | --- | --- |
| Category and pattern recognition | At least 80% and 75%, respectively | Not measured |
| Visible attributes | At least 85% macro precision and 70% macro recall | Not measured |
| Colour recognition | At least 80% macro F1 | Not measured |
| Unknown handling | At least 90% correct | Not measured |
| Structured validity | At least 95% | Not measured |
| Unsupported suggestions and forbidden claims | At most 5% unsupported and zero forbidden claims | Not measured |
| Image-to-image Recall@5 | At least 0.75 | Not measured |
| Image-to-text Recall@5 | At least 0.65 | Not measured |

Phase 12.7C observed isolated cache-assisted CUDA analysis in 9.56 seconds and paired encoding in 8.22 seconds. The fictional scarf was classified as `textile_fabric` instead of its fixture label of accessory. Blue and yellow were suggested and pattern abstained. That error is retained as development evidence. The frozen metric run and independent representative-image validation remain open. [Frozen protocol and thresholds](phase-08-final-verification.md) · [Earlier offline results](phase-12-7c-secure-runtime-migration.md)

### Data inventory method

The before-run inventory covered 31 PostgreSQL relations in one read-only repeatable-read transaction, all 14 migration versions, and 54 exact Storage file hashes. It tracked Auth, catalogue, publications, analyses, vectors, market observations and knowledge evidence. All local files and fixture details stay in ignored test-output directories except the reviewed screenshots. Historic Auth differences remain unattributed.

The after-run inventory matched every pre-existing row digest across the 31 relations and all 54 original Storage file digests. Three fixture Auth accounts, identities, profiles and businesses remained. The Phase 12.8 fixtures accounted for two product rows, including the additional draft from the first interrupted catalogue attempt, two image metadata rows and matching WebP files, one portfolio draft with one selection, and one failed analysis associated with the selected image. The failed analysis has no confirmed revision, the fictional product has zero vectors, and the fixture has zero current publications after withdrawal. Auth added three session rows, three refresh-token rows and 51 audit entries during the sign-in, signup, recovery and logout workflow. The prior Auth rows matched. The migration ledger retained all 14 versions. No recovery or cleanup against historical records was performed.

### Release gates

| Gate | Disposition | Required evidence |
| --- | --- | --- |
| Runtime security and API contract | Passed for the Windows local API | Qualify the pinned runtime with hosted ingress and deployment settings before release. |
| Torch and Transformers advisories | Blocked for release | Review and qualify a remediated worker and verify that the fixed versions preserve the model and vector contract. |
| Combined-stack worker execution | Failed | Reproduce successful analysis and paired encoding on a provisioned host at the existing resource limits. |
| Cold filesystem startup | Not measured | Control and record filesystem cache state during an authorized clean start. |
| Authenticated Studio confirmation and embeddings | Blocked | Confirm only supported fields and prove two finite, normalized persisted vectors plus their current and stale transitions. |
| Frozen and representative model accuracy | Blocked | Complete the original holdout after startup is reliable. Independently validate on approved representative textile photos. |
| Independent multilingual retrieval | Blocked | Use independently authored cases, native reviewers and approved lexical and semantic retrieval. Sinhala fell short on the development probes. |
| Commercial market evidence | Blocked | Authorize a comparable cohort, document rights and units, and measure commercial matching and pricing against it. |
| Regulatory evidence approval | Blocked | Review edition-specific outward use and applicability. Eligibility and substantive delivery remain withheld. |
| Native-speaker validation | Deferred to Phase 13 | Review Sinhala and Tamil terminology, copy and interaction with native speakers. |
| Historical Auth attribution | Blocked | Obtain contemporaneous evidence for the prior discrepancies. The new before/after comparison supplies preservation evidence only. |
| Exact-version Linux GitHub Actions | Blocked | Record a successful 3.14.11 run for the reviewed change. |
| Public portfolio reader | Blocked | Configure the existing restricted login locally and verify the buyer page, image and withdrawal with the fictional fixture. |
| Authenticated production photo LCP | Not measured | Use an approved authenticated production-build session and record local lab results. |
| Hosted security and deployment qualification | Deferred to Phase 13 | Approve the intended deployment and qualify TLS, trusted ingress, restricted roles, Storage, logging, quotas and operational recovery. |

### Genuine screenshot inventory

| Screenshot | Recorded state |
| --- | --- |
| [Fictional artisan dashboard](assets/phase-12-8-final-system-verification/fictional-artisan-dashboard.png) | Signed-in fictional artisan, saved business summary and active catalogue item. |
| [Active fictional product](assets/phase-12-8-final-system-verification/active-fictional-product.png) | The actual catalogue detail and two normalized fictional images. |
| [Studio unavailable](assets/phase-12-8-final-system-verification/studio-unavailable.png) | The actual authenticated analysis error and missing intelligence. |
| [Fictional portfolio preview](assets/phase-12-8-final-system-verification/fictional-portfolio-preview.png) | Private rendering of the same fictional product and approved preview fields. |

### Competition demonstration

Use the approved local development setup and a dedicated fictional demo account. Walk through sign-in, the saved business, the active catalogue item and private image, then show Germany's aggregate trade context and its observed evidence gap. Explicitly choose fictional matching before showing comparables. Use the verified owner-cost pricing calculation, the trilingual consultant's withheld-evidence responses, the operational readiness checklist and the private portfolio preview. The Studio failure state is an honest local demonstration. Any earlier successful offline inference evidence needs its own explicit context. Keep buyer publication and live AI confirmation and embeddings out of the demonstration until their gates pass.

### Changed files

```text
docs/architecture/assets/phase-12-8-final-system-verification/active-fictional-product.png
docs/architecture/assets/phase-12-8-final-system-verification/fictional-artisan-dashboard.png
docs/architecture/assets/phase-12-8-final-system-verification/fictional-portfolio-preview.png
docs/architecture/assets/phase-12-8-final-system-verification/studio-unavailable.png
docs/architecture/development-roadmap.md
docs/architecture/phase-12-8-final-system-verification.md
frontend/tests/e2e/foundation.spec.ts
frontend/tests/onboarding/live.spec.ts
```

Suggested commit message `test: verify the integrated local workflow and record release gates`.
