# Phase 12.6C premium dashboard and application workspaces

The implementation started on `feature/full-system-integration` at `28d1907`. At resumption, HEAD and the local remote-tracking reference still matched that commit. The index was empty and the working tree already contained the redesigned workspaces, controlled browser scenarios, 14 Chromium PNGs and this draft report. Phase 12.6C is ready for technical and visual approval. [Brand foundation](phase-12-brand-foundation.md) · [Public and authentication redesign](phase-12-6b-public-auth-redesign.md)

## Application routes

| Route | Changes and preserved behavior |
| --- | --- |
| `/dashboard` | Navy business profile status, current active and draft counts, catalogue links, portfolio state, selected-product photo and missing fields, and links to the relevant tools. Counts describe the returned page when a cursor exists. Readiness opens the current-product assessment. The dashboard has no persisted assessment result to summarize. |
| `/onboarding`, `/settings/business` | Shared toolbar, clearer step and form hierarchy, reusable form surfaces, and consistent action rows. Admission, required fields, validation, revision handling and save recovery use the existing implementations. |
| `/products`, `/products/new`, `/products/[productId]`, `/products/[productId]/edit` | Compact filters, consistent image frames, textual lifecycle indicators, shared headings, grouped product facts, editor section navigation and defined image-management rows. Original owner image URLs, saved alternative text, lifecycle, limits, conflict recovery and discard prompts remain in use. |
| `/products/[productId]/studio` | Side-by-side photo and review at wide widths, smaller headings, clearly labeled suggestion and catalogue values, photograph quality and uncertainty, review controls and embedding status. Analysis states, review, confirmation and embedding persistence continue through the existing contracts. |
| `/portfolio`, `/portfolio/preview` | Editorial title, separately framed cover, saved composition and picker, publication panel and private preview header. The private preview uses the existing collection layout. Publication requires the existing preview and explicit approval dialog. |
| `/market-intelligence`, `/products/[productId]/market-intelligence` | Compact context and destination controls, keyboard-operable analytical views, readable comparison rows and trade tables, and expandable evidence details. Observed evidence is the default. Fictional demonstration requires an explicit choice. Aggregate trade remains separate from comparable listings and demand. |
| `/products/[productId]/market-intelligence?view=pricing` | Cost calculator and asking-price evidence have separate panels. The five-number chart uses the existing bounded summary and semantic chart colour, with all values also listed in text. Deterministic cost calculations and asking-price and evidence rules use the existing contracts. |
| `/export-consultant` | Compact composer, conversation-style submitted question and response, product and destination controls, suggestions and pilot scope. Language and context attachment are explicit. Existing clarification, cancellation, abstention, citation withholding, privacy and generation availability behavior apply. |
| `/export-readiness`, `/products/[productId]/export-readiness` | Operational readiness and assessment coverage have distinct labels and surfaces. The coverage meter exposes a localized value, the six dimensions expand to criteria, and market eligibility and preparation actions have their own sections. All 18 criteria, weights, thresholds, action ordering and source gates continue to use the existing response. |
| `/account`, `/settings` | Consistent shell, heading and surface treatments for existing profile, business and preferences entry points. |

