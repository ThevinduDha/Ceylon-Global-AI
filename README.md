# Ceylon Global AI

Ceylon Global AI is a competition project for Sri Lankan artisans and small-scale craft businesses. It aims to help them assess export readiness and understand international markets.

The current foundation includes a Next.js welcome page and design-system showcase, a FastAPI health endpoint, Supabase clients, and automated tests. Supabase API reachability and publishable-key acceptance have been verified. Database query verification awaits application tables. The core website comes next, followed by advanced market intelligence, AI and RAG.

## Local setup

Use Windows PowerShell with Node.js 22.18.0, npm 10.9.3, and Python 3.10.6. Run the blocks below in separate terminals, each starting from the repository root.

**Frontend**

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev -- --hostname 127.0.0.1
```

Open `http://127.0.0.1:3000`. The development showcase is at `/design-system`.

**Backend**

```powershell
Set-Location backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Reuse the existing virtual environment if it is already set up. Swagger UI is at `http://127.0.0.1:8000/docs`.

Supabase configuration is optional for the welcome page, health endpoint and automated tests. Use the [local Supabase guide](docs/deployment/supabase-local.md) for live verification. See the [testing strategy](docs/architecture/testing-strategy.md) for local checks, the [CI guide](docs/deployment/ci-workflow.md) for GitHub checks, and [AGENTS.md](AGENTS.md) for collaboration rules.
