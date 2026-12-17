# H8.3–H8.6 · Premium workspace redesign

The work resumed from the interrupted changes on `feature/premium-ui-ux-transformation` at `8d14a68`. The original H3 backup is still at `e1c4a9b90dd9b5b26d1bcde7a42001d4dc1f0c46`. Git shows 39 modified files and two new files, all unstaged. The workspace builds on the H8.2 midnight-blue palette, with royal-blue actions, antique-gold details, role accents, gradient icons and chart tables. [H8.1–H8.2 report](hackathon-h8-1-2-authentication-and-premium-design.md)

| Phase | Verdict and implementation |
| --- | --- |
| H8.3 Artisan | **PASS locally.** Catalogue KPIs, portfolio status and charts use the owner-scoped APIs. The dashboard uses an active product with a photo first when choosing a default from the displayed catalogue. An explicit product selection takes precedence. Quick actions link into the product's Studio, market, pricing, readiness and consultation workflows. |
| H8.4 Global Buyer | **PASS for the authenticated dashboard.** The gallery uses approved listing metadata with category and search controls, separate product and artisan views, and the existing saved collection. Publication photos show a localized fallback when delivery fails. The publication reader remains required for live public media. |
| H8.5 Data Operator | **PASS locally.** Overview, source registry and evidence views show retained source eligibility, trade, knowledge, quality and ingestion data. Observed and fictional records remain identified. The health indicator describes the response from the protected dashboard API. |
| H8.6 Internal tools | **PASS for the scoped local workflows.** Catalogue, Studio, markets, pricing, readiness, consultation, portfolio, settings and account share the workspace design. Studio and portfolio have section shortcuts. Market evidence controls and readiness revision details use keyboard-operable disclosures. Product changes from the pricing view keep the pricing context. |

## Genuine-session Chromium verification

The browser used **Try demo** on the existing loopback frontend with the seeded Supabase Auth accounts and separate browser contexts for each role. Local results came from the existing FastAPI routes. The prepared listeners also answered on `localhost:3000` and `127.0.0.1:8000`.

| Role | Observed workflow |
| --- | --- |
| Artisan | Verified the owner photo and quick-action destinations, catalogue search for Indigo and product-scoped Studio navigation. Opened market options. Submitted owner cost inputs for a deterministic break-even result of **LKR 100.00** and received a 200 readiness assessment. The readiness view showed 35% coverage with the score withheld. Inserted a Consultant suggestion, opened history and used the portfolio publishing shortcut. Settings, business profile and account rendered. |
| Buyer | Opened approved listings and the artisan collection, exercised empty search and cleared filters. Saved an approved item, confirmed it persisted after reload, and restored the initial saved state. The published photo and linked public showcase displayed their unavailable states. [Public showcase capture](../../backend/test-results/h8-3-6/screenshots/public-showcase-unavailable-mobile.png) |
| Operator | Opened the retained source coverage chart and its table, evidence quality and ingestion, and the source registry. Confirmed the Tamil mobile chart table and captured the English overview on desktop and mobile. |

The browser checked width at capture, including 1440px desktop, 768px Artisan tablet and 390px mobile. It exercised the mobile drawer, Sinhala Artisan and Tamil Operator views, and persisted light mode after an Artisan reload. Screenshot review covered role navigation, card spacing, chart and table presentation, localized wrapping, photo states and tool hierarchy. Visual acceptance remains with the project owner.

| Surface | Desktop | Mobile |
| --- | --- | --- |
| Artisan | [Dashboard](../../backend/test-results/h8-3-6/screenshots/artisan-desktop.png) · [Light](../../backend/test-results/h8-3-6/screenshots/artisan-light-desktop.png) | [Dashboard](../../backend/test-results/h8-3-6/screenshots/artisan-mobile.png) · [Sinhala](../../backend/test-results/h8-3-6/screenshots/artisan-sinhala-mobile.png) |
| Buyer | [Gallery](../../backend/test-results/h8-3-6/screenshots/buyer-desktop.png) | [Gallery](../../backend/test-results/h8-3-6/screenshots/buyer-mobile.png) · [Saved collection](../../backend/test-results/h8-3-6/screenshots/buyer-saved-mobile.png) |
| Operator | [Overview](../../backend/test-results/h8-3-6/screenshots/operator-desktop.png) · [Evidence](../../backend/test-results/h8-3-6/screenshots/operator-evidence-desktop.png) · [Sources](../../backend/test-results/h8-3-6/screenshots/operator-sources-desktop.png) | [Overview](../../backend/test-results/h8-3-6/screenshots/operator-mobile.png) · [Tamil](../../backend/test-results/h8-3-6/screenshots/operator-tamil-mobile.png) |
| Internal tools | [Catalogue](../../backend/test-results/h8-3-6/screenshots/products-desktop.png) · [Markets](../../backend/test-results/h8-3-6/screenshots/markets-desktop.png) · [Pricing](../../backend/test-results/h8-3-6/screenshots/pricing-desktop.png) · [Portfolio](../../backend/test-results/h8-3-6/screenshots/portfolio-desktop.png) | [Studio](../../backend/test-results/h8-3-6/screenshots/studio-mobile.png) · [Readiness](../../backend/test-results/h8-3-6/screenshots/readiness-mobile.png) |

