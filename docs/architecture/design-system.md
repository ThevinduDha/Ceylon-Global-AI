# Ceylon Global AI design system

Use Royal Navy and Sapphire Blue with warm ivory, Deep Midnight and fine antique-gold rules. Heritage Green supports the palette. Give editorial imagery room and use permissioned, credited photography for identifiable subjects. The development brand preview presents three heritage emblem candidates for review. [Phase 12.6A foundation and browser captures](phase-12-brand-foundation.md)

Lotus Bloom is the user-approved Ceylon Global AI mark. Use the shared `BrandLogo` for navigation and account surfaces. Its editable `LotusBloom` artwork includes the approved full and compact geometries. Use Royal Navy and Royal Ivory as the icon pair, with Antique Gold for the lockup border. The browser favicon uses the compact petals and the application icon uses the full mark. [Brand integration](phase-12-6d-final-visual-polish.md)

## Themes and semantic tokens

Use `bg-card`, `text-foreground`, `bg-field` and other semantic utilities. The seven fixed `--palette-*` values are Royal Navy `#10243B`, Sapphire Blue `#234E78`, Antique Gold `#B49A64`, Royal Ivory `#F6F1E7`, Deep Midnight `#101820`, Heritage Green `#24483C` and Soft Blue `#E8EFF5`. The semantic values in `frontend/src/app/globals.css` respond to `data-theme` across public, account and Atelier routes.

| Role | Light | Dark |
| --- | --- | --- |
| Canvas / primary / secondary text | `#F6F1E7` / `#10243B` / `#294963` | `#101820` / `#F6F1E7` / `#D2E1F1` |
| Card / popover / field | `#FFFCF6` / `#FFFCF6` / `#FFFDF8` | `#182531` / `#203244` / `#131F2B` |
| Primary / ink / hover fill | `#10243B` / `#FFFDF7` / `#234E78` | `#ABCAF1` / `#15283F` / `#C7DDF7` |
| Brand band / ink | `#10243B` / `#F8F3E7` | `#142A41` / `#F8F3E7` |
| Secondary / ink | `#E8EFF5` / `#10243B` | `#223A52` / `#DCEAF9` |
| Muted fill / supporting ink | `#ECE8DF` / `#4E5F6D` | `#202C38` / `#B1C0CE` |
| Gold / ink on gold | `#B49A64` / `#252116` | `#C9AD76` / `#252116` |
| Divider / control boundary / focus | `#D4D7D9` / `#697E91` / `#234E78` | `#3A4A5B` / `#8299AF` / `#ABCAF1` |
| Success / soft fill | `#24583E` / `#E6EFE5` | `#8FDEAC` / `#1C3227` |
| Warning / soft fill | `#79501C` / `#F4E9D4` | `#F0BC7E` / `#362C22` |
| Destructive / soft fill | `#943831` / `#F7E7E2` | `#FFB3A8` / `#382323` |
| Information / soft fill | `#305471` / `#E9EFF2` | `#A7CBFF` / `#202F42` |

Use the stronger control boundary for actionable outlines. Treat gold on ivory as a decorative rule or fill with dark ink. Reserve gold focus for dark hero and brand surfaces. Keep dividers quieter than focus, icons and actionable outlines. Chart tokens pair sapphire, supporting green, ochre, plum and slate with text, markers or patterns.

Artisan Atelier uses `--workspace-canvas` (`#F2F5F8` light, `#101820` dark). The default Button and Progress indicator resolve `bg-action` through the current surface. In Atelier the action fills are Sapphire `#234E78` and its hover `#1B3E60` in light mode, and `#ABCAF1` and `#C7DDF7` in dark mode. The root primary pairs and button ink apply on public surfaces. Workspace scope reaches the body's portals, while navigation and semantic selection still use the existing primary tokens. Use `--public-rule` (`#D9CEBA` light, `#465463` dark) for decorative editorial divisions.

