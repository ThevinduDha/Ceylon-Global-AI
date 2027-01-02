# Developer B local release candidate and handover

January 2, 2027. Phase branch: `feature/devb-phase-08-local-release`.
Integration: `feature/hackathon-mvp-completion`. This is local qualification and
release preparation; hosted rollout remains separately gated. See the
[phase register](../architecture/developer-b-completion.md) for all milestones.

## Delivered and preserved

The current application retains password-demo signup, recovery OTP, all existing
actor boundaries, adaptive multi-craft entry, PDF/CSV reporting, selling units and
volume, payment simulation, editable AI interfaces and the preserved local/Gemini
adapters. Developer B's continuation corrected misleading craft help, provider
status reporting, installation-local evidence retrieval and consultant dropdown
labels; populated bounded permitted evidence; and added repeatable acceptance.

The previous integrated deployment commit `10cda5a` remains an ancestor. Original
worktrees, the original local database/volumes, H3 stash and Tokyo project were
preserved. Only the separate `Ceylon-Password-Demo` received approved synthetic
records, evidence and its restricted ingestion login. No record reset/deletion,
paid activation, cloud configuration edit or deployment command was performed.

## Actual verification

| Area | Result |
| --- | --- |
| Full backend suite | **1,870 passed**; two existing FastAPI/OpenTelemetry and Starlette/httpx deprecation warnings. Elapsed wall time included an interrupted/idle workspace period and is not a performance measurement. |
| Full frontend suite | **423 passed**, one intentional hosted-only skip, across 43 files. |
| Code quality/build | Full frontend ESLint and production build/strict TypeScript passed; final backend Ruff lint and format passed for **219 files**. Phase 8 release/report harness ESLint passed. |
| Real UI | Three actors × three locales × light/dark × four widths: **72 viewport combinations**, keyboard menus/skip links, persisted preferences, system theme, empty saved state and zero uncaught page errors. |
| Registration | Fresh Artisan and Buyer password signup, automatic sign-in, no mandatory OTP, session persistence after reload and denied Operator access passed on January 2. |
| Recovery | Actual recovery request entry remains separate from password reset. Full regression covers OTP lifecycle/security; the final smoke did not send a recovery email or claim live recovery-code acceptance. |
| Marketplace | Actual success/failure/cancellation, repeat idempotency, stock reservation/release, pack/bottle/volume snapshots, sequential fulfilment, three-actor consistency and three Buyer PDF languages passed. No provider payment. |
| Evidence | 90 observed WDI rows/89 supplied values, two reviewed English EU documents/122 eligible chunks, provenance and zero-insert rollback-only replay passed. |
| Export intelligence | Actual lexical selection of the pinned Article 1 reference, five markets' aggregate context, multilingual abstention, withheld unqualified prices, disabled generation and cross-owner denial passed. |
| Client asset/config check | **78** production client assets checked against **14** configured private values; zero matches. Actual environment/private fixture files are ignored and untracked. This checks current local configuration, not unknown hosted secrets. |
| Refreshed reports | Six populated Operator/Artisan PDFs across English, Sinhala and Tamil, plus the Operator CSV, passed. All 27 retained PDF artifacts passed A4, extractable text, native-script glyph and page-bound checks; representative refreshed first/final pages were visually reviewed. The Sinhala/Tamil Operator reports have a short continuation page, without clipped text. |

The dedicated twelve-combination renderer suite passed in Phase 2; actual Buyer
confirmations passed in Phase 3. Existing Linux serverless-browser evidence is
historical and does not establish a current hosted Vercel endpoint. No GitHub CI
pass is inferred from local checks: the existing workflow triggers on `main` and
`develop` pushes/PRs, while these phase branches remain separate.

## Run the existing local environment

The website is **http://localhost:3000**; API base **http://127.0.0.1:8000**;
OpenAPI UI **http://127.0.0.1:8000/docs**. Supabase runs in Docker; Next.js and
FastAPI run natively in separate terminals. Full application-container acceptance
was not established. Do not import a cloud blueprint to start this local demo.