The 28 local captures, review sheets and browser script are in the ignored [H8 evidence directory](../../backend/test-results/h8-3-6/). The full browser script passed and the Artisan run was repeated to refresh screenshots. The script runs from the repository root with `node backend/test-results/h8-3-6/browser.cjs` once the existing demo stack is ready. [Startup runbook](../deployment/hackathon-demo-runbook.md#multi-actor-startup-and-switching)

## Automated checks

| Check | Result |
| --- | --- |
| Frontend lint, typecheck and production build | Passed. |
| Focused Vitest regression | 149 passed across 11 files, covering Studio, market intelligence, readiness, Consultant, portfolio, publication, routing and account. Updated the Consultant localization assertion to allow the intentional action label in navigation and the feature name in the page heading. |
| Production Playwright | 18 passed across desktop and mobile in the actor portal suite, including landing hero links, reduced motion, role entry and Sinhala/Tamil navigation. Playwright reported the `NO_COLOR` precedence warning. The test listener needed manual shutdown after the cases completed. |
| Focused market Playwright | Three fixture cases passed for localized market workflows, request cancellation and revision recovery. The first isolated run used port 3102, which failed the origin check for mutations, and found a stale Consultant selector. The rerun used the updated selector and a separate loopback listener on port 3000 with Chromium resolving the canonical hostname to that listener. The genuine demo listeners continued running. |
| Git whitespace and credential safety | Whitespace check passed. The exact-value scan checked 96 files, including generated browser JavaScript, against eight prepared vault values and privileged-key formats. A final source pass checked 41 changed files for credential patterns. Both scans found zero matches. |

## Limits

The restricted publication-reader credential is still missing. Live anonymous discovery and published image delivery remain open. The Buyer gallery can display approved metadata through its authorized route. The browser rehearsal used the existing fictional demo fixtures, retained evidence and deterministic tools. It ran no AI inference, paid requests or publication mutations. Backend application code, migrations and data pipelines are outside the frontend change set.

## Changed-file inventory

| Area | Files |
| --- | --- |
| Artisan routes | `frontend/src/app/(application)/{account,dashboard,market-intelligence,settings}/page.tsx`, `frontend/src/app/(application)/products/[productId]/{market-intelligence,studio}/page.tsx` |
| Other actor routes | `frontend/src/app/{buyer,operator}/dashboard/page.tsx` |
| Dashboard modules | `frontend/src/features/dashboard/{actor-workspace.css,actor-workspace.tsx,artisan-insights.tsx,business-overview.tsx,buyer-gallery.tsx,dashboard-chart.tsx,operator-dashboard.tsx}` |
| Workspace and shared UI | `frontend/src/components/shared/page-header.tsx`, `frontend/src/features/workspace/{intelligence.css,workspace-navigation.tsx,workspace-shell.tsx,workspace.css}` |
| Product tools | `frontend/src/features/products/{product-list.tsx,product-workspace.tsx,studio/product-studio.tsx}` |
| Market and export tools | `frontend/src/features/market-intelligence/{presentation.tsx,pricing.tsx,workspace.tsx}`, `frontend/src/features/export-readiness/workspace.tsx`, `frontend/src/features/export-consultant/{history.tsx,workspace.tsx}` |
| Portfolio and showcase | `frontend/src/features/portfolio/{collection-editorial.tsx,portfolio-editor.tsx,showcase-photo.tsx,showcase-shell.tsx,showcase.css}` |
| Localization and tests | `frontend/src/i18n/messages/{en,si,ta}.json`, `frontend/tests/{market/workspace.spec.ts,unit/export-consultant.test.ts}` |
| Documentation and local evidence | `docs/architecture/development-roadmap.md`, this report, and the ignored `backend/test-results/h8-3-6/` evidence |

## H8.6.1 · Premium landing and scroll motion

**Verdict: PASS locally.** The landing header and footer now use the shared navy, royal-blue and gold palette. Their existing branding, navigation, localized controls and account links carry through to the premium actor and feature cards, the workflow steps, editorial photography and closing CTA. Dark remains the default and light mode applies to the landing surfaces. The approved login pages served as the visual reference. Visual acceptance remains with the owner.

The six protected images below are listed in their original carousel order. All six SHA-256 hashes matched the pre-edit inventory. The hero component, hero styles, landing composition of the hero and scene definitions also matched their pre-edit hashes. The carousel retains its 3,000ms autoplay interval, 650ms crossfade, responsive image positions, slide labels, counter, six indicators, playback, arrows, touch swipe, disclosure and both CTAs.

| Slide | Original file in `frontend/src/assets/cinematic/` |
| --- | --- |
| 1 | `heritage-hero-01.webp` |
| 2 | `ancient-royal-ceylon.webp` |
| 3 | `pearl-indian-ocean.webp` |
| 4 | `royal-craft-gallery.webp` |
| 5 | `historic-global-trade.webp` |
| 6 | `timeless-traditions.webp` |

The landing observer now reveals headings, feature cards, existing images, the CTA and footer once per visit, using CSS opacity and translation over 560–680ms. Feature and actor cards enter in sequence. Card lift, image zoom and navigation feedback are scoped to the relevant interactions. Content starts visible, and keyboard focus overrides entrance movement and fading. Reduced-motion and absent-`IntersectionObserver` cases leave content in its resting position. The numbered workflow steps remain static. The existing landing has no genuine numerical statistics to animate.

### Screenshots and verification

| View | Desktop | Mobile |
| --- | --- | --- |
| Original lead slide and refined surroundings | [Before](../../backend/test-results/h8-6-1/screenshots/comparison-before-hero-desktop-heritage.png) · [After](../../backend/test-results/h8-6-1/screenshots/comparison-after-hero-desktop-heritage.png) · [Updated header](../../backend/test-results/h8-6-1/screenshots/desktop-landing-header-and-hero.png) | [Before](../../backend/test-results/h8-6-1/screenshots/comparison-before-hero-mobile-heritage.png) · [After](../../backend/test-results/h8-6-1/screenshots/comparison-after-hero-mobile-heritage.png) · [Updated header](../../backend/test-results/h8-6-1/screenshots/mobile-landing-header-and-hero.png) |
| Workspace entry and feature cards | [Actor cards](../../backend/test-results/h8-6-1/screenshots/desktop-actors.png) · [Features](../../backend/test-results/h8-6-1/screenshots/desktop-features.png) | [Actor cards](../../backend/test-results/h8-6-1/screenshots/mobile-actors.png) · [Features](../../backend/test-results/h8-6-1/screenshots/mobile-features.png) · [Menu](../../backend/test-results/h8-6-1/screenshots/mobile-navigation.png) |
| Closing, footer and login comparison | [CTA](../../backend/test-results/h8-6-1/screenshots/desktop-cta.png) · [Footer](../../backend/test-results/h8-6-1/screenshots/desktop-footer.png) · [Artisan login](../../backend/test-results/h8-6-1/screenshots/desktop-approved-artisan-login.png) | [CTA](../../backend/test-results/h8-6-1/screenshots/mobile-cta.png) · [Footer](../../backend/test-results/h8-6-1/screenshots/mobile-footer.png) · [Light mode](../../backend/test-results/h8-6-1/screenshots/mobile-light-actors.png) |

All six hero slides matched pixel-for-pixel at 1440px and 390px in a controlled comparison with the same reduced-motion and optional-font fallback conditions. The original pre-edit captures remain in the evidence directory. Uncontrolled cold captures varied with optional font timing, so the matched comparison used a separate checkout of the original landing and forced the same fallback on both pages. [Pixel comparison log](../../backend/test-results/h8-6-1/hero-pixel-comparison.txt)

See the ignored [H8.6.1 evidence directory](../../backend/test-results/h8-6-1/) for all six before-and-after views, tablet screenshots, section captures, hash records and browser scripts. The captures were reviewed for section and navigation hierarchy, photography, spacing, and consistency with the approved login page. Chromium checked 390px, 768px and 1440px in English, Sinhala and Tamil, with light and dark themes. All 18 combinations fit horizontally. The sampled heading, body, gold accent and primary-button contrast pairs ranged from 5.20:1 to 18.03:1.

The focused Chromium suites for the hero, landing and actor portals passed **65 cases**, with **16 skips** scoped by viewport. Coverage included autoplay and looping, play and pause, arrows and direct selection, mobile swipe, decoded-image fallback, CTA routing, late font layout, keyboard navigation, absent observer and reduced motion. The first run exposed two stale selectors and expectations for feature icons and the two existing decorative actor images. The updated checks passed on all three configured viewports. Playwright emitted its existing `NO_COLOR` precedence warning, and its temporary server required shutdown after the cases completed.

Frontend ESLint, route type generation and TypeScript, and the Next.js production build passed. Git whitespace and credential-pattern checks passed. The landing stays on the existing dependencies and lazy-loads its editorial photos. The browser uses one landing-only observer and the tests measured stable layout for the reveal. No backend, auth, model or database files changed in this phase. The publication-reader limitation still applies. The local frontend and API remain available.

### H8.6.1 changed files

| Area | Files |
| --- | --- |
| Home and tokens | `frontend/src/app/{page.tsx,premium.css}` |
| Landing visual styles | `frontend/src/features/landing/heritage.css`, `frontend/src/features/landing/components/actor-portals.css` |
| Landing composition and motion | `frontend/src/features/landing/components/{actor-portals.tsx,features-section.tsx,landing-footer.tsx,landing-header.tsx,landing-motion.tsx,market-readiness-section.tsx}` |
| Testing and handoff | `frontend/tests/e2e/landing.spec.ts`, this report, the roadmap and ignored H8.6.1 browser evidence |
