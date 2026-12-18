# H8.7 · Final integration and acceptance

**H8.7.1 verdict: PASS for local publication, with legacy Artisan verification deferred.** The owner configured the existing reader and the running stack passed anonymous discovery, showcase delivery, Buyer images, opt-out, withdrawal, and private-image isolation. H7.10 remains open for legacy Artisan verification, owner acceptance and authorized GitHub integration. The original H8.7 rehearsal recorded a PARTIAL PASS while the reader credential was unavailable.

The rehearsal started from clean `feature/premium-ui-ux-transformation` at `1332f21`. The original H3 stash remains at `e1c4a9b90dd9b5b26d1bcde7a42001d4dc1f0c46`. The H8.6.1 hero comparisons and reviewed layout evidence apply to the unchanged frontend. [H8 landing and workspace evidence](hackathon-h8-3-6-premium-workspace-redesign.md)

## Start and stop

Run from the repository root in Windows PowerShell with Docker Desktop and the already provisioned Supabase project running. Use the Windows account that prepared the encrypted vaults.

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\backend\scripts\start_hackathon_demo.ps1 -EnableActorSwitching
```

Open [the landing page](http://localhost:3000/) or [workspace chooser](http://localhost:3000/portals) once ready. Use **Try demo** to open a workspace and **Switch workspace** to change roles. For shutdown, press **Ctrl+C** in the launcher terminal. Reused listeners are stopped from their original terminals. For publication configuration, add `-PromptPublicationReader` when starting a stopped API and supply the existing approved password at the hidden prompt. [Startup and recovery runbook](../deployment/hackathon-demo-runbook.md)

The launcher detected healthy existing application listeners. For the clean-start check, the previous app processes were identified and stopped while Supabase remained online. The one-command launch started both apps, validated the identified API and the demo-enabled chooser, and reported both URLs. **Ctrl+C** removed both managed application listeners while Supabase stayed available. The app was restarted for inspection. The launcher checks the existing Auth and Storage services, PostgreSQL availability, and Mailpit availability for email flows. Failed startup directs the operator to ignored per-run logs.

## Genuine browser rehearsal

| Journey | Verified on the prepared local stack |
| --- | --- |
| Visitor | Opened the landing page, selected all six slides, used the arrow and pause controls, checked both CTA destinations, observed the feature heading scroll reveal, and followed the artisan directory link on mobile. Anonymous catalogue access returned 401. Anonymous discovery returned 503. The H8.6.1 autoplay, layout and pixel evidence remains applicable. |
| Artisan | Used **Try demo**, opened the owner catalogue and product-scoped Studio, opened market options, submitted a deterministic LKR 100.00 break-even calculation and rendered a readiness assessment. Opened a Consultant suggestion, Consultation History and the portfolio publication controls, settings and account. Created and edited the private synthetic draft **Fictional H8.7 Rehearsal Swatch** through the normal form. The edit persisted after reload and anonymous draft access returned 401. The draft remains available for owner inspection. |
| Buyer | Opened the authenticated product and artisan galleries, exercised search and reset, and verified saved items after reload. The rehearsal restored the original save state. Approved listing metadata loaded. The showcase, anonymous publication photo and Buyer browser photo proxy each returned 503. The retained listing had no approved contact link. |
| Operator | Opened retained source coverage, the registry, evidence quality and ingestion views. Checked the Tamil mobile overview and its chart table. Reviewed the retained knowledge counts and the scoped AI runtime indicators. The dashboard API allowed authenticated GET (200) and rejected anonymous GET (401) and POST (405). |
| Session isolation | Entered each role from a separate genuine demo session. In one mobile tab, switched Artisan → Buyer → Operator → Artisan and used UI logout. The assigned workspace API returned 200, cross-role workspace and private Artisan catalogue access returned 403 where applicable, and previous access tokens returned 401 after switching or logout. Browser auth cookies were cleared on logout. Refresh-token revocation remains covered by the earlier genuine H8.1 run. |

The browser also checked desktop and mobile fit, the mobile drawer, Sinhala Artisan, Tamil Operator and persisted light mode. Fresh AI inference was unnecessary. The browser confirmed Studio and Consultant navigation and used deterministic tools. The retained reports substantiate genuine OpenCLIP Studio and local Qwen Consultant and portfolio generation, with the existing cold-start limitation. [Retained local inference and demo safeguards](hackathon-h6-3-demo-stability.md) · [Genuine session revocation evidence](hackathon-h8-1-2-authentication-and-premium-design.md)

| Screen | Screenshot |
| --- | --- |
| Visitor | [Desktop landing](../../backend/test-results/h8-7/screenshots/visitor-landing-desktop.png) · [Mobile directory](../../backend/test-results/h8-7/screenshots/visitor-directory-mobile.png) |
| Artisan | [Desktop dashboard](../../backend/test-results/h8-7/screenshots/artisan-desktop.png) · [Sinhala mobile](../../backend/test-results/h8-7/screenshots/artisan-sinhala-mobile.png) · [Private draft](../../backend/test-results/h8-7/screenshots/artisan-fictional-draft-desktop.png) |
| Buyer | [Desktop gallery](../../backend/test-results/h8-7/screenshots/buyer-desktop.png) · [Mobile saved collection](../../backend/test-results/h8-7/screenshots/buyer-saved-mobile.png) |
| Operator | [Desktop evidence](../../backend/test-results/h8-7/screenshots/operator-evidence-desktop.png) · [Tamil mobile](../../backend/test-results/h8-7/screenshots/operator-tamil-mobile.png) |
| Navigation | [Mobile workspace switching](../../backend/test-results/h8-7/screenshots/mobile-workspace-switcher.png) |

The 33 screenshots, visual review sheet and rehearsal script are in the ignored [H8.7 evidence directory](../../backend/test-results/h8-7/).

## Publication and redistribution

The initial H8.7 run returned 503 from the public reader paths and denied anonymous access to private catalogue and draft data. H8.7.1 verified live publication after the owner supplied the existing reader password through the launcher's secure prompt. The [H4 delivery and withdrawal evidence](hackathon-h4-feature-api-actor-completion.md#h43-public-artisan-discovery-and-source-verification) remains the historical record.

Tracked runtime environment files are sanitized examples. The demo vaults, model artifacts and browser captures are local. The existing illustrative graphics retain their disclosures and the local campaign font retains its adjacent license. Preserve those notices and the recorded source and dataset limits. Public redistribution of datasets, model bundles or new documentary photography requires review of the applicable asset and source records before release. [Photography and source records](design-system.md#premium-photography-standard) · [Hero asset manifest](phase-12-6a-hero-asset-manifest.md) · [Source permissions](phase-07-source-assessment.md)

## Regression and repository checks

| Check | Result |
| --- | --- |
| Frontend | ESLint, production build, route type generation and TypeScript passed. Vitest passed **314 tests in 31 files**. Reused the 65-case H8.6.1 Chromium regression for unchanged frontend code and ran the genuine H8.7 flow above. |
| Backend | Ruff lint and format passed. The full Pytest run passed **1,657** and failed four assertions that still expected the OpenAPI size from before the actor routes. Updated the inventory to 45 paths and 56 operations, and checked that enabling the hybrid vision provider preserves the schema. The focused rerun passed **136 tests**, including all four previously failing cases. The existing Starlette TestClient deprecation warning remains. |
| Git and credentials | Whitespace passed. The local credential check scanned 744 tracked text files, browser bundles, and rehearsal inputs against eight exact vault values and privileged-key patterns. It found zero matches. The original H3 stash was preserved. Work remains uncommitted. |

## H7.10 and owner acceptance

H8.7 and H8.7.1 provide the scoped local browser, startup, session, dashboard and publication evidence for H7.10. H7.1 retains its **PARTIAL PASS** because ordinary sign-in and historical owner-only photo delivery for the approved legacy Artisan remain open. H7.10 also needs the owner's acceptance decision and explicitly authorized integration with observed GitHub CI. Hosted deployment, commercial and regulatory migrations, broader rights clearance and AI qualification remain separate gates. [H7.10 closure criteria](hackathon-h7-0-multi-actor-ui-ux-specification.md)

For personal acceptance, review the approved hero and workspace pages on desktop and phone. Check language and appearance, switch demo workspaces and sign out. Check the seeded showcase as a signed-out visitor and its photo as the Buyer. Complete the legacy Artisan gate by signing in privately as the approved backfilled owner and opening a known historical private photo from their catalogue. Keep the existing credentials and the photo out of shared captures. Record the UI decision and any accepted limitations, then authorize the GitHub actions separately. [Presentation walkthrough](../demo/hackathon-walkthrough.md)

## Changed-file inventory

| Area | Files |
| --- | --- |
| Startup | `backend/scripts/start_hackathon_demo.ps1` |
| Backend regression assertions | `backend/tests/{test_export_response.py,test_hybrid_vision.py,test_local_vision.py}` |
| Documentation | `README.md`, `docs/architecture/development-roadmap.md`, this report, `docs/deployment/hackathon-demo-runbook.md`, `docs/demo/hackathon-walkthrough.md` |
| Local evidence | Ignored `backend/test-results/h8-7/` and `backend/test-results/demo-startup/` |

## H8.7.1 · Live publication recovery

Started from clean `feature/premium-ui-ux-transformation` at `92a8a0b`. The original H3 backup remained at `e1c4a9b90dd9b5b26d1bcde7a42001d4dc1f0c46`. The browser rehearsal used the running services from the owner's secure-prompt startup.

| Check | Observed result |
| --- | --- |
| Anonymous discovery and approved delivery | `GET /public/artisans` returned **200**. The directory and the existing fictional showcase rendered in Chromium. The approved product photo decoded as WebP, and the direct API bytes matched the public browser proxy. |
| Authenticated Buyer gallery | A genuine Buyer demo session rendered the seeded approved photograph. Searching and filtering by category also rendered the separate rehearsal product's approved photograph. |
| Publication and filtering | After owner approval the fictional showcase and image returned **200** while absent from discovery. Opt-in exposed the listing. Search with the business name, accessory category and batik craft matched, and the unmatched search and apparel filter produced empty results. |
| Opt-out and direct access | Opt-out removed the isolated listing from anonymous directory and authenticated Buyer discovery. The direct showcase and photo still returned **200**, and the page rendered the approved fictional contact. |
| Withdrawal and recovery | After withdrawal, the former showcase and exact public image URL returned **404**. The private draft and owner photo remained available. The original directory response, seeded edition and seeded WebP matched their pre-rehearsal values. |
| Private and unapproved image access | The isolated private WebP returned **200** with `private, no-store` for its owner, **401** anonymously, **403** for the Buyer and **404** for another Artisan. The public routes also returned **404** when given the source IDs of either the approved or the private image. Public delivery required the edition's assigned public asset ID. |

The withdrawal check used a separate fictional Artisan registered through the normal local email-verification flow. The account and draft remain private and the edition is withdrawn. This kept the seeded listing and its stable public photo links available throughout. The rehearsal used owner-scoped application operations and generated no AI requests. No application defects required changes. Verification consisted of the targeted browser and HTTP assertions above and the Git whitespace check.

The prepared legacy input file, `backend/test-results/h7-1b/legacy-check.dpapi.json`, was absent. No approved legacy login credentials and corresponding historical private photo were available together. The tested seeded and newly registered accounts provide separate evidence. The approved backfilled Artisan's ordinary sign-in, retained catalogue and known historical photo still require a private owner rehearsal.

[Anonymous directory](../../backend/test-results/h8-7-1/screenshots/public-directory-desktop.png) · [Seeded showcase](../../backend/test-results/h8-7-1/screenshots/seeded-showcase-desktop.png) · [Buyer mobile photo](../../backend/test-results/h8-7-1/screenshots/buyer-gallery-mobile.png) · [Directory filters](../../backend/test-results/h8-7-1/screenshots/directory-search-and-filter-desktop.png) · [Direct showcase after opt-out](../../backend/test-results/h8-7-1/screenshots/direct-showcase-after-opt-out.png) · [Withdrawn showcase](../../backend/test-results/h8-7-1/screenshots/withdrawn-showcase-desktop.png)

Tracked H8.7.1 changes cover this report, the development roadmap, the startup runbook and the presentation walkthrough. The browser script and seven screenshots live in the ignored [H8.7.1 evidence directory](../../backend/test-results/h8-7-1/).

## H8.7.2 · Multilingual hero and local email guidance

**Verdict: PASS for the scoped local changes.** The final Sinhala wording uses the owner-approved campaign and supporting headlines below. Sinhala and Tamil use their existing locally bundled Noto Sans variable fonts under the SIL Open Font License 1.1. The hero gives native-script headings and captions more breathing room with tuned weights, line height, natural letter spacing and balanced line breaks. The existing English desktop hero matched pixel-for-pixel in the controlled before-and-after comparison. All six original image files, the carousel runtime and the scene order matched the Git baseline. The changes are scoped to localized hero styles and copy.

| Sinhala text block | Approved copy |
| --- | --- |
| Centered campaign eyebrow | ශ්‍රී ලාංකේය ශිල්ප කෞශල්‍යය |
| Campaign heading, white line | අපේ උරුමය |
| Campaign heading, gold line | ලෝකයට |
| Campaign description | දේශීය ශිල්පීන්ට ගෝලීය වෙළෙඳපොළේ නව අවස්ථා. |
| Supporting headline, first line | දේශීය නිර්මාණ. |
| Supporting headline, second line | ගෝලීය වෙළෙඳපොළට. |

The owner-copy follow-up was limited to the Sinhala catalog. Chromium checked the exact text, centered white-and-gold treatment, and four single-line headings at 390px, 768px and 1440px. All six slides decoded and both arrows worked at each width, with no measured clipping, overlap or horizontal overflow. The earlier H8.7.2 authentication and carousel regression results cover the shared implementation. [Final Sinhala mobile hero](../../backend/test-results/h8-7-2/screenshots/approved-si-mobile-heritage.png) · [Tablet](../../backend/test-results/h8-7-2/screenshots/approved-si-tablet-heritage.png) · [Desktop](../../backend/test-results/h8-7-2/screenshots/approved-si-desktop-heritage.png)

In the explicitly enabled loopback demo, Artisan and Buyer registration show a localized Mailpit instruction once the code form appears. The inbox opens at `http://127.0.0.1:54324` in a new tab, while the original email and code form stay in place. Standalone verification and both the inline and standalone recovery forms use the same guidance. The server gates it through the existing local demo access check, which requires development mode, the explicit demo flag and the canonical loopback configuration. The sign-in screens retain their existing layout.

