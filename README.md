# Ceylon Global AI

Ceylon Global AI is a competition project building a premium AI-powered workspace for Sri Lankan artisans and small-scale craft businesses. It helps them present their products, assess export readiness and understand international markets. Developer A leads development in VS Code with Codex, and teammate contributions are optional.

The repository includes a responsive public landing page, reusable UI, an authentication preview, a FastAPI health endpoint, and automated tests. Supabase Auth and the restricted profile database boundary have been verified locally. The current milestone connects the existing authentication UI and backend to that local foundation. Hosted migration, backup and restore validation are deferred. See the [development roadmap](docs/architecture/development-roadmap.md) for product requirements, phase order and verification status.

## Local setup

Use Windows PowerShell with Node.js 22.18.0, npm 10.9.3, and CPython 3.14.11 x64. Run the blocks below in separate terminals, each starting from the repository root.

**Frontend**

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev -- --hostname 127.0.0.1
```

Open `http://localhost:3000`. The development showcase is at `/design-system`, and `/auth-preview` demonstrates the existing forms with synthetic callbacks.

**Backend**

```powershell
Set-Location backend
$python314 = Join-Path $env:LOCALAPPDATA 'Programs/Python/Python314/python.exe'
& $python314 -m venv .venv314
.\.venv314\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv314\Scripts\python.exe -m scripts.run_local_api
```

Reuse `.venv314` after initial setup. Swagger UI is at `http://127.0.0.1:8000/docs`. [Backend setup](backend/README.md)

Supabase configuration is optional for the landing page, health endpoint and offline tests. Use the [local development stack runbook](docs/deployment/local-supabase-development.md) for approved local integration. See the [testing strategy](docs/architecture/testing-strategy.md), [CI guide](docs/deployment/ci-workflow.md), and [contributor instructions](AGENTS.md).

## Verify the local account flow

Use the existing lightweight Supabase stack. Retrieve its publishable key locally. Avoid sharing CLI status output, since it can also contain privileged credentials. Keep the existing hosted variables separate. Add these local-only settings to the ignored files using your editor.

| File | Variable | Local value |
| --- | --- | --- |
| `frontend/.env.local` | `NEXT_PUBLIC_CEYLON_LOCAL_AUTH` | `1` |
| `frontend/.env.local` | `NEXT_PUBLIC_LOCAL_SUPABASE_URL` | `http://127.0.0.1:54321` |
| `frontend/.env.local` | `NEXT_PUBLIC_LOCAL_SUPABASE_PUBLISHABLE_KEY` | Local publishable key |
| `backend/.env` | `CEYLON_LOCAL_AUTH` | `true` |
| `backend/.env` | `CEYLON_LOCAL_SUPABASE_URL` | `http://127.0.0.1:54321` |
| `backend/.env` | `CEYLON_LOCAL_SUPABASE_PUBLISHABLE_KEY` | Same local publishable key |
| `backend/.env` | `CEYLON_PROFILE_DB_PASSWORD` | Existing local `cgai_profile_login` password |

From the repository root, run the following in separate PowerShell terminals. Use the local API runner for its Psycopg-compatible Windows event loop.

```powershell
Set-Location backend
.\.venv314\Scripts\python.exe -m scripts.smoke_local_supabase_auth --check --cli-key
.\.venv314\Scripts\python.exe -m scripts.run_local_api
```

```powershell
Set-Location frontend
npm.cmd run dev -- --hostname 127.0.0.1
```

Open `http://localhost:3000/register` and use a unique synthetic `@example.test` address. Read the signup code at `http://127.0.0.1:54324`, verify it, then sign in through `/login`. Save a display profile at `/account`, complete `/onboarding`, and reload `/dashboard` to confirm saved business details persist. Sign out and revisit `/dashboard` to check the redirect. Use `/forgot-password` and `/reset-password` to exercise recovery with a new password, then sign in again. Repeat with a separate browser profile and synthetic account to check data isolation. Keep codes, passwords and tokens out of logs and browser test artifacts. [Process-only local startup](docs/deployment/local-supabase-development.md#start-the-apps-for-manual-dashboard-review)

The account flow is enabled only in the explicit local development mode. Use Language and Appearance in the headers to review English, Sinhala, and Tamil in light, dark, or system mode. Hosted activation remains a separate milestone.
