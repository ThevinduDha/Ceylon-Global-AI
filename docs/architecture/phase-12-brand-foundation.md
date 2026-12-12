# Phase 12.6A brand identity and design foundation

The revised foundation combines Sri Lankan royal heritage with an international AI workspace. Royal Navy, Sapphire Blue, and Antique Gold lead the design. The development preview moves from a cinematic hero to four representative capability cards, then to the palette, heritage marks, forms, chart, and pricing table. The shared tokens apply across the public site, authentication, Artisan Atelier, and the public showcase. Phase 12.6B is pending approval. [Design tokens](design-system.md#themes-and-semantic-tokens) · [Premium design direction](phase-12-premium-design-direction.md)

The resumed revision started on `feature/full-system-integration` at `8454d15d240bc598cd8f66909b6e15d92fa3971a`, matching the local remote-tracking reference. The index was empty. The working tree already contained 39 changed paths, including the initial foundation, older review screenshots, navy tokens, translations, the cinematic hero, the three SVG concepts, and five distinct WebP studies. The revision reused those assets and their responsive focal positions.

## Visual corrections after manual review

The follow-up started at the same branch and HEAD with 53 changed paths and an empty index. The user reported problems with the Sinhala and Tamil copy and light appearance, and requested a three-second slideshow.

- **Light appearance.** Before the fix, Chromium showed that `next-themes` saved Light, switched the root `data-theme` and browser colour scheme, and updated the computed page canvas, palette, workspace and fields. The first screen looked largely unchanged because the header background, ivory navigation text and preference colours were hardcoded. The header now uses the shared card surface, foreground, border and focus tokens. The photo overlay continues to support ivory hero copy in both modes.
- **Sinhala and Tamil.** Before the edits, Chromium identified the actual glyph fonts as Noto Sans Sinhala and Noto Sans Tamil. The copy now uses shorter phrases for promoting products, exploring overseas markets and preparing for export. Navigation, form and chart labels, image captions, and shared appearance and playback labels use more direct wording. Native-script headings use their Noto family with taller line boxes. Hero descriptions and actions allow more space for wrapping.
- **Autoplay.** The preview schedules one 3,000ms timeout per displayed slide and clears it when playback stops or the component unmounts. It prepares the next image while the current one is shown. If a request is slow, the current image stays visible until the next one is ready. The incoming image fades in over the outgoing image, and the caption reserves room for the longest localized title. The five WebP files and focal positions were retained.

## Reference and interface audit

The current reference homepage was accessible through the web reader. Its sequence moves from a brand opening to maker involvement, craft collections and craft stories. The earlier repository audit captured the rendered reference at desktop and mobile sizes and recorded its serif scale, olive and ivory balance, separation of navigation from shopping controls, substantial margins and tightly framed photography. A fresh direct Chromium visit was blocked by network access restrictions. The foundation borrows the use of space, durable editorial hierarchy and close views of material. Its imagery, content, layout and wordmark are original to Ceylon Global AI. [The India Craft House](https://theindiacrafthouse.com/) · [Earlier rendered reference audit](phase-12-premium-design-direction.md#reference-and-current-baseline)

| Surface audited | Foundation decision and page work for Phase 12.6B |
| --- | --- |
| Landing navigation, story, hero and footer | Keep the opaque keyboard-accessible navigation and existing carousel controls. Replace the current feature-first rhythm with a tighter maker-led story after reviewing hero image rights and the account prompts. |
| Login, registration, recovery and verification | Apply the shared editorial heading roles to the existing compact auth form and wide photo panel. Keep security messaging, fields, validation, focus and the direct recovery route in the existing flow. |
| Workspace shell, dashboard, onboarding and settings | Use common palette roles across the generic shell and Atelier. Preserve the dashboard's real owned-product summaries and settings forms. Review repetitive cards, rails and onboarding stage hierarchy in the next design step. |
| Catalogue, product detail and AI Studio | Preserve useful differences in density. The catalogue needs quick visual scanning, the detail hub needs editing and workflow exits, and Studio needs a clear comparison of current facts and proposed fields. Keep the existing private media and confirmation boundaries. |
| Market Intelligence, Consultant and Readiness | Reuse one numerical and feedback vocabulary while keeping distinct evidence states. Pricing and readiness can use progressive disclosure for long detail sections. Consultant benefits from a compact distinction between a question, references and actions. |
| Portfolio and public artisan showcase | Use the same text, surface and focus roles with quieter public chrome. Keep owner-edition imagery and maker attribution prominent. Preserve private preview, explicit publish and the published asset boundary. |

## Palette and typography

Royal Navy `#10243B` leads the approved colour direction. Sapphire Blue `#234E78` supports analytical surfaces and focus, Antique Gold `#B49A64` supplies accents, and Royal Ivory `#F6F1E7` and Deep Midnight `#101820` anchor light and dark mode. Soft Blue `#E8EFF5` supports light application surfaces. Heritage Green `#24483C` is a supporting colour. The theme system preserves distinct success, warning, error and information colours and follows the saved light, dark or system preference. [Full semantic palette](design-system.md#themes-and-semantic-tokens)

| Type role | Foundation treatment |
| --- | --- |
| Display and editorial copy | English uses system Georgia with Times New Roman fallback. Editorial display ranges from 44 to 104 CSS px and uses balanced wraps. |
| Page and section headings | Aim for 30–48 CSS px for page headings and 26–36 CSS px for sections. Use less vertical space for analytical and editing screens. |
| Component headings | Use the sans stack at 16–18 CSS px and moderate weight. Keep one clear lead in a panel. |
| Body, supporting text and labels | Use Geist at 16 CSS px for body, 14 CSS px for supporting copy and labels, and 12 CSS px for captions where the layout permits. |
| Numerical values and tables | Use tabular numerals, locale-aware formatting, right-aligned quantities and left-aligned labels. Preserve authentic currency, time and evidence units. |
| Sinhala and Tamil | Use the existing self-hosted Noto Sans families, native heading weight and normal tracking. Increase heading line height and allow wraps. Explicit language metadata protects embedded examples. |

The installed Geist, Noto Sans Sinhala and Noto Sans Tamil packages each include an SIL Open Font License 1.1 notice. Georgia and Times New Roman are system fallbacks with no distribution in this change. No external font request or dependency was added.

## Mark and imagery

The project owner declined the generic globe as the final mark. The preview presents three original editable inline SVGs with the Ceylon Global AI wordmark, ivory and navy swatches, and 16px and 32px favicon-scale samples. **Moonstone** uses concentric arcs based on carved threshold stones. **Lotus** uses a solid petal silhouette. **Weave** uses interlocking diamond geometry derived from textile patterns. The existing public emblem continues pending the logo decision. [Heritage SVG source](../../frontend/src/app/design-system/brand/heritage-marks.tsx)

The project owner also declined the repetitive batik and workshop illustrations for the revised lead direction. The cinematic preview uses five distinct temporary OpenAI image studies for **Ancient Royal Ceylon**, **Pearl of the Indian Ocean**, **Royal Craft Gallery**, **Historic Global Trade**, and **Timeless Traditions**. The preview discloses their origin in English, Sinhala and Tamil and uses one WebP per theme with desktop and mobile focal positions. The intended documentary assets are pending acquisition, permissions and approval. [Hero asset manifest](phase-12-6a-hero-asset-manifest.md)

The earlier illustrative collection remains in active routes. The two files used in the previous brand specimen, `artisan-craftsmanship.webp` and `premium-handloom.webp`, have been removed from that specimen. The existing landing slideshow still references its five earlier illustrations through `getBrandIllustrations("hero")`. Public hero replacement belongs to Phase 12.6B. [Existing hero source](../../frontend/src/features/landing/components/hero-section.tsx) · [Illustration provenance](design-system.md#approved-illustrative-brand-collection)

| Existing asset | Disposition for subsequent public page work |
| --- | --- |
| `artisan-craftsmanship.webp` | Landing craftsmanship story, authentication illustration, and the design system slideshow. |
| `premium-handloom.webp` | Landing capabilities and design system editorial and slideshow examples. |
| `luxury-batik.webp` | Landing platform introduction and design system slideshow. |
| `hero-craftsmanship.webp`, `hero-artisan.webp`, `hero-ai-business.webp`, `hero-global-market.webp`, `hero-export.webp` | Existing public hero slideshow. Use the five-theme manifest for the replacement. |
| `export-collection.webp` | Landing market-readiness story. |
| `artisan-entrepreneur.webp` | Landing craftsmanship and entrepreneurship story. |
| `craft-to-market.svg` | Legacy diagram. Verify its original asset record before reviving it as a brand graphic. The specimen uses no copy of it. |

### Documentary photography for supporting stories

| Placement | Composition and source master |
| --- | --- |
| Batik process story | Photograph one real Sri Lankan batik maker's hands applying wax to cloth, with tool, hand, textile and workshop context all readable. Use window light and warm neutral surroundings. Start with a 3000 × 2000 landscape master and a separate 2000 × 2500 portrait frame from the same scene. Keep the point of work in the central half so a 5:4 crop remains legible. |
| Maker story | Make a contextual portrait of the consenting maker at their usual workbench. Keep the setting specific and record the actual technique and location. Start with a 2400 × 3000 portrait and a 2800 × 1800 landscape for the alternating story layouts. |
| Material and product details | Photograph the real cloth, the edge or fold, and the finished piece in the same light. Use a 2400 × 1600 detail and a 2400 × 3000 product frame. Keep visible weave, true dye colour and sufficient neutral space for responsive crops. |
| Export preparation | Show the maker wrapping a real finished textile for shipment. Keep labels, addresses and personal material off camera. Use a 2400 × 1600 documentary frame for a secondary story. |

Record photographer, file, maker consent, location permission, agreed placements and crops, edit history and required credit before use. Publish responsive derivatives from the approved master with localized descriptions. These shots are proposed for approval and acquisition in later work. Keep loading priority on the above-fold lead only. [Photography and permissions standard](design-system.md#premium-photography-standard)

## Components, composition and motion

- **Cinematic hero.** The preview uses a viewport-scale image, a theme-aware header, an ivory heading, a dark reading overlay, and links to the feature cards and workspace specimen. Automatic playback advances every three seconds when the incoming image is ready, using a 650ms crossfade. Hovering over the playback strip and hiding the tab suspend playback. Keyboard focus and manual selection stop playback until Play is selected. Previous, Next, direct selection and arrow keys work with reduced motion, which disables autoplay and crossfades.
- **Blue capabilities.** AI Product Studio, Market Intelligence, Export Consultant and Export Readiness use a staggered wide grid and a single mobile column. Navy and sapphire emphasize the lead modules. Soft blue and its dark-mode counterpart carry the supporting cards. Fine borders, line icons and brief hover feedback define the panels.
- **Authentication.** Keep the primary form column narrow, place guidance next to the field it concerns and reserve the illustrated narrative for large screens. The existing form and error handling continue to drive the interaction.
- **Protected workspace.** Use a quiet rail, compact headers and purposeful boundaries. Shared buttons retain their sizes and variants with a clearer focus ring. Input, textarea, checkbox and select now share a field surface and control border. The shared select permits longer labels to wrap. Dialogs use an opaque layered surface, a short fade with slight movement, and a bounded scroll region. Appearance and language menus use the same elevation. Status, progress, empty, error and loading components retain their existing roles and inherit common state colours.
- **Public showcase.** Use the maker's product photography, captions and edition-specific provenance as the visual focus. Keep the quiet gallery layout and avoid pulling the workspace's operational panels into public editions.
- **Data.** Apply the shared table treatment to the World Bank table and the specimen. Use a thin analytical grid, legible labels, one colour per series, numeric formatting with units and paired chart and table values. Chart tooltips use the popover surface. The specimen has a clearly fictional cost breakdown with a separate empty-evidence tab. Existing observed and synthetic labels remain in their current workflows.
- **Motion.** Use 150ms press feedback, 180ms hover and 200ms overlays. Keep focus immediate. The specimen chart renders without animation. The cinematic prototype keeps its timing local to the development route. The existing public slideshow retains its timing and controls.

## Review captures

The review route is `/design-system/brand` in development. The same URL returned 404 in the production Chromium checks. Sample catalogue controls edit only the specimen in memory. The captures use the development route with the application theme, language and image pipeline.

| Corrected layout | Light | Dark |
| --- | --- | --- |
| English, 1440px | [English light](assets/phase-12-6a-brand-corrections/desktop-en-light-1440.png) | [English dark](assets/phase-12-6a-brand-corrections/desktop-en-dark-1440.png) |
| Sinhala, 1440px | [Sinhala light](assets/phase-12-6a-brand-corrections/desktop-si-light-1440.png) | [Sinhala dark](assets/phase-12-6a-brand-corrections/desktop-si-dark-1440.png) |
| Tamil, 1440px | [Tamil light](assets/phase-12-6a-brand-corrections/desktop-ta-light-1440.png) | [Tamil dark](assets/phase-12-6a-brand-corrections/desktop-ta-dark-1440.png) |
| Sinhala, 375px | [Sinhala mobile](assets/phase-12-6a-brand-corrections/mobile-si-light-375.png) | |
| Tamil, 375px | [Tamil mobile](assets/phase-12-6a-brand-corrections/mobile-ta-light-375.png) | |

From `frontend/`, set `$env:CEYLON_BRAND_CORRECTION_CAPTURE = '1'` and run `npm.cmd run test:e2e -- --config playwright.workspace.config.ts brand-foundation` to reproduce the eight corrected captures. The earlier captures below preserve the initial navy revision.

| View | Browser capture |
| --- | --- |
| English, light, 1440px | [Cinematic hero · Ancient Royal Ceylon](assets/phase-12-6a-brand-revision/desktop-cinematic-hero-1440.png) |
| English, light, 1440px | [Pearl of the Indian Ocean](assets/phase-12-6a-brand-revision/desktop-study-pearl-of-the-indian-ocean-1440.png) |
| English, light, 1440px | [Royal Craft Gallery](assets/phase-12-6a-brand-revision/desktop-study-royal-craft-gallery-1440.png) |
| English, light, 1440px | [Historic Global Trade](assets/phase-12-6a-brand-revision/desktop-study-historic-global-trade-1440.png) |
| English, light, 1440px | [Timeless Traditions](assets/phase-12-6a-brand-revision/desktop-study-timeless-traditions-1440.png) |
| English, light, 1440px | [Navy and gold palette and type](assets/phase-12-6a-brand-revision/desktop-navy-gold-palette-1440.png) |
| English, light, 1440px | [Blue capability cards](assets/phase-12-6a-brand-revision/desktop-blue-feature-cards-1440.png) |
| English, light, 1440px | [Three heritage logos](assets/phase-12-6a-brand-revision/desktop-heritage-logo-concepts-1440.png) |
| English, dark, 1440px | [Workspace form, chart and table](assets/phase-12-6a-brand-revision/desktop-midnight-workspace-1440.png) |
| English, light, 375px | [Mobile hero](assets/phase-12-6a-brand-revision/mobile-cinematic-hero-375.png) · [Mobile capability cards](assets/phase-12-6a-brand-revision/mobile-blue-feature-cards-375.png) |
| Sinhala, light, 375px | [Sinhala hero and navigation](assets/phase-12-6a-brand-revision/mobile-sinhala-light-375.png) |
| Tamil, dark, 768px | [Tamil hero and tablet layout](assets/phase-12-6a-brand-revision/tablet-tamil-dark-768.png) |

The capture helper hides the development tooling overlay. The five PNGs in `assets/phase-12-brand-foundation/` preserve the foundation before the navy revision.

## Accessibility and preservation

Chromium checked 27 resolved token pairs per theme, including navy, sapphire and soft-blue card text. The sampled text pairs met 4.5:1 and the sampled control and chart pairs met 3:1. Gold on ivory serves as a decorative rule or swatch. The chart has keyboard-operable tabs, a visible legend and a semantic values table. The carousel includes localized descriptions, a visible provenance caption and polite announcements for manually selected slides.

Chromium covered 375, 768 and 1440 CSS px, all three scripts, keyboard focus and dialog return, persisted theme selections, live system changes, and reduced motion. Each study decoded at its configured mobile focal point. The workspace shell regressions also cover 200% text reflow, focus trapping, resizes and navigation. The production regression suite caught a late-font shift in the editorial wordmark. Its sans-serif line now inherits the header's optional font stack and its serif line retains the editorial face.

The change uses controlled frontend specimens. All 14 SQL migrations, historical evaluation fixtures, API routes and backend business logic are preserved. Genuine owner and local integration verification remain Phase 12.8 gates.

## Verification results

The correction checks used Chromium's clock to assert that the outgoing image remained current at 2,999ms and the next was selected at 3,000ms. Six consecutive transitions covered all five studies, the wrap to Ancient Royal Ceylon, and a second advance to Pearl of the Indian Ocean. The header, heading and CTA bounds stayed the same. A separate real-time run measured 3,263ms from observation of the initial frame to the first change and 3,012, 3,012, 3,022 and 3,019ms between subsequent changes. Slow and failed image responses kept the decoded background visible. SHA-256 hashes matched for all five studies before and after the correction.

The English, Sinhala and Tamil appearance checks compared computed canvas, header, navigation text, palette, workspace and field colours. They exercised Light, Dark and System selections, live OS changes, reload and navigation. Chromium verified native glyph fonts and checked layouts at 375, 768 and 1440 CSS px.

| Correction check | Result |
| --- | --- |
| ESLint, TypeScript, production build and Git whitespace | Passed |
| Focused locale, shared component and landing Vitest tests | 20 passed |
| Development Chromium brand preview | 10 passed |
| Production Chromium theme, motion and slideshow | 22 passed, 5 viewport-specific skips |
| Corrected screenshots | 8 full-page Chromium PNGs |

Playwright's Windows teardown required stopping its temporary Next.js listeners after the assertions finished. The successful runs returned exit code 0.

### Initial navy revision

| Check | Result |
| --- | --- |
| ESLint, TypeScript and production build | Passed |
| Focused Vitest component and unit tests | 43 passed across six files |
| Chromium development brand preview and workspace shell | 12 passed |
| Chromium production landing, hero, theme and motion | 44 passed, 10 viewport-specific skips |
| Git whitespace and index | Passed, index empty |

The Windows Playwright test servers needed to be stopped after all assertions completed to release the runner teardown. Both final browser runs returned exit code 0.

## Next design decision

Technical and visual approval are pending. The decisions include selecting one heritage mark, confirming the hero and card direction, and approving actual photographic assets and licenses. Native-speaker review, hands-on screen-reader review and Firefox and WebKit visual review remain open. Phase 12.6B has yet to begin.

Suggested commit `feat: refine the premium Ceylon brand foundation`.

## Changed files

The working tree inventory covers all 61 paths relative to the verified HEAD, including 21 modified tracked files and 40 untracked files. The index is empty.

```text
docs/architecture/assets/phase-12-6a-brand-corrections/desktop-en-dark-1440.png
docs/architecture/assets/phase-12-6a-brand-corrections/desktop-en-light-1440.png
docs/architecture/assets/phase-12-6a-brand-corrections/desktop-si-dark-1440.png
docs/architecture/assets/phase-12-6a-brand-corrections/desktop-si-light-1440.png
docs/architecture/assets/phase-12-6a-brand-corrections/desktop-ta-dark-1440.png
docs/architecture/assets/phase-12-6a-brand-corrections/desktop-ta-light-1440.png
docs/architecture/assets/phase-12-6a-brand-corrections/mobile-si-light-375.png
docs/architecture/assets/phase-12-6a-brand-corrections/mobile-ta-light-375.png
docs/architecture/assets/phase-12-6a-brand-revision/desktop-blue-feature-cards-1440.png
docs/architecture/assets/phase-12-6a-brand-revision/desktop-cinematic-hero-1440.png
docs/architecture/assets/phase-12-6a-brand-revision/desktop-heritage-logo-concepts-1440.png
docs/architecture/assets/phase-12-6a-brand-revision/desktop-midnight-workspace-1440.png
docs/architecture/assets/phase-12-6a-brand-revision/desktop-navy-gold-palette-1440.png
docs/architecture/assets/phase-12-6a-brand-revision/desktop-study-historic-global-trade-1440.png
docs/architecture/assets/phase-12-6a-brand-revision/desktop-study-pearl-of-the-indian-ocean-1440.png
docs/architecture/assets/phase-12-6a-brand-revision/desktop-study-royal-craft-gallery-1440.png
docs/architecture/assets/phase-12-6a-brand-revision/desktop-study-timeless-traditions-1440.png
docs/architecture/assets/phase-12-6a-brand-revision/mobile-blue-feature-cards-375.png
docs/architecture/assets/phase-12-6a-brand-revision/mobile-cinematic-hero-375.png
docs/architecture/assets/phase-12-6a-brand-revision/mobile-sinhala-light-375.png
docs/architecture/assets/phase-12-6a-brand-revision/tablet-tamil-dark-768.png
docs/architecture/assets/phase-12-brand-foundation/desktop-dark-workspace-1440.png
docs/architecture/assets/phase-12-brand-foundation/desktop-light-1440.png
docs/architecture/assets/phase-12-brand-foundation/desktop-light-palette-1440.png
docs/architecture/assets/phase-12-brand-foundation/mobile-sinhala-light-375.png
docs/architecture/assets/phase-12-brand-foundation/tablet-tamil-dark-768.png
docs/architecture/design-system.md
docs/architecture/development-roadmap.md
docs/architecture/phase-12-6a-hero-asset-manifest.md
docs/architecture/phase-12-brand-foundation.md
docs/architecture/phase-12-premium-design-direction.md
frontend/src/app/design-system/brand/brand-controls.tsx
frontend/src/app/design-system/brand/brand-foundation.module.css
frontend/src/app/design-system/brand/cinematic-hero.tsx
frontend/src/app/design-system/brand/heritage-marks.tsx
frontend/src/app/design-system/brand/page.tsx
frontend/src/app/design-system/brand/pricing-specimen.tsx
frontend/src/app/design-system/brand/studies/ancient-royal-ceylon.webp
frontend/src/app/design-system/brand/studies/historic-global-trade.webp
frontend/src/app/design-system/brand/studies/pearl-indian-ocean.webp
frontend/src/app/design-system/brand/studies/royal-craft-gallery.webp
frontend/src/app/design-system/brand/studies/timeless-traditions.webp
frontend/src/app/design-system/page.tsx
frontend/src/app/globals.css
frontend/src/components/shared/brand-logo.tsx
frontend/src/components/theme/language-switcher.tsx
frontend/src/components/theme/theme-switcher.tsx
frontend/src/components/ui/button.tsx
frontend/src/components/ui/checkbox.tsx
frontend/src/components/ui/dialog.tsx
frontend/src/components/ui/input.tsx
frontend/src/components/ui/select.tsx
frontend/src/components/ui/textarea.tsx
frontend/src/features/auth/components/auth-shell.tsx
frontend/src/features/market-intelligence/trade-context.tsx
frontend/src/features/products/product-atelier.css
frontend/src/i18n/messages/en.json
frontend/src/i18n/messages/si.json
frontend/src/i18n/messages/ta.json
frontend/tests/e2e/theme-motion.spec.ts
frontend/tests/workspace/brand-foundation.spec.ts
```

### Files edited during the correction

In addition to the eight new screenshots listed above, the correction updated the following existing working-tree files.

```text
docs/architecture/design-system.md
docs/architecture/phase-12-brand-foundation.md
docs/architecture/phase-12-premium-design-direction.md
frontend/src/app/design-system/brand/brand-foundation.module.css
frontend/src/app/design-system/brand/cinematic-hero.tsx
frontend/src/app/design-system/brand/page.tsx
frontend/src/components/theme/theme-switcher.tsx
frontend/src/i18n/messages/si.json
frontend/src/i18n/messages/ta.json
frontend/tests/workspace/brand-foundation.spec.ts
```