| Check | Result |
| --- | --- |
| Localized hero | All six images decoded and rendered in Sinhala and Tamil at 390px, 768px and 1440px. Checked for horizontal overflow and hero content outside its bounds. Reviewed the captures against the existing heritage treatment. The test covers the localized headline, campaign copy, captions and controls. |
| Genuine verification and recovery | Registered one fictional Artisan in Sinhala and one fictional Buyer in Tamil. In both cases the inbox opened in a separate tab, the original email persisted, and the genuine six-digit code verified. A fictional Artisan recovery request reached the inline code form with the same guidance. The standalone reset form also displayed it. The recovery rehearsal stopped before changing the password. |
| Availability gate and regressions | English standalone verification showed the button on the canonical demo host. The alternate hostname and production browser cases omitted it. The focused tests cover explicit flag-off, production, invalid/expired code feedback and resend. **31 Vitest tests and 43 Chromium cases passed**, with 14 skips scoped by viewport. ESLint, TypeScript and the production build passed. |

The browser rehearsal reused the running local app and Mailpit. It searched only for messages addressed to the fictional accounts it created. The H8.7.1 publication PASS and the outstanding approved legacy Artisan gate remain in effect. A final developer check still observed public discovery HTTP 200.

[Sinhala desktop hero](../../backend/test-results/h8-7-2/screenshots/after-si-desktop-heritage.png) · [Sinhala mobile hero](../../backend/test-results/h8-7-2/screenshots/after-si-mobile-heritage.png) · [Tamil tablet hero](../../backend/test-results/h8-7-2/screenshots/after-ta-tablet-heritage.png) · [Sinhala verification](../../backend/test-results/h8-7-2/screenshots/verification-artisan-si.png) · [Tamil verification](../../backend/test-results/h8-7-2/screenshots/verification-buyer-ta.png) · [Sinhala recovery](../../backend/test-results/h8-7-2/screenshots/recovery-si.png)