The sidebar links to available modules. Pricing remains a product-scoped view inside Market Intelligence. The matching mobile dialog retains focus containment and restoration. The toolbar provides the current section, language, appearance and account actions. Onboarding shares the toolbar and retains its dedicated setup flow. The temporary globe and Ceylon wordmark stay in use. [Phase 12.5 product and destination handoffs](phase-12-cross-module-integration.md#product-and-destination-context)

## Appearance and accessibility

The application reuses the semantic Phase 12.6A palette, existing PageShell, buttons, dialogs and menus. Royal Ivory and Soft Blue support the light workspace, and Deep Midnight and navy support dark mode. Sapphire accents the numerical indicators. Antique Gold marks the current route and selected brand surfaces. Geist covers controls and data, Georgia serves English editorial titles, and Sinhala and Tamil use the bundled Noto Sans stacks with taller heading lines and flexible containers. Locale cookies and persistent light, dark and system choices use the existing providers. [Design system](design-system.md)

Controlled Chromium exercised workspace layouts at 375px, 768px and 1440px. The shell preview reflowed in English, Sinhala and Tamil at 320, 375, 768, 1024, 1440 and 1920 CSS px. It also passed checks with 200% text at 320px and 1024px, including long business names and navigation label wrapping. Protected checks verified the heading fonts for Sinhala and Tamil, the skip link, analytical tab keyboard navigation, reduced motion and current-route semantics. Shell checks covered drawer focus trapping, scroll lock, Escape, focus transfer on resize, and keyboard, mouse and touch account-menu access.

The protected mobile scenario used the Tamil drawer to open Settings by keyboard, verified its current-route state, and returned focus to the trigger with Escape. The Tamil locale and explicit dark preference persisted after reload with a light system preference. The system setting then followed live light and dark changes. The shell preview also verified explicit light persistence in a dark system. Rendered dashboard canvases matched `#F6F1E7` and `#101820`, with `#10243B` and `#142A41` brand bands and `#F8F3E7` band text. Dark pricing used `#ABCAF1` for the distribution plot and `#131F2B` for the evidence-mode field.

## Preservation and review scope

The diff against `28d1907` confirms preservation of the Phase 12.6B landing and authentication source, their shared providers, global tokens and assets, the public portfolio edition source, backend code, all 14 SQL migrations, and the historical evaluation fixtures. The shared locale changes are confined to the Dashboard and Market Intelligence namespaces. Existing product and destination links retain the same opt-in or admission decisions at the receiving route. The controlled journey exercised observed evidence withholding, fictional pricing, an out-of-scope consultation, coverage-based score withholding, an action link into the editor, and a fresh assessment after the discard prompt.

Genuine owner login, database and Storage access, model inference, embedding creation, licensed commercial evidence and hosted operation remain outside this controlled verification. The Chromium scenarios used controlled Auth and API responses. The publication dialog was opened and dismissed without publishing. Native-speaker review, hands-on assistive technology review and cross-browser coverage remain open. Final logo selection and Phase 12.6D remain pending.

## Continuation verification

The continuation retained the recovered workspace implementation and reviewed the existing captures. It found no visual defect that required a workspace code change. The browser scenario now checks keyboard navigation to protected Settings and theme persistence there. Screenshot writes require `CEYLON_WORKSPACE_CAPTURE=1`, so the verification runs retained all 14 original PNGs.

| Check run during the continuation | Result |
| --- | --- |
| Vitest | 283 tests passed across all 31 files. |
| Chromium workspace preview | 7 shell and 10 brand regression scenarios passed. |
| Chromium protected routes with controlled Auth and API responses | 5 Market and workspace scenarios passed. The expanded protected Settings scenario passed its focused rerun. Coverage included private-route image rendering, portfolio preview and the approval dialog, observed-mode defaults, cost pricing, Consultant abstention, Readiness withholding, the editor discard prompt and return to an unassessed state. |
| Chromium Phase 12.6B production regression | 3 passed with 3 viewport-specific skips across desktop and mobile. Covered landing presentation, responsive navigation, account validation and controlled authentication callbacks. |
| ESLint, TypeScript, Next.js production build and Git whitespace | Passed. |

Next.js development flagged a lazy-loaded fixture photograph served through the private image route as a Largest Contentful Paint candidate. The image loaded in Chromium. This run did not measure production workspace performance. On Windows, the temporary Market and public test listeners required cleanup before the runners exited successfully.

## Chromium captures

The continuation reviewed all 14 existing PNGs for hierarchy, theme treatment, image framing, navigation focus, native-script wrapping and clipped controls or tables. The captures use fictional accounts, catalogue and portfolio records, consultation responses, readiness values and market payloads. The observed-mode captures show the application state for withheld commercial listings and a controlled aggregate trade response. The aggregate value is fixture data. The pricing capture deliberately enables fictional demonstration mode. The image fixture serves two existing approved OpenAI-generated illustrations (`royal-product-showcase.webp` and `luxury-batik.webp`) through the private image route. These images appear in the controlled records only.

| Screen | Capture |
| --- | --- |
| Dashboard, English light, 1440px | [01-dashboard-light.png](assets/phase-12-6c-workspace-redesign/01-dashboard-light.png) |
| Dashboard, English dark, 1440px | [02-dashboard-dark.png](assets/phase-12-6c-workspace-redesign/02-dashboard-dark.png) |
| Dashboard with navigation open, 375px | [03-dashboard-mobile-navigation.png](assets/phase-12-6c-workspace-redesign/03-dashboard-mobile-navigation.png) |
| Product catalogue | [04-product-catalogue.png](assets/phase-12-6c-workspace-redesign/04-product-catalogue.png) |
| Product details | [05-product-details.png](assets/phase-12-6c-workspace-redesign/05-product-details.png) |
| AI Product Studio | [06-ai-product-studio.png](assets/phase-12-6c-workspace-redesign/06-ai-product-studio.png) |
| Digital Portfolio | [07-digital-portfolio.png](assets/phase-12-6c-workspace-redesign/07-digital-portfolio.png) |
| Market Intelligence, observed-mode fixture | [08-market-intelligence.png](assets/phase-12-6c-workspace-redesign/08-market-intelligence.png) |
| Pricing Intelligence, fictional demonstration | [09-pricing-intelligence.png](assets/phase-12-6c-workspace-redesign/09-pricing-intelligence.png) |
| Export Consultant | [10-export-consultant.png](assets/phase-12-6c-workspace-redesign/10-export-consultant.png) |
| Export Readiness | [11-export-readiness.png](assets/phase-12-6c-workspace-redesign/11-export-readiness.png) |
| Sinhala Export Readiness, 768px | [12-workspace-sinhala-tablet.png](assets/phase-12-6c-workspace-redesign/12-workspace-sinhala-tablet.png) |
| Tamil dashboard with navigation closed, 375px | [13-dashboard-tamil-mobile.png](assets/phase-12-6c-workspace-redesign/13-dashboard-tamil-mobile.png) |
| Tamil Market Intelligence, 375px | [14-market-intelligence-mobile.png](assets/phase-12-6c-workspace-redesign/14-market-intelligence-mobile.png) |

## Changed files

At handoff, the working tree has 37 modified tracked files and 16 untracked additions. The capture table lists the 14 added PNGs. The inventory below includes every other changed file. The index is empty and HEAD is `28d1907` on `feature/full-system-integration`.

```text
docs/architecture/development-roadmap.md
docs/architecture/phase-12-6c-workspace-redesign.md
frontend/src/app/(application)/account/page.tsx
frontend/src/app/(application)/market-intelligence/page.tsx
frontend/src/app/(application)/onboarding/page.tsx
frontend/src/app/(application)/products/page.tsx
frontend/src/app/(application)/settings/page.tsx
frontend/src/features/business/business-editor.tsx
frontend/src/features/business/onboarding-form.tsx
frontend/src/features/dashboard/business-overview.tsx
frontend/src/features/export-consultant/context.tsx
frontend/src/features/export-consultant/result.tsx
frontend/src/features/export-consultant/workspace.tsx
frontend/src/features/export-readiness/results.tsx
frontend/src/features/export-readiness/workspace.tsx
frontend/src/features/market-intelligence/market-results.tsx
frontend/src/features/market-intelligence/presentation.tsx
frontend/src/features/market-intelligence/pricing.tsx
frontend/src/features/market-intelligence/trade-context.tsx
frontend/src/features/market-intelligence/workspace.tsx
frontend/src/features/portfolio/portfolio-editor.tsx
frontend/src/features/portfolio/portfolio-preview.tsx
frontend/src/features/portfolio/publication-controls.tsx
frontend/src/features/products/product-detail.tsx
frontend/src/features/products/product-editor.tsx
frontend/src/features/products/product-form-fields.tsx
frontend/src/features/products/product-image-editor.tsx
frontend/src/features/products/product-list.tsx
frontend/src/features/products/product-workspace.tsx
frontend/src/features/products/studio/product-studio.tsx
frontend/src/features/products/studio/studio-review.tsx
frontend/src/features/workspace/workspace-mobile-navigation.tsx
frontend/src/features/workspace/workspace-navigation.tsx
frontend/src/features/workspace/workspace-shell.tsx
frontend/src/features/workspace/workspace.css
frontend/src/i18n/messages/en.json
frontend/src/i18n/messages/si.json
frontend/src/i18n/messages/ta.json
frontend/tests/market/workspace.spec.ts
```

Suggested commit message `feat: refine authenticated application workspaces`.
