# Local password registration restoration

> **Current startup location:** the normal repository checkout is now on
> `feature/multi-craft-product-forms` and contains the MVP and
> password registration changes. Run frontend/backend commands from the normal
> `frontend/` and `backend/` folders. This supersedes the initial worktree-only
> startup instructions below. The older `feature/local-auth-integration` branch
> remains at `81b5874`; no history was rewritten. The original feature worktree
> and its uncommitted source changes are also preserved.
>
> The normal checkout's former environment files were backed up privately under
> ignored `backend/test-results/password-demo-checkout-backups/20261231-194336`.
> Only runtime settings were merged into the normal backend environment, preserving
> its existing AI settings. Both apps now use the existing separate
> `Ceylon-Password-Demo` database; no database migration, reset or record deletion
> was performed during this checkout alignment. The original database remains
> stopped and unchanged. The payment, password registration and multi-craft work
> are grouped into separate commits on the current feature branch.

The repeated OTP reports were caused by restarting the normal checkout while it
still contained the older authentication implementation. Merely stopping that
listener was temporary. The normal checkout now contains the verified source,
all preserved payment changes, the required server-only local password flags,
and the existing demo's restricted runtime credentials. The normal backend's AI
settings were retained. Missing Chromium/modern-tar packages were copied from the
verified installation without changing dependency manifests or downloading code.

Real browser checks from the normal checkout passed for `/register` (Artisan)
and `/register/buyer`: no signup OTP, HTTP 200 account creation, automatic sign-in,
correct onboarding/dashboard destination and session persistence. Short local
transport deadlines were hit during concurrent compilation/regression testing;
the live checks passed after those processes finished. No timeout, password,
rate-limit or admission policy was weakened.

The registration component now also refuses to render a retained OTP step when
`passwordSignup` becomes active. A regression test starts with an OTP screen,
switches the mode without remounting the flow, and verifies that the password form
returns without invoking verification or resend. The normal checkout's 48 backend
auth tests and initial 68 frontend auth/runtime tests passed; the subsequent
component run including this new regression passed all 21 tests. Frontend strict
TypeScript and full ESLint also passed after the UI guard change. Only the normal
checkout's frontend and backend are left running; both registration URLs and API
health returned HTTP 200 in the final check.

## Diagnosis — December 31, 2026

The application previously listening on ports 3000/8000 was the original checkout,
`feature/local-auth-integration` at `81b5874`. It does not contain the December 18
password registration implementation in `10cda5a` / `feature/premium-marketplace-checkout`.
The later MVP feature worktrees contain that implementation but were not serving
the local website.

Both original environment files select development/local Auth. Neither sets
`CEYLON_STAGING_PASSWORD_SIGNUP`; local actor access was also unset. The running
Supabase target was `http://127.0.0.1:54321`, database port 54322, project
`Ceylon-Global-AI`. It was not Singapore staging or Tokyo. Its migration ledger
contained 17 versions and did not contain `20261218110000`; its Auth container had
`GOTRUE_MAILER_AUTOCONFIRM=false`. OTP was therefore the expected original local
behavior, not a regression in the December 18 implementation.

There was no Docker Compose file or containerized frontend/backend in this setup.
The native Next.js and FastAPI processes served the older checkout. Only Supabase
ran in Docker, managed by the existing Supabase CLI. Rebuilding an application
image or passing a variable through Compose could not fix this setup. The
December 18 frontend Dockerfile exists in the newer baseline but was not running.

The original `CEYLON_STAGING_PASSWORD_SIGNUP=true` remains server-only in **both**
hosted applications. It requires the existing production/staging guards and the
approved separate Supabase project. Setting it alone in `next dev` intentionally
does not activate hosted staging. No cloud project, deployment, or shared cloud
configuration was accessed or changed during this repair; the current Singapore
migration/settings status was not independently rechecked.

## Small implementation change

`feature/mvp-password-registration` starts from `feature/mvp-bug-integration`
(`5b05758`) and incorporates the existing payment simulation change (`47c1baf`).
PDF, category, separator, Gemini, and payment implementation are retained.

The December 18 registration/coordinator/password-login/finalization code is
reused. An explicit **server-only** local flag, `CEYLON_LOCAL_PASSWORD_SIGNUP=true`,
enables that same flow only with development/local Auth and actor access enabled
in both apps. `passwordSignupEnabled()` is the frontend switch;
`Settings.password_signup_enabled` is its backend counterpart. Existing hosted
gates are preserved. Ordinary local OTP behavior remains the default.

