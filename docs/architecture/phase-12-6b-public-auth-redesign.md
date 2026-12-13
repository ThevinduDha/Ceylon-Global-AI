# Phase 12.6B public website and authentication redesign

The redesign started from a clean `feature/full-system-integration` checkout at `f357cd0f03a26e836f546bf1d61d2cf6c231df2c`. Phase 12.6A was technically and visually approved. The public landing and five authentication routes now use that foundation. Phase 12.6B is pending technical and visual approval.

## Public and authentication routes

| Route | Redesign |
| --- | --- |
| `/` | Full-width cinematic lead, theme-aware navigation, batik introduction, premium capability cards, six-step workflow, craft and evidence stories, and account links at the close and in the footer. |
| `/login` and `/register` | Focused account forms with a desktop batik image panel. Mobile prioritises the form and uses an inline image placeholder for the hidden panel. |
| `/verify-email`, `/forgot-password` and `/reset-password` | The same responsive account shell, with the original code entry, resend, recovery, reset and return-to-login flows. |
| `/showcase/[slug]` | Continues to use the edition-specific public portfolio shell and existing published asset rules. |
| `/design-system/brand` | Development-only review of the approved foundation and three heritage logo candidates. |

The landing landmarks retain `#home`, `#about`, `#features`, `#how-it-works` and `#global-markets`. Public account links still open the existing routes. The header reuses the compact menu behavior, focus restoration, locale selector and appearance selector. Its semantic card surface maintains a steady reading contrast above all five backgrounds. The existing globe lockup stays in the public header pending a selection between Moonstone Arch, Lotus Bloom and Woven Link.

The landing page uses large serif headings in English and native Noto Sans in Sinhala and Tamil, with Geist for English body text. It uses the existing Royal Navy, Sapphire Blue, Antique Gold, Royal Ivory, Deep Midnight, Heritage Green and Soft Blue tokens. The four capability cards reuse the approval specimen's treatments. Pricing is presented as a supporting row, and the digital portfolio gets a textile image and its own editorial explanation. The following sections shift to the ordered workflow, a maker story and a description of evidence limits. The reference informed the alternation of large openings and focused craft stories. [The India Craft House](https://theindiacrafthouse.com/)

The six steps cover the business profile, product entry, human review of available AI suggestions, market evidence, preparations for export and owner-approved publication. The copy distinguishes observed evidence from demonstration data, makes clear when AI assistance depends on availability, and directs readers to the relevant authorities for eligibility. The pricing copy distinguishes the owner cost floor from comparable asking prices. The marketing page presents capability descriptions without example customer metrics or commercial results.

## Carousel and image provenance

The production landing and development preview share the approved carousel controller and focal positions. The five existing WebPs were relocated into the shared cinematic asset directory. The visual sequence is Ancient Royal Ceylon, Pearl of the Indian Ocean, Royal Craft Gallery, Historic Global Trade and Timeless Traditions. Optimised delivery uses one responsive source per study. The initial HTML contains the lead only, at high fetch priority. After it decodes, the controller prepares the next study during automatic playback.

Normal-motion playback advances every 3,000ms with a 650ms crossfade. Slow and failed successors leave the last decoded image visible. The controller pauses for hover on the playback strip or a hidden tab, and keyboard focus, direct selection and touch swipes stop playback until it is resumed. Reduced motion keeps manual selection available with automatic playback and crossfades disabled. Captions reserve room for the longest scene title and disclose the generated origin in all three languages. [Asset manifest and focal positions](phase-12-6a-hero-asset-manifest.md)

The auth panel and lower editorial images use the existing disclosed OpenAI illustrations. They depict imagined subjects and craft settings. Documentary photography, creator and subject permissions, placements and credits are still pending. The current visual verification uses the temporary files approved for this work.

## Authentication and verification boundaries

The redesign changes the shared account presentation and copy. The five route components still render their existing forms through `LiveAuth`. The provider, admission rules, OTP and recovery state, session logic, callbacks and API contracts retain their existing implementation. Controlled browser cases intercept account requests locally and exercise form and UI responses with fictional inputs. Genuine provider login, a hosted release, and owner workflow verification remain separate gates.

The private workspace, public portfolio publication behavior, business logic, 14 SQL migrations and historical evaluation fixtures are outside this redesign. Native-speaker review, hands-on assistive technology review, Firefox and WebKit review, and real-user performance are still open.

## Chromium review captures

