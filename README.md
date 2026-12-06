# Ceylon Global AI

Ceylon Global AI is a competition project building a premium AI-powered workspace for Sri Lankan artisans and small-scale craft businesses. It helps them present their products, assess export readiness and understand international markets. Developer A leads development in VS Code with Codex, and teammate contributions are optional.

The repository includes a responsive public landing page, reusable UI, an authentication preview, a FastAPI health endpoint, and automated tests. Supabase Auth and the restricted profile database boundary have been verified locally. The current milestone connects the existing authentication UI and backend to that local foundation. Hosted migration, backup and restore validation are deferred. See the [development roadmap](docs/architecture/development-roadmap.md) for product requirements, phase order and verification status.

## Local setup

Use Windows PowerShell with Node.js 22.18.0, npm 10.9.3, and Python 3.10.6. Run the blocks below in separate terminals, each starting from the repository root.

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
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Reuse the existing virtual environment if it is already set up. Swagger UI is at `http://127.0.0.1:8000/docs`.

Supabase configuration is optional for the landing page, health endpoint and offline tests. Use the [local development stack runbook](docs/deployment/local-supabase-development.md) for approved local integration. See the [testing strategy](docs/architecture/testing-strategy.md), [CI guide](docs/deployment/ci-workflow.md), and [contributor instructions](AGENTS.md).
