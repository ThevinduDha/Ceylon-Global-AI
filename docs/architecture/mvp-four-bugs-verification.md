# Four-bug integration record

Date: 2026-12-31. Integration worktree: `feature/mvp-bug-integration`, based on integrated marketplace commit `10cda5a`. The separate `feature/mvp-pdf-reports`, `feature/mvp-ui-formatting`, `feature/mvp-craft-taxonomy` and `feature/mvp-portfolio-descriptions` worktrees are preserved. The independent payment-simulation worktree is also preserved and is not included in this four-bug integration.

## Implemented scope

| Document bug | Implementation and remaining gate |
| --- | --- |
| BUG-001 PDF failure | Automatic serverless selection on Vercel, bounded font/render work and sanitized stage diagnostics. Twelve local report/language PDFs and a network-disabled Linux bundled-Chromium/font smoke test passed. Hosted root-cause confirmation and authenticated hosted acceptance still require an approved rollout and runtime logs. |
| BUG-002 Restricted catalogue | 12 categories and 11 crafts, native-language labels, matching API/database constraints, filters, public projections, portfolio wording and human-review contracts. Original codes remain valid. Migration is prepared and rehearsed only; no existing database was changed. Automated recognition remains textile-bound until broader model evaluation is completed. |
| BUG-003 Description unavailable | Added opt-in Gemini transport to the existing portfolio workflow, and Gemini photo suggestions/product descriptions through the existing review flow. The limited evidence-backed consultant path accepts Gemini and labels hosted results correctly. Local Qwen/vision paths are retained. No key exists yet, so actual Gemini generation and native-language model quality have not been verified. |
| BUG-004 Buyer separators | Replaced literal question-mark separators and localized lead-time wording. Controlled browser tests passed for gallery and detail views in all three languages, both themes and 375/768/1440-pixel layouts. Hosted acceptance remains pending. |

## Observed verification

- Complete backend suite: **1,781 tests passed**, with existing OpenTelemetry logging and Starlette/httpx deprecation warnings. The first full run exposed an old exact OpenAPI route-count assertion; the assertion was updated for the new protected configuration endpoint and the complete suite rerun passed.
- Complete frontend unit/component suite: **380 tests passed across 38 files**.
- Final integration ESLint, strict TypeScript and Next.js production build passed. Ruff lint and format checks passed for all 210 Python files; `git diff --check` passed.
- Dedicated real PDF suite: **12 tests passed** after the isolated rerun. The initial concurrent cold render timed out; production I/O/render bounds were added and the dedicated rerun passed without increasing the test timeout.
- Linux smoke: bundled Chromium `158.0.8127.0`, Node `22.24.0`, three embedded fonts, networking disabled, no cloud runtime. English/Sinhala/Tamil extraction passed. Feature-branch native PDF samples were visually inspected.
- Source branch browser suite: three tests passed; each covers all three languages in both themes, gallery/detail wording and horizontal-overflow checks. These use synthetic service responses, not real hosted accounts or database writes. Existing image-LCP and terminal-color warnings were observed.
- Earlier disposable taxonomy rehearsal verified rollback, preservation of existing rows and security metadata, acceptance of every added code, unknown-code rejection and two-owner isolation. This is the five-migration catalogue foundation rehearsal, not a hosted rollout.
- Gemini transport, product suggestions, photo consent, owner/revision checks, provider identities and refusal/error/quota cases use mocked network responses. The no-argument Gemini checker was verified to skip networking. No real API key or private photo was sent to Google during this work.

## Activation and remaining acceptance

The verified source changes are grouped into feature branches and a combined integration branch. No deployment was performed during verification. The original checkout and running local application were preserved. The integration branch contains the combined four-bug changes; individual feature branches can be reviewed separately.

The original local backend/frontend environment files were copied into ignored integration files without exposing values or modifying the originals. No Gemini key was added and no feature was enabled. Original frontend and backend health checks returned HTTP 200.

Follow [Gemini key and environment setup](../deployment/gemini-local-and-hosted.md). Use an unbilled project; never put the key in chat, Git or frontend variables. No paid service, paid model fallback, search tool or automatic retry is enabled. Provider features default off. The in-memory request cap is per process and does not determine the Google project's billing state.

Review and apply the catalogue migration only on an approved target, coordinate matching backend/frontend contracts, and run authenticated creation/edit/filter/publication checks there. Existing records were not relabelled. The hosted consultant still depends on approved knowledge retrieval; enabling Gemini does not bypass that boundary or fabricate citations.

Live closure requires the Gemini key and successful real text/image/native-language checks, approval for the intended rollout, hosted PDF verification for all actors/languages, and confirmation of catalogue/filter/separator behavior on that deployed revision. These gates remain explicit rather than marking the hosted incidents resolved from mocked or local checks.

Detailed records: [PDF](../deployment/pdf-report-verification.md), [taxonomy](mvp-craft-taxonomy-verification.md), [formatting](mvp-ui-formatting-verification.md).