| Surface | Capture |
| --- | --- |
| Desktop cinematic hero | [Hero, 1440px](assets/phase-12-6b-public-auth-redesign/desktop-cinematic-hero-1440.png) |
| Complete desktop landing | [Full page, 1440px](assets/phase-12-6b-public-auth-redesign/desktop-complete-landing-1440.png) |
| Premium cards | [Blue feature cards, 1440px](assets/phase-12-6b-public-auth-redesign/desktop-blue-features-1440.png) |
| Workflow | [How it works, 1440px](assets/phase-12-6b-public-auth-redesign/desktop-how-it-works-1440.png) |
| Landing appearances | [Light, 1440px](assets/phase-12-6b-public-auth-redesign/desktop-light-landing-1440.png) · [Dark, 1440px](assets/phase-12-6b-public-auth-redesign/desktop-dark-landing-1440.png) |
| Mobile landing and navigation | [Landing, 375px](assets/phase-12-6b-public-auth-redesign/mobile-landing-375.png) · [Open navigation, 375px](assets/phase-12-6b-public-auth-redesign/mobile-navigation-375.png) |
| Desktop account | [Login, 1440px](assets/phase-12-6b-public-auth-redesign/desktop-login-1440.png) · [Registration, 1440px](assets/phase-12-6b-public-auth-redesign/desktop-registration-1440.png) |
| Mobile account | [Registration, 375px](assets/phase-12-6b-public-auth-redesign/mobile-authentication-375.png) |
| Native-script landing | [Sinhala, 1440px](assets/phase-12-6b-public-auth-redesign/desktop-si-landing-1440.png) · [Tamil, 1440px](assets/phase-12-6b-public-auth-redesign/desktop-ta-landing-1440.png) |
| Password recovery | [Request a recovery code, 1440px](assets/phase-12-6b-public-auth-redesign/desktop-password-recovery-1440.png) |

After building, set `$env:CEYLON_PUBLIC_AUTH_CAPTURE = '1'` from `frontend/` and run `npm.cmd run test:e2e -- public-auth-redesign.spec.ts`. The browser captures the production build on loopback.

## Verification results

Chromium's controlled clock kept the previous slide at 2,999ms and selected the next at 3,000ms across six changes, covering all five images and the wrap. Header, heading and action bounds stayed stable. A separate loopback production run measured 3,105ms from the observed lead to the first change and 3,014–3,022ms between subsequent changes. All five relocated study files match the Git blob IDs at the starting commit.

The responsive checks cover 375, 768 and 1440 CSS px in all three languages and both colour schemes. They also cover 320–1920 CSS px, 200% text reflow, sampled semantic contrast, keyboard focus, mobile menus, delayed fonts, slow and failed images, no-JavaScript lead loading, and reduced motion. Local Chromium verifies the brand review route returns 404 when the production build is served. The registration, verification, recovery and password reset workflows use configured local responses for the browser checks.

| Check | Result |
| --- | --- |
| ESLint, TypeScript, production build and Git whitespace | Passed |
| Focused Vitest landing, locale and auth components | 29 passed across four files |
| Chromium production landing, theme, locale and auth | 73 passed, 29 viewport-specific skips |
| Chromium development brand preview regression | 10 passed |
| Chromium review captures | 14 PNGs from the local production build |

On Windows the Playwright runners completed teardown after their temporary Next.js listeners were stopped. Both final runs exited with code 0.

## Final landing image refinement

Both images were generated from separate prompts using the built-in OpenAI image generation tool. The original PNGs were exported to WebP at quality 84 without resizing. These are fictional editorial illustrations pending visual approval. The gallery depicts an imagined exhibition. It makes no claim of participation or partnership. Each image has a localized description and visible AI-generation disclosure in English, Sinhala and Tamil.

| Asset | Original generated output | WebP | Placement and framing |
| --- | --- | --- | --- |
| [Royal Product Showcase](../../frontend/public/images/brand/royal-product-showcase.webp) | `exec-53f41dd3-3a89-40e6-a7ca-67f3895bfd35.png` | 1586 × 992, 212,306 bytes | Digital Product Portfolio. Focal position 48% 50%. The woven bag, ceramics and folded textiles stay together in the 4:3 mobile frame. |
| [International Craft Exhibition](../../frontend/public/images/brand/international-craft-exhibition.webp) | `exec-51deb9a6-c2c2-4ed8-8109-84c07ecf213b.png` | 1586 × 992, 312,370 bytes | Bring your craft to new markets. Focal position 55% 50%. The central display anchors the tighter mobile view. |