The separate Docker demo's Auth provider uses its standard auto-confirm signup
configuration, as the existing staging flow expects. This is not evidence of
mailbox ownership: enrollment is finalized with `password_unverified`, and the
role audit reason is `signup_password_unverified`. No SQL update fabricates email
verification, and no OTP proof is manufactured or accepted as a password session.
Password recovery still exchanges a real, purpose-specific, single-use email OTP.

## Database isolation and configuration

The active project is **`Ceylon-Password-Demo`**, with separate named Docker volumes.
All 27 existing migrations were applied there, including:

- `20261218110000_add_staging_password_enrolment.sql`
- `20261230100000_expand_product_craft_taxonomy.sql`
- `20261231100000_add_payment_simulation.sql`

The original six `*_Ceylon-Global-AI` containers were stopped, not removed. Their
database volume is retained; its pre-switch inventory was one Auth user and 17
application migrations. No original database records, passwords, migrations,
project settings, checkout files, or H3 stash were changed. No database reset or
record deletion was performed. The synthetic verification accounts remain
in the separate demo database.

`backend/scripts/prepare_password_demo.py` creates only the fixed, separately named
local project. It refuses an existing database by default, checks Docker ownership
labels before SQL, uses the reviewed defaults hardening before migrations, and
generates distinct restricted runtime credentials without printing them. The CLI
keeps migration auto-application off for this project; the script applies the
versioned history explicitly. `--resume-empty` is limited to an empty application
ledger. `--finish-config` is limited to the complete expected migration inventory
and zero Auth users; it cannot be used to reconfigure this now-populated demo.

The active worktree's ignored `backend/.env` and `frontend/.env.local` contain:

```dotenv
CEYLON_HOSTED_STAGING=false
CEYLON_STAGING_PASSWORD_SIGNUP=false
CEYLON_LOCAL_PASSWORD_SIGNUP=true
CEYLON_LOCAL_ACTOR_ACCESS=true
```

Backend also uses `CEYLON_ENVIRONMENT=development`, `CEYLON_LOCAL_AUTH=true`, and
the approved loopback Supabase origin. Frontend uses
`NEXT_PUBLIC_CEYLON_LOCAL_AUTH=1` and the same loopback gateway. The enrollment
coordinator key matches across apps. Real credentials stay in ignored files;
the sanitized examples document the defaults. Existing server-only AI settings
were copied into this worktree without printing their values. No AI call or paid
service was activated by the registration verification.

## Run this environment

From the original repository root in PowerShell, set paths once:

```powershell
$repo = (Get-Location).Path
$demo = Join-Path $repo 'backend/test-results/worktrees/mvp-password-registration'
$python = Join-Path $repo 'backend/.venv314/Scripts/python.exe'
```

The two applications run natively against the Docker Supabase demo. In separate
terminals, using the paths above:

```powershell
Set-Location (Join-Path $demo 'backend')
& $python -m scripts.run_local_api
```

```powershell
Set-Location (Join-Path $demo 'frontend')
npm.cmd run dev -- --hostname 127.0.0.1
```

Use `http://localhost:3000/register/artisan` or
`http://localhost:3000/register/buyer`. The canonical browser origin is
`http://localhost:3000`; API health is `http://127.0.0.1:8000/health`, documentation
is `http://127.0.0.1:8000/docs`, and local recovery mail is at
`http://127.0.0.1:54324`.

For another fresh installation, stop the original local services without deleting
their containers/volumes, then run the provisioner from this worktree's backend:

```powershell
& $python -m scripts.prepare_password_demo --supabase-cli '<trusted installed Supabase CLI executable>'
```

For this already provisioned demo, do not rerun initialization. To resume its
Docker services after a stop, start its existing database container first, then
Auth, REST, Storage, Mailpit, and Kong; use their exact `*_Ceylon-Password-Demo`
names. Ensure all are ready before starting the two apps. No Compose build is
required. If a parent terminal exits but ports remain occupied, stop only the
identified previous Next.js/FastAPI child processes before restarting.

If OTP reappears after starting another frontend, inspect both IPv4 and IPv6
listeners on port 3000. An original-checkout server on `::` can coexist with this
demo on `127.0.0.1`; a browser resolving `localhost` over IPv6 then reaches the old
OTP application. This recurrence was observed and fixed by stopping only the
original listener. Both `localhost` registration pages were subsequently verified
to serve the password-demo form, with no OTP field or verification footer link.
Run frontend commands from this feature worktree, and hard-refresh any browser
tab that loaded the earlier application.

