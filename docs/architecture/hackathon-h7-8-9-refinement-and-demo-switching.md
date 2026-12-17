# H7.8 and H7.9 · Premium refinement and demo actor switching

Issue #52 started from a clean `feature/multi-actor-auth-premium-ui` at `27e94f6`. The original H3 stash was present. This work builds on the H7.1 technical **PARTIAL PASS** and the accepted H7.2–H7.7 evidence. [Actor authentication](hackathon-h7-1-multi-actor-authentication.md) · [Landing and login](hackathon-h7-2-3-landing-and-login-ui.md) · [Dashboards](hackathon-h7-4-7-multi-actor-dashboards.md)

**H7.8 PASS** for the scoped visual refinement. **H7.9 PASS** for the explicitly enabled local demo flow. The deferred final rehearsal checks remain open.

## Visual refinement

- Kept the approved six-slide landing hero and existing brand assets. Refined the shared login panel while preserving the Artisan photography, Buyer still life and Operator treatment.
- Matched workspace toolbar surfaces and sidebar hover and selected colors to each actor. The existing sidebar controls, localized navigation and reduced-motion behavior carry through to the Artisan AI and business tools.
- Adjusted dashboard chart height to the measured series, improved axis contrast and number alignment, and clarified tooltip and table presentation. Values still come from the existing owner, gallery and retained evidence contracts.
- Gave the lead Buyer and directory images loading priority and retained stable card geometry and a localized image fallback. Kept approved showcase image proportions and applied the shared corner radius. The fictional Artisan products and approved Buyer listing were used as retained. Publication consent and AI workflows were preserved.

## Demo sessions

The switcher uses the existing Windows user-encrypted vault and dedicated loopback Next.js process. Its launcher flag defaults to off. The callback requires development mode, the exact localhost browser origin and host, loopback Auth and API endpoints, and all three server-side credentials. The app verifies the current account’s provider-managed fixture marker, fixed demo alias, ordinary password session and PostgreSQL actor before it can switch. The workspace blocks embedding on the actor routes.

The callback revokes the current local Supabase session, clears its cookie chunks and verifies the old bearer is no longer admitted. It then signs in with the selected fixture’s password and checks both its provider identity and its database role before setting fresh cookies. The toolbar shows localized progress or a recovery action. A full document replacement drops the old Next.js client state and restored browser history snapshots revalidate before displaying content. Open workspace tabs receive a same-origin revalidation signal where BroadcastChannel is supported. The flow uses the existing server role map and account-state redirects. Ordinary portal sign-in remains available.

## Startup

