# Multilingual PDF runtime verification

Prepared on 2026-12-31 for BUG-001, on `feature/mvp-pdf-reports`. Hosted incident closure remains pending an approved deployment and live verification.

## Change

The shared renderer selects bundled serverless Chromium automatically when `VERCEL=1`. An explicit trimmed `CEYLON_PDF_CHROMIUM=local` or `serverless` overrides detection; an invalid value fails closed. Local development still uses the existing Playwright browser. No dependency version or report design changed.

Font reads, document loading, font readiness and PDF rendering are bounded. Sanitized failure diagnostics include only stage (`fonts`, `browser`, `render`, `cleanup`), report kind, locale and runtime. They never include report data, photos, identifiers, tokens or raw exceptions. Cleanup failures cannot discard an otherwise generated report.

The code inspection identified a runtime-selection gap: an unset override previously selected the local Playwright browser even on Vercel. Without hosted logs, this is a verified code defect and plausible contributor, not a confirmed explanation for every hosted failure.

## Observed checks

- 20 focused unit tests passed for runtime selection, reports and the protected report route.
- All 12 combinations of pricing, readiness, operator data-quality and buyer order confirmation with English, Sinhala and Tamil generated real PDFs. Fixtures are synthetic. A4 dimensions, expected text, Unicode extraction and text bounds passed; Sinhala and Tamil renders were visually inspected.
- Production traces for both `/api/reports` and `/api/marketplace/report` contain all seven required assets: three fonts and four compressed Chromium/runtime bundles.
- A network-disabled Linux Docker smoke test passed with Node `22.24.0`, bundled Chromium `158.0.8127.0` and three embedded fonts. Its PDF retained English, Sinhala and Tamil text. This tests the serverless browser/assets, not a live Vercel endpoint.
- Docker base: `public.ecr.aws/lambda/nodejs:22`, observed digest `sha256:18cfc8420afe1eab075764dbca56f9694fcd7ddbe717161db3ef581f65227fec`. The test used a read-only application mount, output-only mount, no network, 2 CPUs and a 2 GiB memory cap; it removed its own container.
- An integration PDF run initially timed out on its first cold render during concurrent dependency/container setup. The dedicated rerun passed all 12 in about 26 seconds. Production font/read/render bounds were added rather than raising the test timeout. Feature-branch production build and TypeScript checks passed before integration.

From `frontend/`, run `npm.cmd test -- tests/unit/pdf-runtime.test.ts tests/unit/reports.test.ts tests/unit/report-route.test.ts`, `npm.cmd run test:pdf`, lint, typecheck and build. The Linux-only `tests/reports/serverless-smoke.cjs` runs in the Lambda Node image with this frontend mounted and a writable `/output` directory. Verification files stay ignored under `tests/products/test-results/`.

## Release checks still required

Verification did not deploy the application or modify cloud settings. Installed dependencies were reused; a fresh `npm ci` was not established by these checks. Review the deployed revision and Vercel logs, verify Node runtime, available memory and the existing 60-second route duration, then exercise all report types/languages through authenticated actor accounts on the approved target. Preserve the working Operator CSV export. Do not label the hosted incident resolved before those checks pass.
