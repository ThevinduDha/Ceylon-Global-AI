# Phase 12.6D final visual polish, brand identity and animations

Work started on the clean `feature/full-system-integration` branch at `3dabab7`. The local remote-tracking reference matched HEAD. This pass refined interactions and feedback on the approved landing, authentication and application layouts. [Brand foundation](phase-12-brand-foundation.md) · [Public and authentication redesign](phase-12-6b-public-auth-redesign.md) · [Workspace redesign](phase-12-6c-workspace-redesign.md)

## Heritage logo candidates

The user reviewed the rendered candidates and explicitly selected **Lotus Bloom** as the permanent Ceylon Global AI mark. The original concepts remain visible at `/design-system/brand#marks` in development. The production preview route returns HTTP 404. Each candidate has a horizontal wordmark lockup, a compact emblem and icon specimens on Royal Ivory and Royal Navy at 16px, 24px, 32px and 48px. [Historical side-by-side capture](assets/phase-12-6d-final-visual-polish/01-logo-candidates-and-variants.png)

| Candidate | Refinement |
| --- | --- |
| **Moonstone Arch** | The main lockup keeps the carved threshold arcs and radial detailing. The small mark uses two open arcs and a stronger stroke to preserve the silhouette at favicon size. |
| **Lotus Bloom · Approved** | The main lockup keeps the layered petals. The compact version uses the central petal and outer bowl. Both preserve the approved geometry. |
| **Woven Link** | The compact version strengthens the four interlocking textile strokes and preserves the diamond shape. |

### Production integration

The integration resumed at `3dabab7` and retained the existing 35 tracked changes and 15 additions from the polish pass. The shared brand component now renders Lotus Bloom in the public header and footer, the five authentication pages, the workspace sidebar and mobile drawer, onboarding, and shared design-system examples. The existing wordmark and badge dimensions carry through. SVGs are hidden from assistive technology inside the lockup so the surrounding link label or wordmark supplies the name. Functional language and geographic icons retain their existing meanings and artwork.

The compact browser favicon uses a Royal Navy and Royal Ivory tile that follows the browser colour scheme. The 180px application icon uses the full mark on Royal Navy. The shared lockup uses inverted navigation tiles in dark mode and retains its Antique Gold detail. [Shared lockup](../../frontend/src/components/shared/brand-logo.tsx) · [Approved editable geometry](../../frontend/src/components/shared/lotus-bloom.tsx) · [Favicon SVG](../../frontend/src/app/icon.svg) · [Application icon source](../../frontend/src/app/apple-icon.tsx)

Trademark clearance and registration have not been assessed.

## Public, authentication and workspace polish

| Surface | Implementation |
| --- | --- |
| Landing | Added visible light focus outlines over cinematic imagery and focus underlines in header and footer navigation. Capability card lift runs for hover-capable devices with normal motion. The six steps use a consistent number column and taller title lines. Registration arrow feedback uses a small transform on hover. The five approved studies retain their 3,000ms autoplay and 650ms crossfade. |
| Authentication | Input and select focus outlines remain distinct from error borders. Long validation messages wrap naturally. Shared error and success alerts use semantic side rules. Busy submit buttons keep their contrast and existing localized labels, spinner and disabled semantics. |
| Protected routes | The selected sidebar entry has an independent hover and focus treatment. Market tabs and readiness disclosures use the shared control timing, with inset focus on dense rows. The details content opens immediately. The disclosure chevron animates independently. |
| Menus, dialogs and drawers | Overlays use 220ms opacity and small scale or translation transitions. Trigger-aligned selects open immediately. Standard dialog close buttons have a 44px target and header clearance, and focus follows Base UI's existing rules. |
| Loading and feedback | The Portfolio route shows a localized status with static form and cover placeholders during the route transition. Studio, Consultant and assessment keep their existing response-driven status. Controlled Chromium inspected an in-flight login, validation, recovery success and the Portfolio fallback. |
| Data presentation | Pricing statistics use responsive columns, wrapping labels and tabular values. The five numerical values remain available as text alongside the chart. Readiness disclosure styling changes preserve the existing meter, criteria and action relationships. |

