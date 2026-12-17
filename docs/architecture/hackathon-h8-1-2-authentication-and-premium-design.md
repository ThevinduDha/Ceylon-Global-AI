# H8.1 and H8.2 · Authentication and premium blue foundation

Work started on clean `feature/premium-ui-ux-transformation` at `24918f1`. H8 uses the existing local Auth provider, server actor assignments and seeded demo accounts. The approved six-slide landing hero, publication consent, database migrations, AI workflows and business calculations remain as established. [H7 runtime evidence](hackathon-h7-8-9-refinement-and-demo-switching.md#manual-runtime-recovery-at-4158db9)

**H8.1 PASS** for the local authentication scope. **H8.2 PASS** for implementation and browser verification. Visual acceptance remains with the project owner.

## Authentication

- The workspace chooser distinguishes Artisan Atelier, Global Buyer Gallery and Data Operator. Each role has a password sign-in path. Artisan and Buyer can register and verify by email. Password recovery keeps the address and opens the code and reset fields in the same screen. The separate reset route remains available for an existing code.
- **Try demo** uses the existing encrypted vault indirectly through the server process. The browser sends only a fixed portal and intent. Supabase checks the password and issues a genuine session. The application verifies the provider-managed fixture identity and server-assigned actor before setting cookies. Existing sessions use **Switch workspace** or ordinary sign-out.
- Demo entry and switching require the explicit local flag, development mode, the pinned Next.js listener bound to `127.0.0.1:3000`, the canonical `localhost:3000` browser origin and host, the loopback Auth and API endpoints and server-held fixture credentials. Demo actions retain existing throttling, session revocation, history revalidation and role boundaries. Hosted mode and alternate listener/origin configurations fail closed. Operator registration remains unavailable.
- OTP-free registration was evaluated and left outside the auth contract. The current email proof binds the pending intent to the provider-created identity before assigning its role. An OTP-free path would need a distinct trusted provisioning workflow and a new identity proof. Direct access to the existing approved fixtures provides the intended demo convenience. Regular verification remains in place.

## Design foundation

- Standalone portal cards and auth share a midnight-blue canvas, clear primary actions and rounded surfaces. Artisan and Buyer sign-in use their existing illustrative brand photos. Operator sign-in uses a cyan/violet treatment. Geist and the existing Sinhala and Tamil fonts carry through the internal UI.
- The workspace uses shared navy sidebar and toolbar surfaces, a role-tinted active state, keyboard-accessible desktop collapse and mobile drawer, and the existing appearance, locale and account controls. Dark is the default for a new browser. Light, system and previously saved preferences remain available.
- Shared tokens cover controls, fields, cards, popovers, status colors and charts. Metric cards use gradient icon containers and prominent values from the existing data. Charts retain the accessible data table and use shared tooltip, axis and series styles. Motion observes reduced-motion preferences. H8.3–H8.6 own the individual dashboard and tool redesigns.

## Inspect the local site

With the existing Docker Supabase services running, open two PowerShell terminals at the repository root. The prepared Windows account has access to the encrypted runtime vaults and existing profile credential.

```powershell
# API terminal
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\backend\scripts\start_hackathon_demo.ps1 -Mode Api -ActorRuntime

# Frontend terminal
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\backend\scripts\start_hackathon_demo.ps1 -Mode Frontend -ActorRuntime -EnableActorSwitching
```

Open `http://localhost:3000/portals` in a signed-out browser and select **Try demo**. Use **Switch workspace** to inspect the other roles. Use the account menu to sign out, or choose **Sign in** for a normal email/password session. Omit `-EnableActorSwitching` for a normal local startup. An occupied app port means a listener is already running. Use the existing listeners or first stop the corresponding foreground terminals. [Full startup and private sign-in](../deployment/hackathon-demo-runbook.md#multi-actor-startup-and-switching)

## Verification and screenshots

| Check | Result |
| --- | --- |
| Prepared stack in Chromium | Normal password login and UI logout passed independently for Artisan, Buyer and Operator. The permitted workspace API returned 200 and the other role APIs returned 403. Buyer and Operator could not read the Artisan catalogue. The dashboard showed the existing catalogue, Buyer listing and Operator evidence. |
| Demo entry and switching | One-click Artisan entry used a genuine Supabase password session. The browser request contained only the intent and portal. Artisan → Buyer → Operator → Artisan passed on the same tab. Supabase rejected the previous refresh tokens and FastAPI rejected the previous access tokens. The existing identity matched across normal sign-in and demo access. |
| Availability gates | The alternate local hostname hid the demo buttons and a callback request with that host returned 404. Production hid demo entry, rejected the callback and returned 404 on Operator registration. Focused callback tests covered disabled flags, non-loopback binding and provider, existing-session conflicts, and target-role rejection. |
| Responsive and localized UI | Desktop rail collapse, mobile drawer focus and dismissal, dark default and persisted light mode passed in Chromium. Six production Playwright cases covered phone and desktop, including Sinhala and Tamil portal headings and slideshow navigation and fallback. |
| Regression checks | ESLint, TypeScript, the Next.js production build, 67 focused frontend tests and 32 backend actor tests passed. The backend reported the existing Starlette TestClient deprecation warning. Git whitespace passed with CRLF conversion notices. Exact vault/password checks passed against changed files and generated browser JavaScript. |

The captured views include the chooser and all three logins on desktop and mobile, registration and recovery, all three genuine workspaces, the collapsed desktop rail, mobile drawer, workspace switcher and light appearance. [Screenshot directory](../../backend/test-results/h8-1-2/screenshots/) · [Desktop chooser](../../backend/test-results/h8-1-2/screenshots/portals-desktop-dark.png) · [Mobile chooser](../../backend/test-results/h8-1-2/screenshots/portals-mobile-dark.png) · [Mobile navigation](../../backend/test-results/h8-1-2/screenshots/workspace-artisan-mobile-drawer.png)

## Remaining limits

Anonymous discovery returned 503 on the prepared host. Public publication media still requires the approved reader credential from the H7 runbook. The H7.1 technical PARTIAL PASS and legacy Artisan rehearsal checks remain open. Registration and OTP recovery regressions used focused tests and the retained H7 live Mailpit evidence. This cycle reused the seeded accounts, ran no inference, and made no database migration or provisioning changes. The original H3 stash remains at `e1c4a9b`. Changes remain uncommitted at `24918f1` and are ready for owner review.

## Changed-file inventory

| Area | Files |
| --- | --- |
| Route and demo boundary | `frontend/next.config.ts`, `frontend/src/app/auth/callback/route.ts`, `frontend/src/features/auth/server/demo-switch.ts` |
| Authentication UI | `frontend/src/app/portals/page.tsx`, `frontend/src/features/landing/components/{actor-portals.tsx,actor-portals.css}`, `frontend/src/features/auth/components/{actor-auth.css,auth-shell.tsx,auth-preview.tsx,demo-entry-button.tsx,forgot-password-form.tsx,live-auth.tsx,login-entry.tsx,login-form.tsx,registration-flow.tsx,registration-form.tsx,reset-password-form.tsx}` |
| Shared visual system | `frontend/src/app/{globals.css,premium.css}`, `frontend/src/components/theme/theme-provider.tsx`, `frontend/src/components/shared/metric-card.tsx`, `frontend/src/features/dashboard/{actor-workspace.css,business-overview.tsx,dashboard-chart.tsx,operator-dashboard.tsx}` |
| Navigation and locale | `frontend/src/features/workspace/{demo-actor-selector.tsx,workspace-navigation.tsx,workspace-shell.tsx,workspace.css}`, `frontend/src/i18n/messages/{en,si,ta}.json` |
| Tests and handoff | `frontend/tests/{components/auth-verification-recovery.test.tsx,e2e/actor-portals.spec.ts,unit/auth-callback.test.ts}`, this report, the development roadmap and the demo runbook |
