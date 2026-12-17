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