| Changed area | Files |
| --- | --- |
| Hero and messages | `frontend/src/components/shared/cinematic-hero.module.css`, `frontend/src/i18n/messages/{en,si,ta}.json` |
| Auth entry points | `frontend/src/app/{forgot-password,register,reset-password,verify-email}/page.tsx` |
| Auth guidance | `frontend/src/features/auth/components/{actor-pages,forgot-password-form,live-auth,live-code-auth,local-email-guidance,registration-flow,reset-password-form,verify-email-form}.tsx` |
| Tests and handoff | `frontend/tests/components/auth-verification-recovery.test.tsx`, `frontend/tests/e2e/actor-portals.spec.ts`, `frontend/tests/unit/auth-callback.test.ts`, this report and the demo runbook |

## Personal acceptance · Studio recovery

The running app logged HTTP 503 `PROVIDER_UNAVAILABLE` when the worker measured 2,243 MiB free against its 3,072 MiB admission floor. Later requests logged HTTP 504 `ANALYSIS_TIMEOUT`. They retrieved and prepared the uploaded photo, spawned the worker and imported Torch, then hit the 24-second deadline before the Transformers CLIP import finished. A diagnostic stack sample located the stall in Transformers' import-structure scan. The pinned package versions and OpenCLIP checkpoint matched.

