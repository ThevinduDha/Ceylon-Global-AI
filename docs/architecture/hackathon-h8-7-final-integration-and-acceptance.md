# H8.7 · Final integration and acceptance

**Technical verdict: PARTIAL PASS.** One-command startup, reuse and shutdown passed on the prepared Windows host. The public landing and the three genuine demo workspaces passed the scoped browser rehearsal. Live public publication remains blocked by the missing publication-reader credential. H7.10 stays open for the remaining legacy-Artisan verification, owner acceptance and authorized GitHub integration.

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

The prepared API settings reported no configured publication-reader password or signing key. The existing role vaults used by the launcher cover actor admission and dashboard readers. The publication reader has its own authorized configuration. Live anonymous discovery, published showcase delivery, approved photography in both visitor and authenticated Buyer views, and public contact delivery remain deferred. The H4 controlled and genuine runs cover opt-in, direct-link behaviour after opt-out, withdrawal revocation, and owner-only access. This round observed the unavailable publication response and the denial of anonymous private catalogue and draft access. It made no changes to an approved edition, policy, migration or database credential. [Retained delivery and withdrawal evidence](hackathon-h4-feature-api-actor-completion.md#h43-public-artisan-discovery-and-source-verification)

Tracked runtime environment files are sanitized examples. The demo vaults, model artifacts and browser captures are local. The existing illustrative graphics retain their disclosures and the local campaign font retains its adjacent license. Preserve those notices and the recorded source and dataset limits. Public redistribution of datasets, model bundles or new documentary photography requires review of the applicable asset and source records before release. [Photography and source records](design-system.md#premium-photography-standard) · [Hero asset manifest](phase-12-6a-hero-asset-manifest.md) · [Source permissions](phase-07-source-assessment.md)

## Regression and repository checks

| Check | Result |
| --- | --- |
| Frontend | ESLint, production build, route type generation and TypeScript passed. Vitest passed **314 tests in 31 files**. Reused the 65-case H8.6.1 Chromium regression for unchanged frontend code and ran the genuine H8.7 flow above. |
| Backend | Ruff lint and format passed. The full Pytest run passed **1,657** and failed four assertions that still expected the OpenAPI size from before the actor routes. Updated the inventory to 45 paths and 56 operations, and checked that enabling the hybrid vision provider preserves the schema. The focused rerun passed **136 tests**, including all four previously failing cases. The existing Starlette TestClient deprecation warning remains. |
| Git and credentials | Whitespace passed. The local credential check scanned 744 tracked text files, browser bundles, and rehearsal inputs against eight exact vault values and privileged-key patterns. It found zero matches. The original H3 stash was preserved. Work remains uncommitted. |

## H7.10 and owner acceptance

H8.7 reconciles the scoped local browser, startup, session and dashboard checks with H7.10. H7.1 retains its **PARTIAL PASS** because ordinary sign-in and historical owner-only photo delivery for the approved legacy Artisan remain open. Public discovery, showcase and media need the authorized publication reader. H7.10 also needs owner acceptance and explicitly authorized integration with observed GitHub CI. Hosted deployment, commercial and regulatory migrations, broader rights clearance and AI qualification remain separate gates. [H7.10 closure criteria](hackathon-h7-0-multi-actor-ui-ux-specification.md)

For personal acceptance, use the command above, review the approved hero and role pages, and walk the private Artisan, Buyer and Operator flows on desktop and phone. Switch language and appearance once and sign out. If the approved reader is available, restart with the prompt and verify a dedicated fictional publication in an unsigned window and the Buyer gallery. Confirm that its opt-out hides discovery while keeping the direct link, and that withdrawal removes both the direct view and approved media. Record the owner’s UI decision and accepted limitations, then authorize the GitHub actions separately. [Presentation walkthrough](../demo/hackathon-walkthrough.md)

## Changed-file inventory

| Area | Files |
| --- | --- |
| Startup | `backend/scripts/start_hackathon_demo.ps1` |
| Backend regression assertions | `backend/tests/{test_export_response.py,test_hybrid_vision.py,test_local_vision.py}` |
| Documentation | `README.md`, `docs/architecture/development-roadmap.md`, this report, `docs/deployment/hackathon-demo-runbook.md`, `docs/demo/hackathon-walkthrough.md` |
| Local evidence | Ignored `backend/test-results/h8-7/` and `backend/test-results/demo-startup/` |
