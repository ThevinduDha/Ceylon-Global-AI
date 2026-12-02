# Ceylon Global AI design system

Use a light, quiet visual foundation for Sri Lankan craftsmanship and international trade. Jade green anchors actions, warm gold highlights selected elements, and a pale neutral background gives content room to breathe. `BrandLogo` is a temporary wordmark with a Lucide globe.

## Color tokens

Define colors once in `frontend/src/app/globals.css`. The `--brand-*` variables hold the reference palette, and semantic variables connect that palette to Tailwind utilities and shadcn/ui. Use `bg-card`, `text-foreground`, and similar utilities in components.

| Brand role | Value | Use |
| --- | --- | --- |
| Primary | `#176B55` | Primary action and focus ring |
| Primary dark | `#123E34` | Primary hover and deep green surfaces |
| Accent gold | `#C9A46A` | Highlight fill with dark text, or text on deep green |
| Background | `#F5F7F4` | Page canvas |
| Surface | `#FFFFFF` | Cards, popovers and primary button text |
| Primary text | `#172B2B` | Headings and body copy |
| Muted reference | `#64748B` | Reference swatch |
| Border | `#E2E8E5` | Decorative dividers and boundaries |
| Success | `#15803D` | Positive status |
| Warning | `#B45309` | Attention needed |
| Error | `#B91C1C` | Errors and destructive actions |
| Information | `#2563EB` | Informational status |

The canvas uses `background` and `foreground`. Cards and popovers have paired foregrounds. `secondary` uses a pale jade fill with deep green text. `muted-foreground` uses `#536476` for small text on light surfaces. Use `accent-foreground` on gold. Use the stronger `input` border `#788C82` on form controls and outline buttons. Use `ring` for focus and switch it to gold on deep green surfaces. Status colors pair with their corresponding `-soft` fills. The `chart-1` through `chart-5` tokens are jade, blue, amber, plum, and slate. Pair each data series with a label, marker or pattern so the comparison remains readable without color.

## Type and layout

Use the local system sans-serif stack. Page titles use 30px on phones and 48px from the tablet breakpoint. Section titles use 24px and 30px at the same breakpoints. Standard body copy is 16px, supporting text is 14px, and short labels can use 12px when the contrast and layout support it.

Use Tailwind's 4px spacing scale. Use 16–24px for card padding and gaps, and 48px between showcase sections on phones or 64px from tablet widths. Shared radii run from 8px for compact elements through 12px for controls, 16px for cards and 24px for larger panels. Use `shadow-panel` for low elevation and reserve higher elevation for overlays.

Use `Container` for a centered width of up to 80rem with 16px, 24px, and 32px side gutters at the base, `sm`, and `lg` breakpoints. `PageShell` adds a semantic main landmark and consistent block spacing. Start with one column, use `sm` (640px) for small pairs, `md` (768px) for tablet layouts, and `lg` (1024px) for wider compositions. Check at 375px, 768px, and 1440px.

## Components

- **Primitives** — Button, Card, Input, Label, Textarea, Select, Checkbox, Badge, Dialog, Separator, Skeleton, Alert, and Progress. Use the established Base UI Nova shadcn configuration.
- **Shared application components** — BrandLogo, PageHeader, SectionHeading, EmptyState, ErrorState, LoadingState, and StatCard.
- **Layout** — Container and PageShell.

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

## Showcase and collaboration

Start the frontend with `npm.cmd run dev` from `frontend/` and open `http://127.0.0.1:3000/design-system` or follow the welcome-page link. The showcase is a temporary development reference with fictional data. Remove or exclude both the route and its welcome-page link from the final production deployment.

- Both developers must reuse existing shared components. Compose their existing variants before adding a new one. Avoid page-local copies of buttons, cards, and form components.
- Keep feature-specific components inside their feature directories. Move a component to `shared/` once it has a reusable, feature-independent interface.
- Coordinate edits to `globals.css`, design tokens, and existing shared components with the team leader before starting. Use a small pull request for shared changes, including the showcase example and accessibility checks. Agree on ownership of files before editing in parallel.
- Frontend UI components must never contain privileged credentials or direct database administration logic.