To return to the original OTP environment, stop the two demo apps, stop the six
demo containers without removing them, start the original
`*_Ceylon-Global-AI` containers (database first), and run the original checkout's
apps with its unchanged environment files. Only one of these environments can
use the fixed approved loopback ports at a time. Never use reset, volume removal,
or migrations against the original project to switch environments.

## Verification

Actual headless Chromium registration, against the running frontend, FastAPI,
and fresh Docker services, completed for both roles with no request mocking:

- Artisan: form submission → automatic password sign-in → `/onboarding`.
- Buyer: form submission → automatic password sign-in → `/buyer/dashboard`.
- Both sessions survive reload without a six-digit signup prompt.
- Duplicate signup returns 409; weak passwords and public Operator signup return
  422; the signup OTP action is refused in password demo mode.
- Real backend actor lookup and own-role workspace access succeed; cross-role
  access and Operator workspace access return 403 for both accounts.
- A real recovery email arrived in Mailpit. Invalid code rejection, successful
  OTP reset, old-password rejection, new-password login, and OTP replay rejection
  passed. Recovery codes, session tokens, and passwords were not included in the
  verification report.
- Database queries confirmed `password_unverified` and
  `signup_password_unverified` for each synthetic actor.

The existing hosted regression tests are also exercised for the local demo path.
The hosted-only API cold-start probe remains a hosted test. New configuration
tests deny accidental activation in ordinary local, production, or mixed hosted
and local configurations. The combined OpenAPI inventory includes 57 paths after
retaining the existing Gemini configuration endpoint and payment simulation.

Final automated results:

| Check | Observed result |
| --- | --- |
| Full backend `python -m pytest -q` | 1,810 passed; two existing dependency deprecation warnings (OpenTelemetry logs and Starlette/httpx) |
| Backend Ruff lint and format checks | Passed; 214 Python files formatted |
| Full frontend `npm.cmd test -- --maxWorkers=2` | 407 passed; one intentionally skipped local copy of the hosted-only API cold-start test; 40 files passed |
| Frontend typecheck and ESLint | Passed |
| Frontend production build | Passed |
| Git staged/unstaged whitespace checks | Passed; original checkout remains clean |

The unrestricted concurrent frontend run initially exceeded the existing
five-second timeout in eight tests. The bounded-worker rerun passed without
changing test timeouts or application behavior. The combined backend inventory
assertions were updated from 56 paths/69 operations to 57 paths/70 operations to
include the retained payment simulation endpoint; the final full suite passes.

The final browser check after building and restarting uses the same retained
synthetic accounts to verify login, destination and OTP-free registration forms.
Its temporary private credential fixture is removed after verification; database
records are retained. No real Operator account or cloud project was used: existing
Operator password login/recovery behavior is covered by authentication regressions,
and real Artisan/Buyer access to the Operator workspace was denied.

Authentication changes affect `backend/app/core/config.py`,
`backend/app/api/routes/actor.py`, `frontend/src/lib/staging/runtime.ts`, the
existing auth callback, registration/verification/preview pages, and auth server
components that select the password mode. Supporting changes are the two sanitized
environment templates, local demo provisioner, configuration and auth regression
tests, this guide, and the combined API inventory assertion. The separately staged
payment files are the preserved earlier feature, not a new auth implementation.
No new database migration was needed for authentication.

## Frontend launcher after a competing-server recurrence

Starting `npm.cmd run dev` in the original repository's `frontend` directory
restarts the old OTP application. This was observed again after the repair.
The old IPv6 listener was stopped; real account creation through `localhost`
then passed for generic Artisan registration and Buyer registration, including
automatic sign-in, destination, and Buyer session persistence.

Use `scripts/start-local-password-frontend.ps1` from this feature worktree to
select the correct frontend. On this computer a convenience wrapper is available
from the original repository root:

```powershell
.\backend\test-results\Start-PasswordDemo.ps1
```

The wrapper is an ignored local convenience file. The versioned launcher stops
only a recognizable older Next.js listener from this project, preserves an
already running demo, and refuses an unrelated application on port 3000.
It does not reset data, change secrets, or modify cloud services.
Hard-refresh a browser tab that previously loaded the old frontend.