Use premium feature cards selectively for platform capabilities. Navy and sapphire surfaces use ivory headings, blue-grey body text and small gold line icons. Soft blue uses navy ink in light mode and a darker blue surface with pale ink in dark mode. The development specimen shows four modules in a staggered desktop grid and a single mobile column. [Feature card captures](phase-12-brand-foundation.md#review-captures)

The root provider uses `next-themes` with a system default and persists the selection under `ceylon-theme`. Its inline bootstrap resolves the theme before hydration and sets the browser color scheme. The showcase uses native radios. The public and authentication headers use the compact appearance menu with the same options, a 44px trigger, keyboard navigation, and a visible selection mark. Both presentations reserve the same space before and after hydration. If a future Content Security Policy restricts inline scripts, wire the approved nonce into the provider. [next-themes](https://github.com/pacocoursey/next-themes)

## Type and layout

Use Georgia and Times New Roman as system serif display faces for English. Use self-hosted Geist for body, controls and numerical text. The bundled Noto Sans Sinhala and Noto Sans Tamil fonts are selected through language metadata and Unicode coverage. Embedded samples use explicit `lang`. Sinhala and Tamil use native-script display stacks, normal tracking and taller line boxes. Keep multilingual text containers flexible.

Use `type-display` for cinematic display, `type-page` for editorial page headings and `type-section` for editorial sections. English display is 44–104px, page 32–64px and section 26–40px. Native display is 32–64px, page 28–48px and section 22–32px. Sinhala and Tamil page and section line heights are 1.38 and 1.4. Use the 24–34px semibold workspace heading for application tasks, with a 1.2 line height in English and 1.5 in native scripts. `type-control` uses 1.4 in English and 1.55 in Sinhala and Tamil. Use 16–18px for component headings, 16px body, 14px supporting text, labels and table rows, and 12px captions. Use tabular numerals with localized formatting for monetary amounts, revisions and measurements.

Use Tailwind's 4px spacing scale, 16–32px panel padding, and 48–64px section gaps. The base radius is 8px. Use 4px for small status marks, 6px for controls, 8px for cards and 12px for dialog panels. Standard Card has a one-pixel rule with 16px inset and its compact variant uses 12px. Use `shadow-panel` selectively for low elevation and `shadow-overlay` for menus and dialogs.

Reuse `Container` for the 80rem maximum width with 16px, 24px, and 32px gutters at the base, `sm`, and `lg` breakpoints. Reuse `PageShell` for the main landmark and section rhythm. Start with one column and check the layout at 320, 375, 768, 1024, 1440, and 1920px.

## Localization

The App Router reads the allowlisted `ceylon-locale` cookie on the server. Supported values are `en`, `si`, and `ta`. Missing or invalid values fall back to English. Keep existing URLs and preserve the auth proxy. The language menu writes only the locale cookie through a server action and updates the current route without remounting its forms. Password and OTP input stays in the current form only.

Use the corresponding namespace in `frontend/src/i18n/messages/` for every user-facing string, accessible name, and metadata field. Keep words that form one sentence in one message, using ICU placeholders or rich text. Use server translations for static page content and pass only the client namespaces required by each feature. Map stable validation and authentication error codes to catalog entries. Keep provider messages out of the UI.

Use the locale contract in `frontend/src/i18n/locales.ts` for future dashboard and AI modules. Validate the selected language on the server and pass it explicitly as an explanation language. Keep locale separate from identity, numeric calculations, market data, citations, and source evidence. Format values for display without changing the underlying data.

Before production, have native Sinhala and Tamil speakers review terminology and copy in context. Multilingual Supabase emails remain a separate provider integration.

## Motion

| Interaction | Convention |
| --- | --- |
| Controls and navigation | 150ms press and 180ms hover. Use `motion-control` for colour, border and small press feedback, and `motion-navigation` for a discretionary underline. Focus outlines appear immediately. |
| Dialogs, drawers and dropdowns | 220ms dialogs and mobile drawers. Use `motion-menu` for a 180ms fade and 0.98 scale on menus, free-positioned selects and tooltips. Use the existing Base UI focus handling and keep backdrop text or images out of the focus sequence. |
| Scroll reveals | 300–500ms for timed reveals. The showcase demonstrates a small scroll-linked translation on supported browsers and stationary content elsewhere. Keep essential content visible throughout. |
| Loading, progress, charts, and AI analysis | Static skeletons reserve layout space. `motion-spinner` runs one 1000ms linear revolution during each spinner cycle and `motion-chart-enter` uses a 200ms opacity change on marks in the design specimen. Values and asynchronous status text are available immediately. |
| Page transitions | `motion-page-enter` gives the preview a 220ms, 6px translation with the content fully visible. Use only where it adds context. |
| Media and elevation | Shared image hover uses 240ms at 1.02 scale. Opt-in card lift uses 180ms and 2px of movement on hover-capable devices. The cinematic hero resolves its existing 650ms crossfade through the shared token. |
| Theme | Apply the persisted or system theme immediately. The appearance menu uses the shared dropdown animation. |
| Future photography | Start with 500–800ms transitions and a 6–8 second interval if rotation is used. Prefer manual controls, support keyboard and touch, provide pause and previous/next controls, and stop rotation on focus and hover. Disable automatic rotation for reduced motion. Reserve an aspect ratio, use Next.js Image, and defer offscreen image loads. |

Prefer opacity and transform over layout changes. Keep reduced-motion rules active for interaction feedback and overlay animations. Avoid constant decorative movement, heavy effects, and large parallax shifts. Measure layout shifts and profile animation on lower-powered devices before making performance claims.

Embla React 8.6.0 provides swiping and snapping for the slideshow. Its attraction-based duration is a tuning parameter, so the actual transition depends on travel distance and drag velocity. Keep image hover, controls, and reveals in CSS. Motion for React supports the installed React major and remains a candidate for coordinated state or chart transitions. [Embla options](https://www.embla-carousel.com/docs/v8/api/options) · [Motion for React](https://motion.dev/docs/react-installation) · [WAI carousel pattern](https://www.w3.org/WAI/ARIA/apg/patterns/carousel/)

## Components

- **Primitives** — Button, Card, Input, Label, Textarea, Select, Checkbox, Badge, Dialog, Separator, Skeleton, Alert, and Progress. Use the established Base UI Nova shadcn configuration.
- **Shared application components** — BrandLogo, PageHeader, SectionHeading, EmptyState, ErrorState, LoadingState, and StatCard.
- **Layout** — Container and PageShell.

### Photography and editorial composition

Use `EditorialSection` with the existing `SectionHeading` for a section intro and consistent rhythm. Use `EditorialSplit` with `EditorialPhoto` or `ProductPreview` for asymmetric compositions that stack on mobile. Set the media side on desktop and keep the text first in reading order. Use `CapabilityGrid` for short comparisons and `EditorialCallToAction` for a focused next action. Label interface mockups as illustrative. Compose these patterns inside `Container` and widen the composition where the imagery benefits.

Pass `PhotoSlideshow` an ordered set of slides with unique IDs, localized titles, descriptive alternative text, and captions. Use static image imports, an accurate `sizes` value, and per-image `position` for responsive cropping. The frame and captions reserve space. A missing or failed photo keeps the frame and shows a localized fallback. Enable `prioritizeFirstImage` for an above-the-fold hero only. Defer later images using the loading behavior described for each presentation. Provide the `Slideshow` message namespace to the client component.

Autoplay defaults to off. `autoplayIntervalMs` defaults to 7,000 when playback is enabled. Hover and hidden tabs suspend playback. Keyboard focus, dragging, or choosing a slide stops playback until Play is explicitly selected. Previous and next controls, slide indicators, and arrow keys in the viewport provide manual navigation. Manual changes use a polite announcement. Reduced motion disables autoplay and drag animation and keeps manual controls instantaneous. The first photograph and caption are present in the server response.

#### Premium photography standard

Use one art direction across the public site and promotional materials. Build each sequence around authentic Sri Lankan batik, handloom textiles, and contemporary artisan businesses. Favor finished pieces, well-composed craft details, and portraits made in the artisan's studio. Use soft directional daylight, warm neutral backgrounds, and a restrained jade, emerald, cream, and muted gold palette. Preserve true fabric colors, visible weave, and depth. Avoid clutter, harsh flash, generic stock, and inconsistent grading. Clearly identify any generated imagery as illustrative and keep it separate from real artisan, business, and product photography.

| Surface | Photography direction |
| --- | --- |
| Landing hero and slideshow | Use the five cinematic heritage, coastline, craft, trade and traditions themes. Record permissions before introducing documentary photographs. |
| About and storytelling | Use contextual portraits of real makers and founders, with accurate captions and approved credits. |
| Authentication and business onboarding | Use a restrained textile detail where it supports the composition. Keep form labels, status, and actions on a clean surface. Onboarding examples can show what a useful product photo looks like. |
| Product portfolios | Start with a clean full-product view. Add a detail and a styled or scale view when they help a buyer understand the piece. |
| Market intelligence and export readiness | Use sourced photographs only when they clarify a real example, such as a textile finish or packaging detail. Keep functional dashboards, charts, and evidence views data-focused. |
| Promotional and marketing content | Reuse approved images from the same series. Verify that the rights cover the campaign, placement, and crop. |

For each approved image, record the original file or source URL, creator, license or written permission, permitted placements, required credit, and changes such as grading, cropping, or conversion. Confirm relevant subject and brand permissions for the intended use. Keep approved masters and permission records with the source assets. Export WebP or AVIF and use accurate responsive sizes, stable aspect ratios, and localized alternative text. Check the subject and text contrast in the actual light and dark layouts. Review the slideshow at 4:3 on mobile and 16:7 on wide desktop, and the editorial photo at 4:3 and 16:10. Reserve high loading priority for the visible hero and defer offscreen images.

#### Approved illustrative brand collection

The project owner supplied and approved these AI-generated WebPs for brand illustration. The files are in `frontend/public/images/brand/` and are used as supplied. Source is ChatGPT image generation by OpenAI. Label the images in each locale and keep fictional people, products, and scenes separate from documentary photography or product evidence.

| File | Dimensions | Bytes | Intended placement |
| --- | --- | ---: | --- |
| `luxury-batik.webp` | 1893 × 831 | 298,396 | Design system slideshow, slide 1. |
| `artisan-craftsmanship.webp` | 1536 × 1024 | 295,108 | Landing craftsmanship story, desktop authentication illustration and showcase slide 2. |
| `premium-handloom.webp` | 1672 × 941 | 387,162 | Design system slideshow, slide 3, and editorial split. |
| `export-collection.webp` | 1672 × 941 | 406,722 | Landing global markets and export-readiness story. |
| `artisan-entrepreneur.webp` | 1672 × 941 | 219,456 | Landing craftsmanship and entrepreneurship story. |

Two additional OpenAI-generated editorial studies appear in the landing introduction and portfolio sections. Reserve the frame aspect ratio, provide responsive sizes, and use the default lazy loading in `EditorialPhoto`. Use verified photographs whenever the content identifies a real person, business, product, or manufacturing process. [Landing asset manifest and provenance](phase-12-6b-public-auth-redesign.md#final-landing-image-refinement)

#### Landing hero

The public landing page opens with the approved navy-and-gold saree photograph and retains the five disclosed temporary studies as the subsequent slides. The development brand preview presents the five original studies. Both use the same carousel, responsive focal points and local master files. The opaque Royal Navy landing header and ivory hero copy retain their contrast across theme changes. [H5.2 visual evidence](hackathon-h5-premium-ui-ux.md#h52-implementation-and-visual-review) · [Original asset manifest](phase-12-6a-hero-asset-manifest.md)

The shared carousel advances every 3,000ms when the next image is ready. The landing fades images over 850ms with a subtle image scale, and the development brand preview uses 650ms. High fetch priority is reserved for the lead image. The carousel serves its lead in the initial HTML and stages the successor after decoding. Keyboard navigation, previous and next, direct slide controls, landing touch swipes and pause remain available. Reduced motion disables automatic playback, zoom and fades. The carousel holds the current decoded photo on a slow or failed response.

The header and carousel body use the bundled optional first-paint font stack. English editorial headings use Georgia, with a locally hosted Great Vibes subset for the single English campaign word “Tradition”. Sinhala and Tamil headings use the matching Noto Sans family when available at first paint. [H5.2.1 type comparison](hackathon-h5-premium-ui-ux.md#h521-editorial-refinement) · [Public and authentication design](phase-12-6b-public-auth-redesign.md)

#### Historical split hero and performance measurements

The earlier Step 4.2 split hero used the following OpenAI-generated WebPs from `public/images/brand/`. These files remain in the repository for provenance.

| Order | File | Bytes | Editorial subject |
| --- | --- | ---: | --- |
| 1 | `hero-craftsmanship.webp` | 263,234 | Sri Lankan craftsmanship |
| 2 | `hero-artisan.webp` | 180,390 | People behind the craft |
| 3 | `hero-ai-business.webp` | 201,482 | Technology meets tradition |
| 4 | `hero-global-market.webp` | 257,590 | Global market opportunities |
| 5 | `hero-export.webp` | 240,510 | Preparing products for international markets |

The landing header and hero use optional display for the existing self-hosted Geist, Noto Sans Sinhala and Noto Sans Tamil files. If a font is late, the first-render fallback stays in use for that visit, avoiding a late change in header widths or hero line breaks.

Step 4.2 lab measurements used local production builds at DPR 1, with three fresh Chromium contexts per sample, a warmed server and no network or CPU throttling. LCP is the median and CLS is the maximum observed first-load session window. The table compares `b3b842e` with the initial batik-led version of Step 4.2.

| Locale and viewport | Median LCP, before → after | Max CLS, before → after | Optimized lead image body |
| --- | ---: | ---: | ---: |
| English, 375px | 192 → 192 ms | 0.083 → 0 | 13,860 B |
| English, 768px | 160 → 168 ms | 0.172 → 0 | 45,290 B |
| English, 1440px | 200 → 136 ms | 0.00013 → 0 | 45,290 B |
| Sinhala, 1024px | 176 → 216 ms | 0.153 → 0 | 34,190 B |
| Tamil, 1024px | 188 → 164 ms | 0.009 → 0 | 34,190 B |

Landing script transfer including response headers was 231,307 B before and 241,325 B after. Chromium reported Low initial priority for the previous SVG and High for the batik lead. The first photo advance settled in 621 ms at 375px and 636 ms at 1440px, with zero frame intervals over 50 ms in the two samples. A delayed-font test confirmed stable header and hero geometry at 768px in English and 1024px in Sinhala and Tamil. Field performance remains unmeasured.

After the compact rail and four-second autoplay refinement, all 15 repeated first loads still measured CLS 0.000. Lead image response sizes and priority matched the earlier hero samples. The first manual transition settled in 610 ms on mobile and 652 ms on desktop, with zero frame intervals over 50 ms in the two samples.

With the final five illustrations, all 15 local first loads again measured CLS 0.000. Median LCP at 375, 768 and 1440px in English was 156, 144 and 132 ms. The lead image transferred 17,926 B at 375px and 53,874 B at 768px and 1440px. Chromium assigned High initial priority to the lead and Low to the deferred successor. Script transfer was 241,481 B. The sampled manual advances settled in 628 ms at 375px and 659 ms at 1440px, with zero frame intervals over 50 ms.

#### Landing editorial sections

Use the shared 90rem landing container rhythm below the hero. `EditorialSplit` alternates the visual side while keeping copy first in the reading order. `ProductPreview` captions identify the intake and portfolio as illustrative previews of planned features. Use task prompts, review fields and example presentation details. Market comparisons and pricing guidance describe inputs and limits. The five-step journey identifies local account access separately from the planned tools.

Use the brand band for the global market story and the closing registration block. Pair the entrepreneurship illustration with a detail of the craft process and a shared localized disclosure. The editorial photo hover uses the existing transform transition. The maker image pair uses the existing CSS reveal, and all essential content is visible with reduced motion or JavaScript disabled. The footer links to working section anchors and account routes. Restrict or remove development showcases before production deployment.

Use rem-based container queries for editorial columns and the closing block so enlarged text can stack. A 36-case Chromium matrix covered English, Sinhala and Tamil in both resolved themes at 320, 375, 768, 1024, 1440 and 1920px, with additional 200% text samples at 1024px. The lowest sampled contrast for below-hero text was 5.10:1.

In the local Step 4.3 production comparison against `4e71322`, all 15 loads per build measured CLS 0.000. English median LCP at 375, 768 and 1440px was 136, 132 and 132 ms before, and 140, 132 and 108 ms after. Script transfer was 241,481 B before and 240,027 B after. Chromium requested the two nearer lazy editorial images during the initial sample. The remaining three loaded during the full-page scroll. The five editorial responses totalled 84,696 B at 375px and 300,328 B at 1440px. The hero lead remained High priority and kept its original response sizes. Field performance is still unmeasured.

#### Authentication screens

Use the same wordmark, home link, language switcher and appearance controls throughout `AuthShell`. Present forms first in the reading order. The desktop grid pairs them with a jade editorial panel showing `artisan-craftsmanship.webp`, with localized alternative text and an AI image disclosure. The photo uses an optimized Next.js picture source with a reserved 16:10 frame. The shell stacks in narrow or text-enlarged layouts, and mobile receives a data-URI fallback in place of a photo download.

Reuse the native form fields and shared button, input and feedback components. Keep password visibility next to its field, and use a single text input with a numeric hint and one-time-code autofill for each OTP. Localize visible progress without altering duplicate-submission or resend controls. Announce form feedback, focus confirmation panels when the visible state changes, and keep focus indicators and reduced-motion behavior. The account page applies the same layout and labels the existing name. Schemas, callbacks, provider settings, OTP and recovery semantics, ordinary-session admission and profile access remain under their existing contracts.

The local Chromium production comparison against `e516964` used three fresh contexts per case at DPR 1. Maximum CLS was 0.000 in all 15 final auth samples. Median LCP at 375px login was 72 → 80 ms, 1440px login 80 → 132 ms, 1440px registration 80 → 100 ms, 1024px Sinhala verification 140 → 192 ms and 1024px Tamil reset 132 → 132 ms. The optimized desktop photo response was 54,872 B. Mobile requested no photo. Script transfer was 273,144 → 273,125 B. These measurements describe the local lab.

Step 4.4 verification covered 216 route, locale, theme and width combinations plus 36 enlarged-text checks. The sampled sign-in text contrast was at least 5.65:1 and input boundary contrast was at least 3.57:1. Vitest passed 50 tests and Chromium Playwright passed 78 with 21 project skips. A disposable account against the existing loopback stack completed signup, email verification, password sign-in, profile creation and reload, logout, and password recovery with fresh sign-in. The local processes used temporary environment overrides. Nine landing samples retained CLS 0.000 and the approved hero image response sizes and priority. Field performance, native-speaker review, additional browser engines and hands-on assistive-technology checks remain open.

#### Historical showcase photo credits

| Local file | Source and photographer | License | Web copy |
| --- | --- | --- | --- |
| `batik-workshop.webp` | [Batik Sri Lanka.JPG](https://commons.wikimedia.org/wiki/File:Batik_Sri_Lanka.JPG), Peter van der Sluijs | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | 1600 × 1067, 150,536 bytes |
| `batik-dye.webp` | [Color baths batik Sri Lanka.JPG](https://commons.wikimedia.org/wiki/File:Color_baths_batik_Sri_Lanka.JPG), Peter van der Sluijs | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | 1600 × 1067, 179,444 bytes |
| `handloom-shuttle.webp` | [Shuttle handloam.jpg](https://commons.wikimedia.org/wiki/File:Shuttle_handloam.jpg), Sancheevis | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | 1600 × 1200, 109,280 bytes |

The local copies in `frontend/public/images/showcase/` were orientation-normalized and converted to WebP. The shuttle was resized to 1600px. The original showcase cropped to the frame and displayed the author credit and license. These photographs retain their listed licenses. These files were used in the original development showcase and later removed from the repository.

```tsx
import { PageShell } from "@/components/layout/page-shell";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";

<PageShell>
  <PageHeader title="Market outlook" />
  <Button type="button" loading={saving}>
    {saving ? "Saving…" : "Save"}
  </Button>
</PageShell>
```

For forms, use a visible label, connect errors with `aria-describedby`, and mark invalid fields with `aria-invalid`. Keep focus visible and use the default 44px control height for primary touch interactions. Add accessible names to icon-only buttons. Keep dialog titles and descriptions present, and verify keyboard trapping, Escape, and focus restoration when composing a dialog. Use polite status announcements for progress and loading, and use alert announcements for errors that require attention. Pass user-facing copy to `ErrorState`. Keep system details in the appropriate internal error handling.

Aim for a minimum of 4.5:1 for ordinary text, 3:1 for large text and relevant non-text boundaries, and visible focus on each surface. Respect reduced-motion preferences and verify the actual combinations used in each feature. [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

## Accessibility and performance verification

Give each page one primary heading and mark decorative supporting copy separately. Keep keyboard focus visible, return it to the trigger when a disclosure or dialog closes with Escape, and pair each validation message with its field. Use semantic foreground tokens at full strength for small text, including decorative numerals. Use container widths in rem for layouts that would otherwise force columns or desktop navigation at larger text sizes. Keep native form controls, localized accessible names, live feedback, carousel pause controls, and AI image disclosures in Phase 04. [WCAG 2.2](https://www.w3.org/TR/WCAG22/) · [WAI navigation disclosure](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/examples/disclosure-navigation/)

The Step 3.4 baseline was commit `a71000a`. Measurements used local production builds, Chromium at DPR 1, fresh browser contexts after a warm-up, and no network or CPU throttling. LCP is the median of three loads. Encoded JavaScript is compressed response-body size and transfer size also includes response headers.

| Measurement | Baseline | Step 3.4 |
| --- | ---: | ---: |
| Showcase JavaScript, decoded / encoded / transferred | 809,942 / 257,249 / 260,249 B | 809,944 / 257,251 / 260,251 B |
| 1440px showcase lead image | 216,092 B at 1920px, Low priority | 107,352 B at 1280px, High priority |
| 375px showcase lead image | 13,860 B at 384px, Low priority | 13,860 B at 384px, High priority |
| Showcase LCP, 1440px / 375px | 164 / 204 ms | 204 / 200 ms |
| Observed showcase layout shift, 1440px / 375px | 0 / 0.0489 | 0 / 0.0489 |

About 702 KB of the decoded baseline showcase scripts were shared with the landing page. Shared chunks included React, Next.js, Turbopack, Base UI, and next-intl. Showcase-only chunks accounted for about 108 KB and included Embla and the interactive examples. These are chunk groupings and can contain multiple modules. An auth chunk-splitting trial added requests with negligible byte savings, so the existing auth loading boundaries were retained. Locale messages stay scoped to their client consumers. The showcase requested four script-specific font resources totaling 240,144 B because it renders multilingual samples. The English landing page requested one 29,400 B font. Keep the existing script-aware type system and Unicode ranges.

The showcase keeps its first image lazy with high fetch priority when requested. Enable eager loading only when placing the first slide above the fold. Keep later slides deferred and preserve the approved files, accurate image sizes, aspect-ratio frames, and reduced-motion behavior. [Next.js Image](https://nextjs.org/docs/app/api-reference/components/image)

The instrumented desktop slide reached within one pixel of its resting position in 621 ms before and 631 ms after. Each observed transition had zero animation frame gaps over 50 ms. Excess long-task time across the final sampled loads was 0–3 ms on the desktop showcase and 0–48 ms on mobile. These are local observations. Field performance, low-powered devices, native-speaker copy, and hands-on assistive technology review remain open. Axe deferred the patterned landing call-to-action to manual review. Sampling its rendered text backgrounds at 375px and 1440px in both themes found a minimum estimated contrast of 4.67:1 after the fix. The mobile light-mode label improved from 3.94:1 to 8.44:1. This audit does not establish WCAG conformance.

### Phase 04 final local verification

The approved Step 4.4 implementation at `db7aa77` passed ESLint, TypeScript, the Next.js production build, Git whitespace checks, 50 Vitest tests and 78 of 99 Chromium project cases. The 21 intentional skips comprise 16 duplicate project runs of timing, pointer or viewport checks, four runs of swipe checks outside the designated touch project, and one tablet run of the localized showcase frame check covered on mobile and desktop. The suite verified landing anchors, hero playback, auth navigation, and locale and appearance persistence. The five editorial images decoded, and the production build with local auth disabled rendered the unavailable account state without profile controls.

Step 4.5 reused the previous responsive, accessibility, performance and live local sign-in, profile and recovery evidence. The final review confirmed all ten brand file hashes and the existing image disclosures. Additional browser engines, native-speaker copy review, hands-on assistive-technology testing and field performance remain release work. GitHub integration and hosted Supabase migration and recovery preparation are pending.

## Application workspace

Compose `WorkspaceShell` in `frontend/src/features/workspace/` after the route has resolved access. The pathless `(application)` group currently contains `/account`. The shell renders the existing brand, language and appearance controls, and a focusable main region composed with `PageShell`. Use `WorkspacePageHeading` for the compact `PageHeader` variant and compose grids or forms directly in the main region. The preview reuses `EmptyState`, `LoadingState`, and `ErrorState`.

The shared navigation groups destinations under Workspace, Intelligence, and Preferences. A page provides the available links and active destination. Upcoming capabilities are labeled text with no link, and active links announce `aria-current="page"`. The sidebar is sticky from 1024px. Below that breakpoint, a modal drawer scrolls independently, closes on link activation or Escape, and restores focus. Resizing to desktop closes the drawer and transfers focus to the current sidebar destination. The account menu uses Base UI's keyboard behavior. The admitted account view uses the existing logout intent. Drawer and menu transitions honor reduced motion.

Use the existing English, Sinhala and Tamil catalogs and the shared light, dark and system preferences. The shell accepts only the display information needed for rendering. It makes no additional account request and stores no account or workspace information in the browser.

For local review, run `npm.cmd run dev -- --hostname 127.0.0.1` in `frontend/` and open `/design-system/workspace`. The preview uses sample data and returns `404` from a production build. The development-only entry link lives on `/design-system`. Remove or restrict the existing showcase and preview entry points before public deployment. Keep the preview separate from protected routes, which must load ordinary-session and authoritative business state before rendering. Steps 5.3–5.5 add the business response and protected onboarding and dashboard links. [Onboarding route admission](business-onboarding-architecture.md#journey-and-route-admission)

Step 5.2 passed ESLint, TypeScript, the Next.js production build, 51 Vitest tests and five workspace Chromium tests. The full production Chromium regression run passed 81 cases with 21 intentional project skips. The final build also passed the focused foundation and auth-preview rerun with 28 cases and two intentional skips. Run the workspace matrix with `npm.cmd run test:e2e -- --config playwright.workspace.config.ts`. It covers six widths from 320px through 1920px, long names, 200% text at 320px and 1024px, keyboard focus, drawer resizing, reduced motion, and locale and theme persistence.

Four local cold-load preview captures at 375px and 1440px measured CLS below 0.001 and 1,075,426 bytes of script transfer per load, including the Next.js development runtime. Sampled text and icon contrast was at least 5.33:1, and visible header controls were at least 44px in each dimension. Production checks exercised preview isolation. Production shell performance, native-language review, and hands-on assistive technology testing remain open.

### Artisan Atelier workspace standard

Artisan Atelier is the approved design standard for authenticated workspace features. Reuse `WorkspaceShell`, shared controls and the root theme. `product-atelier.css` owns workspace-specific layout and photo treatment. The root palette supplies the rail, photo canvas, surfaces, states and overlay colours so portals share a single theme. Preserve denser workspace rhythm and use rules and headings to group related tasks.

Follow the Products reference for compact filters with visible search, status and sort labels, responsive card grids, 8:5 catalogue photo frames and full uploaded-image containment. Give status labels their semantic colors and a readable text label. Use the cool canvas for task surfaces and Royal Navy for the dashboard welcome. The dashboard highlights an explicit product selection, retains page-scoped counts and keeps the business profile and objectives in structured groups. Keep navigation and controls keyboard operable with visible focus. On larger screens the editor section index indicates the current section. The form marks required and optional fields, labels material chips and colour swatches, and places one Save and Cancel group in the normal flow after the form sections. Keep image management accessible and give upcoming destinations quiet text indicators until they become available. [Atelier before-and-after captures](hackathon-h5-premium-ui-ux.md#h53-artisan-atelier)

The H5.3.1 rail and mobile drawer use Midnight Navy `#081C2C` and gold `#E4C589` in both themes. The workspace retains Sapphire for primary actions. The dashboard omits counts when the catalogue response is unavailable. Compact editor layouts use a collapsed section index with keyboard focus transferred to the target fieldset. [H5.3.1 review](hackathon-h5-premium-ui-ux.md#h531-atelier-visual-refinement)

Use the intelligence heading and panel styles on Studio, Market, Pricing, Consultant and Readiness surfaces. Pair charts with exact values and source labels. Trade trends break at missing observations and retain a readable data table. Cost bars show explicitly entered amounts, and readiness meters use the score and coverage returned by the service. Keep the state or evidence mode visible alongside the color treatment. [H5.4 verification and captures](hackathon-h5-premium-ui-ux.md#h54-ai-and-analytics-interfaces)

On the private portfolio, group publication status, help and existing actions in the same panel. The primary review action opens the private preview. Approval and discovery consent each retain their own confirmation. Put contact help with the contact fields, keep the description assistant keyboard-operable as a native disclosure, and keep draft save controls with the form.

## Public artisan discovery

Use the editorial Lotus Bloom lockup for the public directory and editions. The mark links home, and showcase pages link back to the directory. Keep the maker identified next to the collection title. Group public search and filters on one semantic surface with visible labels and wrapping actions. Fit directory photographs inside the 4:3 frame on the existing photo canvas so an approved image remains visible in full. Preserve the orientation-aware showcase cover and the public contact links from the approved edition. [H5.5 verification and captures](hackathon-h5-premium-ui-ux.md#h55-final-premium-polish)

## Showcase and collaboration

Start the frontend with `npm.cmd run dev` from `frontend/` and open `/design-system/brand` for the foundation preview. It is development-only. `/design-system` and `/auth-preview` remain existing review routes using fictional examples and synthetic callbacks. Their production exposure is tracked separately.

- Reuse existing shared components. Compose their existing variants before adding a new one. Avoid page-local copies of buttons, cards, and form components.
- Keep feature-specific components inside their feature directories. Move a component to `shared/` once it has a reusable, feature-independent interface.
- Coordinate edits to `globals.css`, design tokens, and existing shared components with the team leader before starting. Use a small pull request for shared changes, including the showcase example and accessibility checks. Agree on ownership of files before editing in parallel.
- Frontend UI components must never contain privileged credentials or direct database administration logic.