Semantic palette values and typography families are preserved. Motion uses 150ms press feedback, 180ms hover or control feedback, 220ms overlays and the existing 400ms editorial reveal. Focus appears immediately. Reduced motion removes card lift, dialog transitions, disclosure rotation animation and hero autoplay and fades. The browser checks exercise focus, playback boundaries, motion preferences and settled state. [Design system](design-system.md#motion)

## Preservation and limits

The route handlers, authentication logic, API contracts, backend code, 14 SQL migrations, historical evaluation fixtures and approved imagery are preserved. The controlled workflow exercised product and destination handoffs, observed evidence with commercial listings withheld, pricing, Consultant abstention, Readiness score withholding, and the return through the product editor's unsaved-change prompt. The private portfolio preview opened and dismissed the approval dialog. Existing ownership, revision guards, AI confirmation and embedding persistence, source restrictions, calculations and publication remain under their existing contracts. [Cross-module integration](phase-12-cross-module-integration.md)

The protected captures use fictional accounts, products, market data and responses. Public authentication callbacks were controlled in Chromium. Genuine owner sign-in, database and Storage access, AI inference and publishing are outside the evidence for this polish pass. Native-speaker review, hands-on assistive technology review, cross-browser coverage and final technical and visual review of the logo integration remain open. Production performance qualification, including the previously reported private image LCP candidate, is assigned to Phase 12.7.

## Verification results

| Check | Result |
| --- | --- |
| Vitest | 283 passed across 31 files. |
| Chromium production landing, hero and authentication | 8 passed with 6 intentional project-specific skips. Checked playback at the 2,999ms and 3,000ms boundaries through all five slides and the wrap, stable hero geometry, keyboard focus, pause, touch swipe, failed-image handling, reduced motion, 320px reflow and controlled responses across all five account intents. |
| Chromium development brand and workspace shell | 5 passed. Checked small marks on both surfaces, localized layouts and contrast, keyboard and Escape focus, mobile focus containment, resize, and persistent language and appearance. The broader Phase 12.6C shell matrix supplies the prior 200% text evidence. |
| Chromium protected workspaces | 5 passed with controlled Auth and API responses. Checked observed and demonstration states, delayed portfolio loading, modal timing and focus return, revision conflict and retry, stale responses, the integrated dashboard-to-readiness journey, and the editor discard prompt. |
| Chromium mobile accessibility follow-up | 3 passed, including the mobile landing rerun with measured touch targets. Verified the 44px menu and standard dialog close controls, 44px hero next-button height, modal focus handling and semantic contrast in both appearances. |
| ESLint, TypeScript, Next.js production build and Git whitespace | Passed. |

The representative layouts checked were 320px and 375px mobile, 768px tablet and 1440px desktop. Chromium checked English, Sinhala and Tamil with the respective loaded fonts or rendered native-script layouts. The protected Settings scenario verified dark and Tamil persistence after reload and live light/dark system changes. Sampled colour pairs met the browser checks of 4.5:1 for ordinary text and 3:1 for the sampled controls and indicators. The Market and public test listeners required Windows cleanup before the runners exited successfully.

### Approved Lotus Bloom verification

Two focused Chromium scenarios passed. The production-build scenario checked the public header and footer, all five authentication routes, accessible brand-link focus, an identical desktop lockup bounding box across light and dark, and Sinhala and Tamil navigation at 375px without horizontal overflow. Chromium loaded the SVG favicon, rendered it at 16px, 24px, 32px and 48px, and decoded the 180px application PNG from the page's icon metadata. The controlled protected scenario verified the light and dark desktop sidebar, the mobile drawer, and the existing Settings system-theme behavior. The 14 focused Vitest tests passed, as did ESLint, TypeScript, the production build and Git whitespace checks. The existing Phase 12.6D screenshots remain historical review evidence. Set `CEYLON_LOTUS_CAPTURE=1` to regenerate the final integration images.

## Chromium captures

The new captures use the approved imagery. The review can also use the existing [Phase 12.6B public and auth captures](phase-12-6b-public-auth-redesign.md#chromium-review-captures) and [Phase 12.6C workspace captures](phase-12-6c-workspace-redesign.md#chromium-captures) for screens outside this focused set. To regenerate the focused evidence, set `CEYLON_FINAL_POLISH_CAPTURE=1` when running the brand preview, public and auth, and controlled Market workspace specs.

| Screen | PNG |
| --- | --- |
| All three logo candidates, light and dark lockups and four icon sizes | [01-logo-candidates-and-variants.png](assets/phase-12-6d-final-visual-polish/01-logo-candidates-and-variants.png) |
| Production landing, English desktop | [02-public-landing-desktop.png](assets/phase-12-6d-final-visual-polish/02-public-landing-desktop.png) |
| Landing workflow section | [03-how-it-works-desktop.png](assets/phase-12-6d-final-visual-polish/03-how-it-works-desktop.png) |
| Production landing, Sinhala desktop | [04-public-landing-sinhala.png](assets/phase-12-6d-final-visual-polish/04-public-landing-sinhala.png) |
| Login field validation and keyboard focus | [05-login-validation-focus.png](assets/phase-12-6d-final-visual-polish/05-login-validation-focus.png) |
| Login while its controlled callback is pending | [06-login-submitting.png](assets/phase-12-6d-final-visual-polish/06-login-submitting.png) |
| Password reset confirmation from the controlled callback | [07-password-reset-feedback.png](assets/phase-12-6d-final-visual-polish/07-password-reset-feedback.png) |
| Dashboard, light | [08-dashboard-light.png](assets/phase-12-6d-final-visual-polish/08-dashboard-light.png) |
| Dashboard, dark | [09-dashboard-dark.png](assets/phase-12-6d-final-visual-polish/09-dashboard-dark.png) |
| Dashboard with keyboard-opened mobile drawer, 375px | [10-dashboard-mobile-navigation.png](assets/phase-12-6d-final-visual-polish/10-dashboard-mobile-navigation.png) |
| Portfolio during a delayed controlled response | [11-portfolio-loading.png](assets/phase-12-6d-final-visual-polish/11-portfolio-loading.png) |
| Export Readiness, Sinhala, 768px | [12-readiness-sinhala-tablet.png](assets/phase-12-6d-final-visual-polish/12-readiness-sinhala-tablet.png) |
| Dashboard, Tamil, 375px | [13-dashboard-tamil-mobile.png](assets/phase-12-6d-final-visual-polish/13-dashboard-tamil-mobile.png) |
| Approved public header, light | [lotus-public-header-light.png](assets/phase-12-6d-final-visual-polish/lotus-public-header-light.png) |
| Approved public header, dark | [lotus-public-header-dark.png](assets/phase-12-6d-final-visual-polish/lotus-public-header-dark.png) |
| Approved public footer | [lotus-public-footer.png](assets/phase-12-6d-final-visual-polish/lotus-public-footer.png) |
| Authentication, dark | [lotus-authentication-dark.png](assets/phase-12-6d-final-visual-polish/lotus-authentication-dark.png) |
| Protected dashboard sidebar, light | [lotus-dashboard-light.png](assets/phase-12-6d-final-visual-polish/lotus-dashboard-light.png) |
| Protected dashboard sidebar, dark | [lotus-dashboard-dark.png](assets/phase-12-6d-final-visual-polish/lotus-dashboard-dark.png) |
| Protected mobile drawer, 375px | [lotus-workspace-mobile-navigation.png](assets/phase-12-6d-final-visual-polish/lotus-workspace-mobile-navigation.png) |
| Loaded favicon at 16, 24, 32 and 48px and application icon at 180px | [lotus-browser-icon-specimens.png](assets/phase-12-6d-final-visual-polish/lotus-browser-icon-specimens.png) |

## Changed files

The capture table includes the original polish PNGs and the final Lotus Bloom integration PNGs. The following list contains every other changed file. The index is empty and the branch remains at `3dabab7`.

```text
docs/architecture/design-system.md
docs/architecture/development-roadmap.md
docs/architecture/phase-12-6d-final-visual-polish.md
docs/architecture/phase-12-brand-foundation.md
frontend/src/app/(application)/portfolio/loading.tsx
frontend/src/app/apple-icon.tsx
frontend/src/app/design-system/brand/brand-foundation.module.css
frontend/src/app/design-system/brand/heritage-marks.tsx
frontend/src/app/design-system/brand/page.tsx
frontend/src/app/globals.css
frontend/src/app/icon.svg
frontend/src/components/shared/brand-logo.tsx
frontend/src/components/shared/cinematic-hero.module.css
frontend/src/components/shared/loading-state.tsx
frontend/src/components/shared/lotus-bloom.tsx
frontend/src/components/shared/premium-features.module.css
frontend/src/components/ui/alert.tsx
frontend/src/components/ui/button.tsx
frontend/src/components/ui/dialog.tsx
frontend/src/components/ui/input.tsx
frontend/src/components/ui/select.tsx
frontend/src/components/ui/skeleton.tsx
frontend/src/components/ui/textarea.tsx
frontend/src/features/auth/components/form-controls.tsx
frontend/src/features/export-readiness/results.tsx
frontend/src/features/landing/components/how-it-works-section.tsx
frontend/src/features/landing/components/landing-footer.tsx
frontend/src/features/landing/components/landing-header.tsx
frontend/src/features/landing/components/platform-access-dialog.tsx
frontend/src/features/market-intelligence/presentation.tsx
frontend/src/features/market-intelligence/pricing.tsx
frontend/src/features/market-intelligence/workspace.tsx
frontend/src/features/workspace/workspace-navigation.tsx
frontend/src/i18n/messages/en.json
frontend/src/i18n/messages/si.json
frontend/src/i18n/messages/ta.json
frontend/tests/e2e/foundation.spec.ts
frontend/tests/e2e/hero.spec.ts
frontend/tests/e2e/lotus-brand.spec.ts
frontend/tests/e2e/public-auth-redesign.spec.ts
frontend/tests/final-polish-capture.ts
frontend/tests/market/workspace.spec.ts
frontend/tests/workspace/brand-foundation.spec.ts
```

Suggested commit message `feat: polish workspace interactions and adopt Lotus Bloom branding`.