The recovery used the existing runtime and limits. After reducing memory pressure, the bounded import warm-up took 6.9 seconds. A genuine signed-in Artisan then analyzed an isolated fictional draft through Studio. The analysis returned **201** from `local-openclip-cpu-v5` in about 10.2 seconds, the review and confirmation each returned **200**, and Studio recovered the confirmed catalogue revision after navigation. The check did not use the owner's acceptance product. The existing demo servers stayed online.

Product intelligence generation remains gated on CPU vector compatibility. The confirmed CPU draft displayed the existing compatibility message. An authenticated generation request returned **409 `ANALYSIS_STALE`** at the legacy-profile compatibility check. The focused CPU and embedding suite passed 11 tests. [Analysis review](../../backend/test-results/studio-acceptance/analysis-review.png) · [Confirmed result and intelligence boundary](../../backend/test-results/studio-acceptance/confirmed-and-intelligence-boundary.png)

## Personal acceptance · Product Intelligence follow-up

**Studio analysis and owner confirmation passed. Product Intelligence generation remains blocked.** The authenticated browser recheck recovered the same fictional draft's confirmed CPU analysis at catalogue revision 3. The generation request used revision 3 and returned **409 `ANALYSIS_STALE`** on the running API. The product revision, confirmation binding and ready image had already passed validation. The rejection came from the legacy `laion-vit-b32-paired-v1` profile check, which requires qualified `local-openclip-hybrid` provenance. The CPU worker runs classification and saves its results under `local-openclip-cpu-v5`. It accepts no paired-encoding operation, and the API registers no CPU embedding encoder. A successful classification and owner confirmation therefore supply no qualified visual and text pair. [Embedding API contract](../api/product-ai-analysis-contract.md) · [CPU qualification scope](hackathon-h2-ai-product-studio.md)

The focused correction returns **503 `EMBEDDING_UNAVAILABLE`** for a current confirmed CPU analysis with a ready image. True revision conflicts, owner and image checks, and legacy profile validation retain their existing behavior. The embedding and market-matching suites passed **72 tests** with an existing Starlette deprecation warning. The running servers were preserved, so the new status was verified by targeted tests and the current API still serves the previous response. Public discovery remained **HTTP 200**. Indigo Wave Batik Scarf was outside the rehearsal.

To enable genuine generation, qualify a supported paired runtime against the retained profile using approved fixtures. Verify both prepared-image and confirmed-text inputs, finite 512-dimensional unit-normalized outputs, vector parity and ranking. If parity fails, qualify a separately versioned profile and isolate its vectors. Then enable the qualified encoder and verify persistence and replay with a fictional draft. Strict hybrid market matching additionally needs rights-eligible market vectors under a compatible profile and route integration that supplies them to the ranking engine. A qualified owner pair satisfies only the product-side prerequisite. [Embedding provenance](functional-recovery-r5-ai-studio-vectors.md) · [Market matching integration evidence](phase-13-1-critical-functionality-recovery.md)

### CPU paired-encoder feasibility