Use the prepared Windows account, existing Supabase stack and two PowerShell terminals at the repository root. Load the H7.1 vault and coordinator in each terminal. In the API terminal, load the existing profile, actor lookup, enrolment, Buyer and Operator runtime credentials. Supply the existing publication reader credential to exercise public discovery and media. The runbook provides the exact PowerShell and hidden prompt. [Multi-actor startup commands](../deployment/hackathon-demo-runbook.md#multi-actor-startup-and-switching)

```powershell
# API terminal after loading the runtime credentials
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\backend\scripts\start_hackathon_demo.ps1 -Mode Api

# Frontend terminal after loading the actor flag and coordinator
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\backend\scripts\start_hackathon_demo.ps1 -Mode Frontend -EnableActorSwitching
```

Start at `http://localhost:3000/login/artisan` with the existing `artisan@demo.example` account. Use **Switch demo actor** in the workspace toolbar. Launch without `-EnableActorSwitching` to use ordinary portal sign-in only.

## Verification

| Check | Observed result |
| --- | --- |
| Static and production | ESLint, TypeScript, Next.js production build and PowerShell launcher parsing passed. |
| Frontend regressions | 45 focused Vitest cases passed. The Business Overview fixture now tests owner aggregates independently of its paginated catalogue, replacing a stale first-page total assertion. |
| Backend actor and dashboard boundaries | 32 focused Pytest cases passed. Starlette reported the existing TestClient deprecation warning. |
| Controlled Chromium | 29 Playwright cases passed. The 18 portal cases covered phone and tablet, keyboard, reduced motion and localization. Six dashboard cases covered tablet and desktop, including rail and drawer behavior, chart rendering, and Buyer save and withdrawal states. Five public directory and showcase cases covered routing, image fallback, three locales, both themes and responsive layouts. The browser emitted the existing development script-render and lazy-image LCP hints. The Windows Playwright listeners required explicit shutdown after the cases completed. |
| Genuine enabled switching | Artisan → Buyer → Operator → Artisan in one Chromium workspace. Each new session admitted only its assigned role. The prior provider bearer and refresh token failed after every switch. Other actor portal routes returned 404, and the legacy Artisan route redirected unauthorised actors to sign-in. Buyer and Operator received 403 on the private catalogue API. Back navigation did not display the prior Buyer or Operator workspace. |
| Genuine disabled switching | The selector was absent, the callback returned 404, and the same Artisan session remained admitted. |
| Browser privacy and Git | The switch request carried the intent and portal only. The password scan covered browser HTML, cookies and Web Storage in the enabled rehearsal. Exact vault values were absent from changed files and frontend JavaScript. Git whitespace passed, with CRLF conversion notices on three tracked files. |
| Live content | The existing fictional catalogue and Buyer listing rendered. The Operator showed recorded evidence, including 4 eligible sources, 90 retained trade observations and 122 eligible knowledge chunks at the captured snapshot. The Buyer image used the unavailable fallback. Anonymous discovery returned its unavailable state and the showcase rendered without images. |

The genuine captures cover the landing page and three desktop logins, Artisan desktop and selector, Buyer tablet, Operator mobile dark, and the live public directory’s unavailable state. Retained Studio, market, readiness and Consultant captures supported review of the Artisan tools. [Genuine screenshots](../../backend/test-results/h7-8-9/) · [Dashboard fixture screenshots](../../frontend/test-results/h7-4-7-review/) · [Retained Artisan tool evidence](../../frontend/tests/products/test-results/)

The portal Playwright run cleared older ignored captures under `frontend/test-results` when it initialized its default output directory. The prior reports remain tracked. The new genuine captures and the current fixture captures are at the paths above.

The deferred final rehearsal checks remain the approved legacy Artisan’s ordinary login, delivery of that Artisan’s historical owner-only image, anonymous public discovery HTTP with the publication reader configured, and public showcase image delivery with the same credential. H7.1’s technical verdict stays **PARTIAL PASS**. H7.10 remains pending.

## Commit readiness

The scoped changes are ready for project-owner commit review with the publication and legacy-identity rehearsal gates above. The working tree contains 24 modified and five new tracked candidates at `27e94f6`. The original H3 stash remains intact at `e1c4a9b`. The project owner retains Git operations.

## Files for review

| Area | Files |
| --- | --- |
| Local startup and docs | `backend/scripts/start_hackathon_demo.ps1`, `docs/deployment/hackathon-demo-runbook.md`, `docs/architecture/development-roadmap.md`, this report |
| Session and admission | `frontend/next.config.ts`, `src/app/auth/callback/route.ts`, `src/app/layout.tsx`, `src/features/auth/server/admission.ts`, `src/features/auth/server/demo-switch.ts`, `src/features/auth/components/live-auth.tsx` |
| Workspace | `src/features/workspace/demo-actor-control.tsx`, `demo-actor-selector.tsx`, `demo-history-guard.tsx`, `workspace-shell.tsx`, `workspace.css` in the same directory, `src/i18n/messages/{en,si,ta}.json` |
| Visual surfaces | `src/app/artisans/page.tsx`, `src/features/auth/components/auth-shell.tsx`, `src/features/dashboard/{actor-workspace.css,buyer-gallery.tsx,dashboard-chart.tsx}`, `src/features/products/product-media.tsx`, `src/features/portfolio/showcase.css` |
| Targeted tests | `tests/unit/auth-callback.test.ts`, `tests/components/{workspace-account,business-overview}.test.tsx`, `tests/portfolio-assistance/directory.spec.ts` |

Frontend paths after `frontend/next.config.ts` are relative to `frontend/`. Generated evidence is Git-ignored. No database migrations, provisioning, inference, commits or pushes were performed.

## Manual runtime recovery at `4158db9`

The owner’s already-running loopback Supabase, FastAPI and Next.js processes were used for the recovery checks. All three existing vault passwords returned HTTP 200 from Supabase Auth and matched their server-assigned roles through FastAPI. In Chromium, opening a login page with an admitted session still displayed a password form. Submitting the valid Artisan credentials again reproduced the reported message exactly. Next.js rejected the existing session with HTTP 403 before calling Supabase. Login pages now offer **Open your workspace** and **Sign out** when that browser already has an admitted session. A submission from a stale form returns a specific HTTP 409 session conflict. Sessions are still replaced only through ordinary sign-out or the existing restricted demo switch.

Supabase logs showed a `user_already_exists` rejection and successful signup and verification requests. The Next development log contained no matching Auth transport or hydration errors. The running API used the standard local runner with access logging disabled, so its authentication and role decisions were verified directly against live endpoints. A new fictional Buyer registered through the browser, received the six-digit code in Mailpit, verified it without retaining a proof session, and signed in with Buyer-only access. Repeating signup for that confirmed fictional account returned the generic response and generated no additional mail. These are the reproduced failure paths. The original private browser session and attempted registration address were not available for historical attribution.

All three existing portal password logins opened their dashboards. Chromium confirmed the Artisan quick actions, approved Buyer listing and Operator source-permission table. The live Artisan → Buyer → Operator → Artisan switch revoked each previous bearer and refresh token and enforced the three-role access matrix. The new launcher preflight opened the prepared Windows vaults, confirmed the profile credential and located the existing Studio and Qwen artifacts. The running site was retained during verification. The worktree changes were exercised through the existing Next.js development process. [Simplified startup and private sign-in](../deployment/hackathon-demo-runbook.md#multi-actor-startup-and-switching)

Recovery checks passed ESLint, TypeScript, PowerShell syntax, Git whitespace, 48 focused frontend tests, 32 backend actor tests and the real Chromium flows above. Starlette emitted its existing TestClient deprecation warning. The one fictional verification account remains in the local stack. The recovery left existing identities, application data and migrations intact. The authenticated Buyer gallery and Operator overview returned 200. The anonymous directory and the lead Buyer publication image still returned 503. The configured API environment has no publication reader password, and the existing approved reader credential is required to complete those checks. H7.1’s technical **PARTIAL PASS** and deferred final rehearsal checks remain in force. H7.10 remains pending.