The existing 16:10 desktop and 4:3 mobile frames reserve layout space before loading. Next.js serves responsive sizes from the same WebP masters. The earlier batik and handloom files are retained for the design system.

### Generation prompts

**Royal Product Showcase**

> Use case product-mockup. Produce one original high-resolution photorealistic editorial photograph-style image for a Sri Lankan artisan digital product portfolio section. Landscape around 16:10 with the key objects centered safely for a tighter 4:3 mobile crop. Luxury international product catalogue still life: a single elegant natural woven bag with understated handles, folded Sri Lankan batik with authentic wax-resist botanical motifs and layered handloom textiles with clear fibers, two restrained handmade ceramic forms. Carefully spaced on a matte deep royal-navy studio sweep with warm, restrained golden directional lighting, natural soft shadows, sophisticated quietly premium composition, true tactile materials, no glossy CGI. Keep the entire grouping away from the edges. No people, text, signage, logos, watermarks or excessive decorations.

**International Craft Exhibition**

> Use case photorealistic-natural. Produce one original high-resolution photorealistic editorial photograph-style image of an imagined international craft exhibition for a Sri Lankan artisan platform. Wide landscape around 16:10, composed around a central display that stays readable in a 4:3 crop. A three-quarter architectural view showing refined ivory gallery architecture, walnut presentation stands and subtle antique-gold details, with neatly curated Sri Lankan-inspired handloom, batik textiles, artisan ceramics and woven objects displayed at several levels. Evoke a luxury international design exhibition through a gallery sightline and warm architectural lighting, realistic materials and soft shadows. An unoccupied fictional exhibition interior, emphatically a room-scale composition. No brand marks, people, signs, text, watermarks, or reference to a real place or event.

### Refinement captures and checks

| Image | 1440px light | 1440px dark | 375px light | 375px dark |
| --- | --- | --- | --- | --- |
| Royal Product Showcase | [Desktop light](assets/phase-12-6b-landing-image-refinement/royal-product-showcase-light-1440.png) | [Desktop dark](assets/phase-12-6b-landing-image-refinement/royal-product-showcase-dark-1440.png) | [Mobile light](assets/phase-12-6b-landing-image-refinement/royal-product-showcase-light-375.png) | [Mobile dark](assets/phase-12-6b-landing-image-refinement/royal-product-showcase-dark-375.png) |
| International Craft Exhibition | [Desktop light](assets/phase-12-6b-landing-image-refinement/international-craft-exhibition-light-1440.png) | [Desktop dark](assets/phase-12-6b-landing-image-refinement/international-craft-exhibition-dark-1440.png) | [Mobile light](assets/phase-12-6b-landing-image-refinement/international-craft-exhibition-light-375.png) | [Mobile dark](assets/phase-12-6b-landing-image-refinement/international-craft-exhibition-dark-375.png) |

Chromium loaded both optimized WebPs in both themes at each width. At device pixel ratio 1, the selected widths were 384px on mobile and 828px on desktop. The portfolio transferred 11,152 and 44,996 bytes respectively. The exhibition transferred 17,374 and 69,334 bytes. The section bounds stayed fixed while image responses were held, then released and decoded. The browser verified both alternative texts and disclosures in all three locales. ESLint, TypeScript and the production build passed.

The refinement edits the seven existing files below and adds the two WebPs and eight linked screenshots.

```text
docs/architecture/design-system.md
docs/architecture/phase-12-6b-public-auth-redesign.md
frontend/src/features/landing/components/features-section.tsx
frontend/src/features/landing/components/problem-section.tsx
frontend/src/i18n/messages/en.json
frontend/src/i18n/messages/si.json
frontend/src/i18n/messages/ta.json
```

## Exact changed-file inventory

The index is empty. The inventory lists all 65 working-tree paths relative to f357cd0. The six deleted paths are former locations of the shared carousel and five studies.

