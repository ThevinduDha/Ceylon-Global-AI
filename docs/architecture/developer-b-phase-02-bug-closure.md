# Developer B Phase 2: existing bug closure

January 1, 2027. Branch: `feature/devb-phase-02-bug-closure`; follows Phase 1
`b69fbeea`. No cloud deployment or shared database change was performed.

## Implemented change

The existing catalogue and PDF repairs were retained. Live review found obsolete
product helper text requiring an editable craft type that the current form no
longer exposes. English, Sinhala and Tamil now describe the actual fields, with
separate single-craft text explaining automatic category application. A component
regression assertion covers that text in all three locales.

Added opt-in, reusable real-service acceptance scripts under
[`frontend/tests/live/`](../../frontend/tests/live/README.md). They require the
exact isolated local demo, retain synthetic records and keep generated credentials
and artifacts ignored. No authentication mocks, email verification bypass, model
request, record deletion or schema change was used.

## Actual acceptance

| Check | Observed result |
| --- | --- |
| Single-craft onboarding | Actual password registration, automatic sign-in, saved Batik business; Category and Craft type controls absent on new products. |
| Multiple crafts | Four selected crafts and Other description persisted; only selected categories offered. |
| Contextual products | Batik, tea, herbal and wood products saved and reloaded with their expected material, craft, measurements and selling units. |
| Responsive layouts | No horizontal overflow at 375, 768 and 1440 px for each of those four product forms. |
| Owner boundary | Another Artisan's product read returned 404. |
| Artisan reports | Actual authenticated readiness assessment and PDF downloads in English, Sinhala and Tamil. |
| Operator reports | Trusted synthetic Operator provisioning, fresh password sign-in, actual data-quality PDF downloads in all three languages and nonempty CSV export. |
| PDF inspection | All six live PDFs plus twelve renderer fixtures passed A4, extracted text, native-script, embedded glyph and text-bound checks. Representative live Sinhala readiness and Tamil Operator pages were visually reviewed. |
| Focused frontend tests | 25 form/report tests and 13 locale-contract tests passed. |
| Renderer tests | All twelve report type/language combinations passed serially. |
| Static checks | ESLint and the production build, including strict TypeScript, passed. |

Sanitized local evidence is in ignored `backend/test-results/devb-live/`, including
`phase-02-catalogue.json`, `phase-02-reports.json` and `reports/review/checks.json`.
These are observations from real services using fictional records, not hosted
acceptance or real business evidence.

## Limits and diagnostic findings

An initial harness expected HTTP 200 on first onboarding; the existing route
correctly returned 201 after saving. The assertion now accepts both create and
replay statuses. Synthetic Operator setup initially used the ordinary DBA role,
which correctly could not assume the maintenance capability; setup now uses the
existing trusted local socket administrator and closed assignment function.

One development-runtime Sinhala Operator render failed during the first run.
The dedicated serial renderer suite and the final full authenticated rerun passed.
This does not prove load reliability; the UI's safe error state and bounded renderer
remain. Production build acceptance is separate from authenticated local testing:
local auth intentionally requires development mode, so a local `next start` login
test is inapplicable. The development server was restored on port 3000.

BUG-001/002 are locally verified; hosted incident closure still requires authorized
deployment, current revision/log checks and authenticated hosted downloads.
BUG-004's latest local workflow is verified. BUG-005's existing separator changes
remain preserved and locale/form regressions pass. BUG-003/live AI qualification
remains gated by the owner's explicit instruction to keep AI disabled and will be
handled truthfully in Phase 4. No bug is represented as live-provider verified.