**Two-fixture CPU feasibility passed. Encoder activation remains gated.** A read-only check of the fictional `textile-bag` and `plain-fabric` fixtures recovered both genuine legacy pgvector pairs and verified the stored profile, confirmed revision, ready source image, prepared RGB hash, and canonical text hash. The legacy replay had previously reproduced the bag pair within `1.44e-8` per visual component and `4.72e-9` per text component. The CPU probe verified the pinned artifacts and used Torch `2.13.0+cpu`, Transformers `5.10.1`, `CLIPTokenizer`, projected `pooler_output`, and FP32 L2 normalization. It checked the CPU runtime tag on both responses. The retained profile records the legacy CUDA runtime. [Legacy readback](phase-13-1-critical-functionality-recovery.md#ai-startup-and-application-workflow) · [CPU runtime](hackathon-h2-ai-product-studio.md)

The first attempt stopped at **3,888 MiB free**. On the approved retry, Windows reclaimed resident pages from browser and editor subprocesses without closing them. The probe started at **4,698 MiB free** and measured **4,228 MiB** and **4,748 MiB** before dispatch, above the existing **4,096 MiB** offline floor. Both paired workers completed inside the existing 24-second deadline, in **9.327 s** and **9.066 s**, with peak working sets of **840 MiB** and **841 MiB**. All four vectors had 512 finite components and unit norm within `3.5e-8`.

| Fictional fixture | Visual max component delta | Text max component delta | Visual cosine | Text cosine |
| --- | ---: | ---: | ---: | ---: |
| Textile bag | `8.23066093e-7` | `3.26021957e-7` | `0.999999999985` | `0.999999999999` |
| Plain fabric | `1.06765594e-6` | `2.23843035e-7` | `0.999999999981` | `0.999999999999` |

All eight comparisons preserved the retained rank order across the two candidates for visual-to-visual, visual-to-text, text-to-visual and text-to-text queries. The wider qualification below used the frozen relevance judgments. Before enabling writes, the application and database must also record and validate the actual CPU encoder provenance while preserving the legacy rows. The current insert guard accepts only `local-openclip-hybrid`. Genuine Product Intelligence generation, persistence and replay remained blocked. The previous 72 targeted passes were reused. The application and Supabase stayed running, and public discovery returned **HTTP 200**. [Profile and insert guard](../../supabase/migrations/20261210100000_create_product_embeddings.sql) · [Retained evaluation requirements](functional-recovery-r5-ai-studio-vectors.md)

Strict hybrid matching additionally needs rights-cleared compatible market evidence vectors and route integration that passes the owner and evidence vectors into ranking. [Market route](../../backend/app/api/routes/market_intelligence.py)

### CPU paired-embedding retrieval qualification

**FAIL on both approved retrieval thresholds.** The serial CPU run completed all **21 of 21 queries** using the pinned checkpoint, fixture inputs, judgments and exact retrieval block from the frozen scorer. It checked the prepared hashes and both modality outputs on every case. All 42 vectors were finite and 512-dimensional, with a maximum unit-norm error of `1.71e-7`. Worker latency ranged from **7.352 to 9.507 seconds** with an **8.000-second median**, under the existing 24-second deadline. The lowest pre-dispatch RAM reading was **4,159 MiB**, and peak worker working set was **842 MiB**. The run was offline and wrote only local evidence files. [Frozen protocol](phase-08-final-verification.md#independent-fictional-technical-holdout) · [CPU qualification results](../../backend/test-results/studio-acceptance/cpu-frozen-retrieval-20261218T003441Z/results.json)

| Retrieval signal | Relevant results in the top five | Recall@5 | Required | Verdict |
| --- | ---: | ---: | ---: | --- |
| Image to image | 31/42 | 0.7381 | ≥0.75 | FAIL |
| Image to text | 14/42 | 0.3333 | ≥0.65 | FAIL |
| Frozen metadata baseline | 41/42 | 0.9762 | Reference | — |

Image-to-image fell one relevant result short of the threshold. Image-to-text fell 14 short, with zero relevant top-five results across the fabric, hanging and table runner families. The two-fixture vector parity result still stands. The retained CUDA record has no completed frozen rankings, so this run cannot attribute the misses to the CPU runtime change. To distinguish a runtime regression from model or text-representation quality, compare the same frozen cases with the legacy CUDA encoder when it can run within its existing limits. Any revised CPU candidate must pass both original gates on the unchanged judgments before enabling writes. A separate profile can record genuine CPU provenance and isolate its vectors, but it cannot address this retrieval shortfall by itself.

No encoder integration or forward migration was prepared or applied because the qualification failed. The current Product Intelligence write restriction still applies. Genuine persistence and replay remain pending. Recognition quality was outside this targeted retrieval run. Public discovery was rechecked at **HTTP 200**.

## Website-wide frontend acceptance review

The pass began with a 50-view Chromium sweep on the existing local stack. The final pass covered **66 desktop, tablet and mobile view checks** with one primary heading and a main landmark, expected response status and no horizontal overflow. The welcome, registration, verification, recovery, role portal and development preview routes were included. English, Sinhala and Tamil screens were reviewed, along with light and dark appearances. The existing demo Artisan already had a business, so onboarding correctly redirected to the workspace. Its form and the verification and recovery flows also passed focused component tests.

| Area | Delivered and checked |
| --- | --- |
| Public and authentication | Applied the shared midnight-blue palette to the remaining app surfaces and added localized 404 and route recovery screens. Directory loading, retry and reset preserve the public shell. Public navigation links to the role chooser and approved artisan directory. All six original hero photos loaded through the carousel controls, and reduced-motion playback remained disabled. |
| Artisan | Standardized public links and workspace breadcrumbs and constrained pre-onboarding account navigation to available actions. Reviewed the overview, catalogue, new and edit forms, Studio, market and pricing views, readiness, Consultant and history, portfolio and preview, account, settings and business profile. The shared photograph component now distinguishes loading from missing media and resets when the selected source changes. Live pricing returned `100.00` break-even for the entered costs. The live readiness assessment returned HTTP 200 and showed the existing score-withheld state for incomplete evidence. |
| Buyer | Gallery filters can be cleared from the active results and retain their search scope on retry. A product card opens its exact published showcase item using the approved public image identifier. Authenticated photos loaded and search, empty results, saved view and account navigation were checked. |
| Operator | Reviewed the overview, evidence, source registry and account with a genuine demo session. Retained-data charts and evidence navigation rendered, and unavailable views retain their selected page when retried. |

ESLint, TypeScript and **62 focused frontend tests** passed. The running frontend and public discovery returned HTTP 200. The final browser checks used genuine demo sessions and performed no catalogue or publication edits. The H3 stash and prior publication verification are preserved. [Browser results](../../backend/test-results/h8-7/ux-final/results.json) · [Public](../../backend/test-results/h8-7/ux-final/review-public.png) · [Authentication](../../backend/test-results/h8-7/ux-final/review-authentication.png) · [Artisan](../../backend/test-results/h8-7/ux-final/review-artisan.png) · [Buyer and Operator](../../backend/test-results/h8-7/ux-final/review-buyerAndOperator.png) · [Mobile](../../backend/test-results/h8-7/ux-final/review-mobile.png) · [Tablet](../../backend/test-results/h8-7/ux-final/review-tablet.png)

Developer B retains the qualified Product Intelligence encoder, rights-cleared compatible market vectors for hybrid matching, and enablement of substantive or broader regulatory answers beyond the current Consultant pilot. The frontend displays the existing availability and evidence limits. The approved legacy Artisan rehearsal and the owner's personal acceptance remain open.

## Final platform enhancements and professional reporting · 18 December 2026

**Verdict: PARTIAL PASS overall.** All requested user-facing actions are implemented and the three report types produce downloadable PDFs from the application result snapshots. The Operator's current aggregate contract does not supply granular failed validation checks, field-level missing counts, source-specific observation periods, or live provider health. Those fields remain explicitly unavailable or unassessed. Product Intelligence reporting remains gated by qualification.

The work started on `feature/premium-ui-ux-transformation` at clean commit `cdbebc8`. The original H3 backup stash was present before and after the work. The supplied design brief specified midnight navy, heritage gold, primary blue and emerald. A separate visual reference image was absent from the attachment, so the implementation uses the written palette and the exact shared Lotus Bloom paths.

### Feature acceptance

| Feature | Verdict | Evidence |
| --- | --- | --- |
| Shared A4 PDF system | PASS | Dedicated branded documents, selectable text, embedded Geist and Noto variable font data, source values, automatic pagination, repeated table headers, unique UUID references, UTC timestamps, recipient-use footer and page totals. All eight sample pages were rendered and inspected. |
| Artisan Pricing Analysis PDF | PASS | Controlled Chromium download with LKR 100.00 declared costs and break-even, LKR 125.00 target, LKR 25.00 derived expected profit, 70/10/20 cost percentages, owner-authorized fictional photograph, and the separately displayed synthetic GBP asking-price evidence. The existing engine supplies the pricing result. |
| Artisan Export Readiness PDF | PASS | Controlled Sinhala download preserved the withheld score at 51% coverage, component weights and measures, criterion states, priorities, market limits and revision references. Available authorized regulatory references are included when returned by the existing assessment. |
| Artisan showcase sharing | PASS | Focused component tests checked the published URL, explicit copy, native sharing, clipboard fallback and the absence of sharing when no public edition exists. Private preview has no public-item share action. |
| Buyer enquiry and product sharing | PASS | Controlled Chromium verified the exact public item anchor in native sharing and the encoded public contact mailto subject/body, including the item link. The withdrawn fixture returned 404 and had no enquiry action. No email was sent. |
| Operator integration status | PARTIAL PASS | The controlled overview rendered all eleven integrations with current protected-request scope, runtime configuration or retained H8.7.1/H6.3/CPU qualification evidence. Current provider checks and timestamps unavailable in the aggregate API remain unknown. No live inference or external integration requests are added on load. |
| Operator data quality PDF and CSV | PARTIAL PASS | Controlled Tamil download and CSV export returned the available source counts, knowledge and trade totals, ingestion runs, quality outcome counts, completeness and missing observations. The fixture yielded 66.7% observed and 85.7% synthetic market completeness, 14 of 15 trade values, and 22 structured CSV records. Detailed field-level missing values and individual failed checks are absent from the API. |
| Operator data freshness | PARTIAL PASS | The source registry displays the last successful recorded run and its age relative to the snapshot, plus a successful ingestion start from the available recent runs. The completion projection can include validation and inspection runs, so an ingestion completion, observation age, verification time and policy classification remain unknown when unavailable. World Bank retrieval is shown separately. |
| Future Product Intelligence PDF | PASS for preparation / BLOCKED for generation | The typed reusable report layout and renderer support future results and sections. A downloadable Product Intelligence result remains gated on Developer B's qualified paired embeddings, compatible market evidence, hybrid route integration and actual AI results. |

### Implementation and verification

The new `POST /api/reports` route reuses the admitted session, Operator workspace access and owner-scoped product reads. It validates a bounded report payload, checks applicable product and business revisions, obtains an authorized product image through the existing private API, and generates a private, no-store PDF attachment. It renders a dedicated document using the existing Playwright 1.65.2 Chromium installation, which is now declared as a frontend runtime dependency. The bundled OFL-licensed Geist and Noto Sans Sinhala/Tamil fonts supply selectable native-script text. The browser renderer uses escaped report text, embedded font/image data and blocked network requests. No verification signature, badge, QR service or invented company details are included. For the local development runtime, install Chromium with `npx.cmd playwright install chromium` from `frontend/` if it is missing. Hosted authentication remains subject to the existing rollout scope.

The pricing report copies backend totals, break-even and target values. Expected profit is derived with decimal-safe arithmetic from the returned target less the declared costs and proportional fee. Asking-price evidence uses the matching current comparison results and its own currency. The readiness report copies the actual score, coverage, market evidence and actions. The Operator report and spreadsheet use only the aggregate dashboard projection, retain observed/synthetic classifications, and escape spreadsheet formula prefixes and CSV delimiters. No backend code, database migrations, AI provider internals or owner catalogue records were changed.

| Verification | Observed result |
| --- | --- |
| Frontend targeted Vitest | **81 passed** across 9 files, including existing readiness, portfolio, publication and pricing contracts, new report authorization, formula-injection protection, native share, clipboard, report failure cases and long authorized readiness citation lists. |
| Backend targeted Pytest | **145 passed** across pricing, readiness and portfolio publication. Existing Starlette TestClient deprecation warning. |
| Four isolated Chromium cases | **4 passed**, followed by a passing focused Operator freshness recheck. Actual report route downloads were exercised using controlled fictional backend and authentication responses on port 3216. The existing exact-origin pricing and assessment POSTs were stubbed on the spare test port to preserve the running demo and production origin checks. Buyer access to the Operator report returned 403. |
| PDF artifact inspection | Pricing 3 A4 pages, readiness 3 A4 pages, data quality 2 A4 pages. PyMuPDF verified reference and page counter on every page, extractable content in all three scripts, the pricing image and key values. Visual review of all eight rendered pages found intact tables, chart bars and pagination. |
| Responsive review | 375px pricing, Buyer, Operator integration and sources in dark mode; 768px Sinhala readiness in dark mode; 1440px pricing and Operator quality in light mode. Existing layout checks reported no horizontal overflow. |
| Static checks | Frontend ESLint, TypeScript and production build passed. Git whitespace check passed. Existing development-mode image LCP and React script-tag warnings appeared during the withdrawn public page exercise. |

The generated reports and captures are local ignored evidence in `frontend/test-results/final-enhancements/`. They contain isolated fictional values, including synthetic market comparisons. [Pricing PDF](../../frontend/test-results/final-enhancements/pricing.pdf) · [Readiness PDF](../../frontend/test-results/final-enhancements/readiness.pdf) · [Data quality PDF](../../frontend/test-results/final-enhancements/data-quality.pdf) · [CSV](../../frontend/test-results/final-enhancements/data-quality.csv) · [Artifact verification](../../frontend/test-results/final-enhancements/pdf-verification.json)

[Pricing pages](../../frontend/test-results/final-enhancements/pricing-review.png) · [Sinhala readiness pages](../../frontend/test-results/final-enhancements/readiness-review.png) · [Tamil data quality pages](../../frontend/test-results/final-enhancements/data-quality-review.png) · [Pricing mobile](../../frontend/test-results/final-enhancements/final-pricing-mobile.png) · [Pricing desktop](../../frontend/test-results/final-enhancements/final-pricing-desktop.png) · [Readiness tablet](../../frontend/test-results/final-enhancements/final-readiness.png) · [Buyer enquiry](../../frontend/test-results/final-enhancements/enquiry-full.png) · [Integration status](../../frontend/test-results/final-enhancements/integration-full.png) · [Source freshness](../../frontend/test-results/final-enhancements/freshness-full.png) · [Operator exports](../../frontend/test-results/final-enhancements/quality-desktop.png)

### Changed files

| Area | Files |
| --- | --- |
| PDF and CSV | `frontend/src/app/api/reports/route.ts`, `frontend/src/features/reports/{contract,pdf}.ts`, `frontend/src/features/reports/{report-button,csv-button}.tsx` |
| Shared brand and sharing | `frontend/src/components/shared/{lotus-mark.ts,lotus-bloom.tsx,share-link.tsx}` |
| Artisan pricing and readiness | `frontend/src/features/market-intelligence/{pricing,pricing-report,workspace}.tsx`, `frontend/src/features/export-readiness/{page,results,workspace}.tsx`, `frontend/src/app/(application)/products/[productId]/market-intelligence/page.tsx` |
| Publication and Buyer | `frontend/src/features/portfolio/{publication-controls,collection-editorial,product-enquiry}.tsx`, `frontend/src/features/portfolio/enquiry-mailto.ts`, `frontend/src/app/(application)/portfolio/page.tsx`, `frontend/src/app/showcase/[slug]/page.tsx`, `frontend/src/features/dashboard/buyer-gallery.tsx` |
| Operator | `frontend/src/features/dashboard/{operator-dashboard,operator-evidence}.tsx` |
| Localization and runtime | `frontend/src/app/layout.tsx`, `frontend/src/features/auth/components/auth-intl.tsx`, `frontend/src/i18n/messages/{en,si,ta}.json`, `frontend/{next.config.ts,package.json,package-lock.json}` |
| Verification | `frontend/playwright.{dashboards,market}.config.ts`, `frontend/tests/{dashboards/actors,market/workspace,readiness/workspace}.spec.ts`, `frontend/tests/components/{export-readiness,portfolio,publication,report-sharing}.test.tsx`, `frontend/tests/unit/{report-route,reports}.test.ts` and this acceptance report |

Developer B's outstanding dependencies remain paired embedding qualification and persistence, the compatible rights-cleared marketplace vector corpus, strict hybrid retrieval integration, actual Product Intelligence results, external marketplace APIs, broader regulatory evidence, and current provider health. The aggregate dashboard would need an approved read-only projection expansion for detailed field-level missing counts, individual quality failures, precise ingestion completions, verification timestamps and observation-period freshness. Those backend work items and the hosted rollout remain outside this scoped frontend task.

## Final PDF reporting and multilingual download refinement · 18 December 2026

**Verdict: PASS for the requested refinement.** The owner approved the earlier report design. This follow-up preserves the shared A4 Chromium renderer, Lotus Bloom mark, navy-and-gold branding and existing authentication and owner-revision checks.

All three available report actions use a shared accessible language dialog. English, Sinhala and Tamil are selectable independently of the website locale. The dialog defaults to the current website language each time it opens. Its controls use the established theme and modal primitives. The selected dictionary localizes a report from the existing pricing result, readiness assessment or Operator snapshot. The PDF is generated on the existing protected report route. Dialog state remains local, generation is guarded against duplicate requests, and success, error and loading feedback use the website language. Download filenames include the selected language code and full unique reference.

The renderer now includes a localized report type badge, a concise reference alongside the full identifier, localized UTC dates and 24-hour timestamps, three-column KPI cards, proportional table columns, readable status colours, numbered actions, clearly labelled fictional evidence and localized page footers. The report date formatter uses the existing dictionaries with localized month labels. The controlled Chromium build lacked Sinhala date-format locale data, so the shared formatter avoids the English-date fallback and produces the same UTC representation on client and server. Short content sections stay together when they fit, long tables paginate with repeated headers, and Tamil status values can wrap inside the available column width.

### Nine-language-combination verification

| Report | English | Sinhala | Tamil |
| --- | --- | --- | --- |
| Pricing Analysis | [2 pages](../../frontend/test-results/report-refinement/pricing-en.pdf) | [2 pages](../../frontend/test-results/report-refinement/pricing-si.pdf) | [2 pages](../../frontend/test-results/report-refinement/pricing-ta.pdf) |
| Export Readiness | [2 pages](../../frontend/test-results/report-refinement/readiness-en.pdf) | [2 pages](../../frontend/test-results/report-refinement/readiness-si.pdf) | [3 pages](../../frontend/test-results/report-refinement/readiness-ta.pdf) |
| Data Quality | [2 pages](../../frontend/test-results/report-refinement/data-quality-en.pdf) | [2 pages](../../frontend/test-results/report-refinement/data-quality-si.pdf) | [2 pages](../../frontend/test-results/report-refinement/data-quality-ta.pdf) |

All nine PDFs were downloaded from the protected route in controlled Chromium browser sessions. The same fictional snapshot was used for all three languages of each report. The run verified language-specific attachment filenames, unchanged site language and locale cookie, reset to the site-language default when reopened, keyboard radio selection, Escape dismissal and focus restoration. Selecting and downloading a report made no other mutating requests.

Pricing remained LKR 100.00 declared costs and break-even, LKR 125.00 target and LKR 25.00 derived expected profit. The cost breakdown and synthetic GBP comparison values matched in every language. Readiness retained the withheld score, 51% coverage, all criterion states and the regulatory limitation. Operator reports retained identical aggregate counts, quality statuses, source eligibility, completeness percentages and unknown-data disclosures. The browser assertions compared numeric and currency tokens, report structure, chart values, status classifications, references and evidence limitations across the three languages.

PyMuPDF extracted all **888 checked text fields** from the nine final documents and confirmed A4 dimensions, full identifiers, concise references, localized recipient footers and page counters. The **19 rendered pages** were visually reviewed, with zero missing checked fields, Unicode replacement characters or text outside the page bounds. Pricing reduced from the approved three-page specimen to two pages in each language. English and Sinhala readiness fit in two pages after spacing adjustments. Tamil readiness uses three pages to retain readable wrapped content. The layouts use automatic pagination.

[Pricing visual review](../../frontend/test-results/report-refinement/pricing-all-languages.png) · [Readiness visual review](../../frontend/test-results/report-refinement/readiness-all-languages.png) · [Data Quality visual review](../../frontend/test-results/report-refinement/data-quality-all-languages.png) · [PDF verification results](../../frontend/test-results/report-refinement/verification.json)

[Mobile Tamil dialog](../../frontend/test-results/report-refinement/data-quality-dialog-en.png) · [Tablet English dialog](../../frontend/test-results/report-refinement/pricing-dialog-si.png) · [Desktop Sinhala dialog](../../frontend/test-results/report-refinement/readiness-dialog-ta.png) · [Light-theme pricing dialog](../../frontend/test-results/report-refinement/pricing-dialog-light.png) · [Light-theme Operator dialog](../../frontend/test-results/report-refinement/data-quality-dialog-light.png)

| Check | Result |
| --- | --- |
| Affected frontend Vitest | **38 passed** across 5 files, including independent language selection, duplicate-request prevention, cancellation, localization parity, UTC date formatting, report validation and authorization. |
| Controlled Chromium | **3 passed** across the three report workspaces, generating nine language combinations. **1 additional readiness case passed** following the final pagination refinement. Report downloads used the real PDF route with controlled authentication and data responses. The spare-port pricing and assessment inputs reused the existing fixture interception. |
| Responsive and keyboard review | 375px, 768px and 1440px report dialogs in dark mode, plus light-mode Pricing and Operator dialogs. Native radio selection and Escape/focus restoration passed. |
| Static checks | ESLint, TypeScript and Git whitespace checks passed. Git reported its usual Windows LF/CRLF normalization warnings. |

Changes are focused in the report contract, localization helper, dialog and PDF renderer under `frontend/src/features/reports/`, the pricing, readiness and Operator report builders, their client-provider message selections, the three message dictionaries and affected tests. The approved previous artifacts remain in `frontend/test-results/final-enhancements/`. The new nine reports and visual evidence are ignored in `frontend/test-results/report-refinement/`. The branch remains at `cdbebc8` with the H3 backup stash at `e1c4a9b90dd9b5b26d1bcde7a42001d4dc1f0c46`. The changes remain uncommitted. Existing Operator aggregate-data limitations and Product Intelligence qualification gates still apply, with the shared dialog available to the future qualified report implementation.


## Premium marketplace and sandbox purchasing integration

The marketplace branch extends the existing Buyer gallery, approved publication workflow, and the Artisan and Operator workspaces with a single-product demonstration order. The new private marketplace migration, PayHere sandbox adapter, API contracts, actor-scoped order lists, multilingual order confirmation and evidence inventory are documented in [Premium marketplace and sandbox purchasing](premium-marketplace-sandbox.md).

Controlled PostgreSQL and Chromium fixture verification passed the owner/order boundaries, price and quantity checks, duplicate protection, notification-state handling, responsive marketplace screens and fictional PDF generation. Genuine PayHere sandbox transaction verification and shared Supabase application integration remain blocked pending separately approved merchant configuration, a reachable notification endpoint, migration application and restricted payment-role provisioning. The publication still supports one approved photo per product. The original H3 backup stash and the approved landing experience are preserved.

At the implementation-stage review, the repository was on `feature/premium-marketplace-checkout` at `19b8252` with reviewable uncommitted changes. The subsequent implementation commit and local integration are recorded below.

## Premium marketplace local integration and acceptance at 818f336

**Local integration: PASS. Overall marketplace acceptance: PARTIAL PASS.** The owner approved applying only forward migration `20261218100000` to the verified loopback Docker Supabase project. A private logical backup was validated, the migration rehearsal rolled back, and the reviewed migration plus ledger entry committed together. The ledger has 22 versions. Existing actor, catalogue, publication, image, Storage and migration record fingerprints matched both after migration and after the genuine browser workflow. Two fictional actors and their single product, offer and pending order were retained. The original stash is intact.

The owner supplied the existing publication reader credential in a secure prompt. The reviewed local application listeners restarted successfully with the pinned demo runtime and PayHere explicitly disabled. Genuine Artisan/Buyer/Operator authentication, UI price approval, gallery and detail rendering, quantity checkout, exact-price and duplicate-order enforcement, both actor order lists, monitoring, foreign account/PDF denial, and independent English, Sinhala and Tamil confirmation downloads directly from My Orders under View details all passed. Targeted verification recorded 126 backend tests passed, 25 frontend tests passed and 10 live browser stages passed. The one fictional order remains pending at LKR 2500.00 for two units, with no provider transaction reference. Genuine PayHere verification and verified-payment fulfilment remain BLOCKED pending authorized sandbox configuration and a reachable callback. Existing AI artifact checks and route availability passed; new inference was outside this task.

See the [detailed local integration and acceptance evidence](premium-marketplace-sandbox.md#local-integration-and-acceptance-at-818f336), including the actual screenshots, PDF files, migration preservation comparisons, fixture manifest and regression results. Local application integration is complete. Hosted rollout, provider verification and multi-photo publication remain separate qualification work. No database reset or remote migration occurred during local integration. Documentation-only finalization follows separately, with no merge authorized.