```text
?? docs/architecture/assets/phase-12-6b-landing-image-refinement/international-craft-exhibition-dark-1440.png
?? docs/architecture/assets/phase-12-6b-landing-image-refinement/international-craft-exhibition-dark-375.png
?? docs/architecture/assets/phase-12-6b-landing-image-refinement/international-craft-exhibition-light-1440.png
?? docs/architecture/assets/phase-12-6b-landing-image-refinement/international-craft-exhibition-light-375.png
?? docs/architecture/assets/phase-12-6b-landing-image-refinement/royal-product-showcase-dark-1440.png
?? docs/architecture/assets/phase-12-6b-landing-image-refinement/royal-product-showcase-dark-375.png
?? docs/architecture/assets/phase-12-6b-landing-image-refinement/royal-product-showcase-light-1440.png
?? docs/architecture/assets/phase-12-6b-landing-image-refinement/royal-product-showcase-light-375.png
?? docs/architecture/assets/phase-12-6b-public-auth-redesign/desktop-blue-features-1440.png
?? docs/architecture/assets/phase-12-6b-public-auth-redesign/desktop-cinematic-hero-1440.png
?? docs/architecture/assets/phase-12-6b-public-auth-redesign/desktop-complete-landing-1440.png
?? docs/architecture/assets/phase-12-6b-public-auth-redesign/desktop-dark-landing-1440.png
?? docs/architecture/assets/phase-12-6b-public-auth-redesign/desktop-how-it-works-1440.png
?? docs/architecture/assets/phase-12-6b-public-auth-redesign/desktop-light-landing-1440.png
?? docs/architecture/assets/phase-12-6b-public-auth-redesign/desktop-login-1440.png
?? docs/architecture/assets/phase-12-6b-public-auth-redesign/desktop-password-recovery-1440.png
?? docs/architecture/assets/phase-12-6b-public-auth-redesign/desktop-registration-1440.png
?? docs/architecture/assets/phase-12-6b-public-auth-redesign/desktop-si-landing-1440.png
?? docs/architecture/assets/phase-12-6b-public-auth-redesign/desktop-ta-landing-1440.png
?? docs/architecture/assets/phase-12-6b-public-auth-redesign/mobile-authentication-375.png
?? docs/architecture/assets/phase-12-6b-public-auth-redesign/mobile-landing-375.png
?? docs/architecture/assets/phase-12-6b-public-auth-redesign/mobile-navigation-375.png
 M docs/architecture/design-system.md
 M docs/architecture/development-roadmap.md
 M docs/architecture/phase-12-6a-hero-asset-manifest.md
?? docs/architecture/phase-12-6b-public-auth-redesign.md
 M docs/architecture/phase-12-brand-foundation.md
?? frontend/public/images/brand/international-craft-exhibition.webp
?? frontend/public/images/brand/royal-product-showcase.webp
 M frontend/src/app/design-system/brand/brand-foundation.module.css
 D frontend/src/app/design-system/brand/cinematic-hero.tsx
 M frontend/src/app/design-system/brand/page.tsx
 D frontend/src/app/design-system/brand/studies/ancient-royal-ceylon.webp
 D frontend/src/app/design-system/brand/studies/historic-global-trade.webp
 D frontend/src/app/design-system/brand/studies/pearl-indian-ocean.webp
 D frontend/src/app/design-system/brand/studies/royal-craft-gallery.webp
 D frontend/src/app/design-system/brand/studies/timeless-traditions.webp
 M frontend/src/app/page.tsx
?? frontend/src/assets/cinematic/ancient-royal-ceylon.webp
?? frontend/src/assets/cinematic/historic-global-trade.webp
?? frontend/src/assets/cinematic/pearl-indian-ocean.webp
?? frontend/src/assets/cinematic/royal-craft-gallery.webp
?? frontend/src/assets/cinematic/timeless-traditions.webp
?? frontend/src/components/shared/cinematic-hero.module.css
?? frontend/src/components/shared/cinematic-hero.tsx
?? frontend/src/components/shared/premium-features.module.css
 M frontend/src/features/auth/components/auth-shell.tsx
 M frontend/src/features/auth/components/form-controls.tsx
 M frontend/src/features/landing/components/call-to-action-section.tsx
 M frontend/src/features/landing/components/craftsmanship-section.tsx
 M frontend/src/features/landing/components/features-section.tsx
 M frontend/src/features/landing/components/hero-section.tsx
 M frontend/src/features/landing/components/how-it-works-section.tsx
 M frontend/src/features/landing/components/landing-footer.tsx
 M frontend/src/features/landing/components/landing-header.tsx
 M frontend/src/features/landing/components/market-readiness-section.tsx
 M frontend/src/features/landing/components/problem-section.tsx
 M frontend/src/i18n/messages/en.json
 M frontend/src/i18n/messages/si.json
 M frontend/src/i18n/messages/ta.json
 M frontend/src/lib/brand-illustrations.ts
?? frontend/src/lib/cinematic-studies.ts
 M frontend/tests/e2e/hero.spec.ts
 M frontend/tests/e2e/landing.spec.ts
?? frontend/tests/e2e/public-auth-redesign.spec.ts
```
