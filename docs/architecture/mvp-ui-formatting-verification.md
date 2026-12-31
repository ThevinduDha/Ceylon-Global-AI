# Marketplace text formatting

Base: `feature/premium-marketplace-checkout` at `10cda5a`.
Branch: `feature/mvp-ui-formatting` in an isolated worktree.

## Change

The Buyer gallery contained literal question marks between availability/minimum quantity and between the lead-time label/value. These were source text, not an established font or encoding failure.

- Availability and minimum quantity now use an ASCII-written `&middot;` entity, which renders as a middle dot.
- Gallery cards and public product offer details use the same localized `Marketplace.leadTimeSummary` message. English displays `Lead time: 1 day` or `Lead time: 5 days`; Tamil also selects singular/plural wording. Sinhala retains the existing production-time terminology and formats the day count.
- The existing `leadTime` field label stays unchanged for forms. Unknown lead time is still omitted. Prices, minimum quantities, filters, purchasing, sharing and saved-product behavior are unchanged.
- Existing component classes and layouts are preserved. No backend, database, API contract, payment or dependency changes were made.

## Verification

- 16 existing marketplace and locale-contract tests passed. All English/Sinhala/Tamil keys and ICU placeholders agree.
- Actual ICU formatting was checked for 0, 1 and 5 days in each language.
- A TypeScript JSX-text scan covered 176 TSX files and found no remaining literal question-mark separators. The three message catalogs contain no Unicode replacement characters.
- ESLint, strict TypeScript, the Next.js production build and `git diff --check` passed.
- The existing controlled marketplace browser scenario passed at 375, 768 and 1440 pixels. It exercises filters in the initial dark theme, switches the gallery to light, then checks Sinhala/Tamil order views and layout. Its service responses are explicitly synthetic; it does not verify hosted services or real orders.
- The English mobile gallery screenshot was visually inspected and shows `In stock · Minimum quantity 2` and `Lead time: 3 days` without clipping. This browser scenario does not independently capture every translated gallery/detail combination in both themes. Native-speaker terminology review and hosted confirmation remain separate checks.
- The browser runner emitted harmless `NO_COLOR`/`FORCE_COLOR` terminal warnings.

Commands from `frontend`:

```powershell
npm.cmd test -- tests/unit/marketplace.test.ts tests/unit/locales.test.ts
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
$env:CEYLON_READINESS_BROWSER_PORT = '3101'
$env:CEYLON_MARKET_BROWSER_PORT = '3101'
npx.cmd --offline --no-install playwright test --config playwright.dashboards.config.ts --grep 'Marketplace gallery controls, languages and light theme remain responsive'
```

Browser captures remain ignored under `frontend/test-results/h7-4-7-review/`. The original application on port 3000, local database and separate PDF worktree were preserved. No deployment was performed during verification; the reported hosted issue should be confirmed on the reviewed staging revision before closure.

## Follow-up verification on 2026-12-31

Three additional controlled browser tests passed at 375, 768 and 1440 pixels. Each verifies gallery and product-detail separators and localized lead-time wording in English, Sinhala and Tamil, in both light and dark themes, with horizontal-overflow checks. This closes the earlier incomplete language/theme matrix at the synthetic-service browser level. Hosted verification and native-speaker review remain separate. The runner emitted existing color-environment and showcase-image LCP warnings.