Use the normal repository checkout, not an old test worktree. Confirm the six
existing `*_Ceylon-Password-Demo` containers are running and their configured
health checks pass. If stopped, start those
existing containers and wait for health; preserve their volumes and gateway
configuration. Do not initialize/reset the stack or start the original project on
the same ports. The local gateway uses 54321 and database 54322.

From `backend/`:

```powershell
.\.venv314\Scripts\python.exe -m scripts.run_local_api
```

From `frontend/`, in another terminal:

```powershell
npm.cmd run dev -- --hostname 127.0.0.1 --port 3000
```

Local auth deliberately requires development mode. A production `next start`
process is not a supported local-demo authentication workaround. Preserve ignored
configuration: local auth/password signup/actor flags on, hosted mode off, approved
loopback origins, simulation on and PayHere off. Both applications need the same
local gateway/coordinator configuration; never copy private values into public
variables or chat. A Phase 4 failed diagnostic assertion exposed the local demo
environment in tool output. The affected isolated-demo database passwords,
gateway mappings and application signing/coordinator secrets were rotated, and
diagnostic guards were corrected to withhold private configuration. No cloud
credentials were involved. The rotation preserved all rows;
use the current ignored environments rather than old worktree copies. If the
gateway is recreated, reconcile its current local keys securely before use.

## Repeat acceptance and demonstrate

The [guarded live-test guide](../../frontend/tests/live/README.md) describes the
synthetic records and opt-in writes. Existing fixtures include private random
passwords and remain ignored; do not publish them. Use owner-controlled accounts
for a public demo. A useful sequence is signup/onboarding → category-aware product
entry → readiness PDF → explicit publication/offer approval → Buyer simulation →
Artisan fulfilment → Operator evidence/CSV. Clearly show simulation disclosures.

From `backend/`, read-only checks:

```powershell
.\.venv314\Scripts\python.exe -m scripts.check_demo_lexical --local-demo
.\.venv314\Scripts\python.exe -m scripts.check_demo_release_assets --local-demo
```

From `frontend/`, after the Phase 2/3 fixtures exist:

```powershell
node.exe tests/live/release.mjs --local-demo
node.exe tests/live/reports.mjs --local-demo --release
```

Run builds, tests, PDF renders and browser checks serially on this constrained
machine. Cold local sign-in/media requests occasionally reached existing safe
timeouts with about 0.9 GB free RAM; warmed serial acceptance passed. This remains
a reliability limitation, not a reason to weaken authentication deadlines or
disable TLS. Retired publication images may be unavailable in historical orders,
consistent with withdrawal/privacy rules.

## Staging approval and rollback

No AI activation or hosted acceptance is included. Keep all model switches off.
Do not qualify generated answers, new delivery namespaces, semantic retrieval,
current model/free-tier access or multilingual generation from these local tests.
WDI is aggregate historical context; the pinned legal corpus is not current legal
advice or general jurisdiction coverage. See the
[evidence manifest](../data/developer-b-mvp-evidence-v1.json).

Before a separately authorized rollout, review the exact completion-branch SHA,
existing Vercel frontend/Render API identities and the dedicated Singapore target
against the [staging guide](../../DEPLOYMENT_GUIDE.md). Establish approved cloud
access, current migration ledger/forward deltas, restricted credentials/TLS,
backups/recovery and a matching rollback pair. The local ledger has 28 migrations;
its presence does not establish the shared cloud ledger. Keep the Tokyo project
out of scope. Do not import `render.yaml`: its review-only blueprint would create
additional services with a different plan. Existing hosting and billing settings
require owner review before any change.

Deploy updated frontend/backend contracts together only after approval. Verify
both actor signups/sign-in, recovery verification, roles/ownership, uploads and
withdrawal, simulation/stock, all report types/languages and actual hosted logs,
cold/warm runtime/memory before declaring a staging release accepted. Hosted
retrieval remains separately disabled until its reader and delivery qualification.

For application rollback, redeploy the owner's last verified matching application
pair; a known frontend commit alone does not establish the backend pair. Preserve
additive database records and migrations. Never use reset, record deletion,
destructive SQL or force-push as rollback. Stop writes and investigate a mismatch
using sanitized logs and the reviewed recovery procedure. Keep all phase branches
and local evidence for review; `main` and `develop` were not changed.
