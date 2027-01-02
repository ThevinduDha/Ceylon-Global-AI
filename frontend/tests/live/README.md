# Opt-in isolated demo acceptance

These scripts exercise the running frontend, FastAPI and real local Supabase
using fictional accounts and records. They do not mock authentication or data.
They refuse to run without `--local-demo`, the exact loopback configuration and
running `Ceylon-Password-Demo` database/gateway containers. Never point these
scripts at a shared or hosted project. Run them serially after building and
starting the frontend and backend; avoid competing builds or renderer tests.

From `frontend/`:

```powershell
npm.cmd run test:live-catalogue -- --local-demo
npm.cmd run test:live-reports -- --local-demo
npm.cmd run test:live-marketplace -- --local-demo
node.exe tests/live/ai-disabled.mjs --local-demo
node.exe tests/live/evidence.mjs --local-demo
node.exe tests/live/intelligence.mjs --local-demo
node.exe tests/live/ui.mjs --local-demo
node.exe tests/live/release.mjs --local-demo
node.exe tests/live/reports.mjs --local-demo --release
```

Catalogue acceptance creates single- and multiple-craft Artisans, saves actual
onboarding selections and products, checks responsive layouts and rejects a
cross-owner read. Reports reuse those products, sign in through the real form,
and download Artisan readiness and Operator data-quality PDFs in three languages
plus the existing CSV. The Operator fixture uses the existing trusted maintenance
function over the isolated Docker socket; it does not enable public enrollment.

Marketplace acceptance follows both Phase 2 scripts. It uploads an explicitly
fictional image, activates only its synthetic products, publishes that fictional
collection and explicitly approves its offers. It requires payment simulation
enabled and the provider disabled. It verifies real Buyer sign-up, checkout and
all three simulation outcomes, stable retries, reservation/release, ownership,
sequential fulfilment, all three actor workspaces and Buyer confirmation PDFs.
It never makes a provider payment. Repeated runs create retained synthetic orders
and republish the fixture collection; no real business or sales data is used.

The AI-disabled check requires every model feature to be off (explicitly or by
default), checks actual Operator API/UI states, and confirms disabled portfolio
drafting returns unavailable. It makes no external model request. Environment
guards assert booleans rather than passing an entire environment string to an
assertion, so a failed guard cannot print credential contents.

Evidence acceptance follows the Phase 5 ingestion manifest. It reads actual
Operator counts and checks the existing evidence screen. It neither collects data
nor runs models; acquisition/loading remain the separate backend CLI workflow.

Intelligence acceptance follows the retained Phase 5 corpus and Phase 6 lexical
fix. It checks real aggregate trade context, withheld prices, multilingual
abstention, disabled generation, cross-owner denial and a Tamil response in the
actual consultant UI. It does not qualify generative answers or legal advice.
For independent read-only source selection, run the backend command
`python -m scripts.check_demo_lexical --local-demo` with its documented venv.

UI acceptance uses the actual language/theme menus by keyboard, reloads to verify
persistence, checks system preference changes and skip-link focus, and covers
three actors, three languages, light/dark themes and four widths. It uses reduced
motion, checks for uncaught page errors and verifies the Buyer's actual empty
saved collection. Screenshots and its sanitized matrix stay ignored.

Release smoke creates fresh fictional Artisan and Buyer accounts and verifies
automatic sign-in without mandatory registration OTP, access denials and the
recovery request entry. It sends no recovery email. `--release` on the report
script writes fresh populated reports under a separate ignored directory, keeping
the earlier acceptance artifacts intact.

Synthetic records are retained. No deletion or reset is performed. Repeated
catalogue runs create new fictional records. Shared fixtures contain random
passwords and are written only to ignored `backend/test-results/devb-live/`;
never print, share or commit that directory. Sanitized check reports, screenshots
and downloads are written there too. A passing local test does not establish
hosted acceptance or authorize deployment.
