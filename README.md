# Ceylon Global AI · Lotus Bloom

Lotus Bloom is a local hackathon MVP for Sri Lankan artisans and small craft businesses. A workshop preparing to sell overseas needs to organize its catalogue, understand the basis for market and pricing information, and decide which product and contact details a buyer may see. Lotus Bloom brings those tasks into one workspace.

## What the MVP does

| User | Available journey |
| --- | --- |
| Artisan or business owner | Register, verify an email address, complete onboarding, maintain a private catalogue, upload product photos, review Studio suggestions, explore markets, calculate prices, assess export readiness and publish an explicitly approved portfolio edition. |
| Global Buyer | Sign in to the Buyer gallery, search approved artisan and product listings, and save a private collection. |
| International visitor | Browse and filter the opt-in artisan directory, open approved showcases and view their approved images, descriptions and contact information without an account. |
| Internal data operator | Inspect read-only source, ingestion and quality evidence in the Operator workspace. The restricted CLI supports validation and ingestion dry runs. |

**AI Product Studio** uses pinned local OpenCLIP CPU inference to propose or abstain on visual attributes. The owner confirms or corrects suggestions. **AI Export Consultant** uses local Qwen generation for the reviewed Article 1 scope of EU textile Regulation 1007/2011, with attributed citations and optional private consultation history. **Portfolio assistance** uses local Qwen to draft copy from confirmed facts. The owner edits the draft and separately approves publication and discovery. The interface supports English, Sinhala and Tamil, with responsive layouts and light, dark and system themes.

## Architecture and repository

Next.js owns the workspace, visitor experience and same-origin application routes. FastAPI owns the API contracts, business rules and authorization. Supabase Auth identifies the owner, PostgreSQL stores versioned records under restricted access, and private Storage serves catalogue images through authorized routes. Approved public editions expose selected content through restricted projections. Local model workers run separately from the request-serving process.

| Directory | Contents |
| --- | --- |
| `frontend/` | Next.js App Router, React, strict TypeScript, Tailwind CSS and shadcn/ui. Vitest and Chromium verification. |
| `backend/` | CPython, FastAPI, Uvicorn, Pydantic, inference adapters and operator scripts. Ruff and Pytest. |
| `supabase/` | Authoritative SQL migrations and local policy verification. |
| `data/`, `research/` | Dataset definitions, experiment resources and local artifact conventions. |
| `docs/` | Runbooks, architecture decisions, contracts and verification history. |

## Local setup

Use Windows PowerShell with Node.js 22.18.0, npm 10.9.3 and CPython 3.14.11 x64. On initial setup, run the following blocks in separate terminals from the repository root.

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev -- --hostname 127.0.0.1
```

```powershell
Set-Location backend
$python314 = Join-Path $env:LOCALAPPDATA 'Programs/Python/Python314/python.exe'
& $python314 -m venv .venv314
.\.venv314\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv314\Scripts\python.exe -m scripts.run_local_api
```

The public landing page is at `http://localhost:3000`, and the backend health endpoint is at `http://127.0.0.1:8000/health`. The component and synthetic auth previews live at `/design-system` and `/auth-preview`. Reuse the virtual environment after initial setup. [Backend setup](backend/README.md)

### Run the functional hackathon demo

Start Docker Desktop with the existing provisioned Supabase project. From the repository root, use the Windows account that prepared the local demo vaults.

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\backend\scripts\start_hackathon_demo.ps1 -EnableActorSwitching
```

Open [the landing page](http://localhost:3000/) or [workspace chooser](http://localhost:3000/portals) after the launcher reports readiness. Use **Try demo** to enter a seeded workspace. Keep the launcher terminal open and press **Ctrl+C** there to stop the application processes it started. Reused listeners keep their original terminals.

Public discovery and showcase media require the existing restricted publication-reader credential. To enter it privately, add `-PromptPublicationReader` when starting a stopped API. [Startup and recovery runbook](docs/deployment/hackathon-demo-runbook.md) · [Judge walkthrough](docs/demo/hackathon-walkthrough.md)

## Evidence, privacy and limits

- **Retained evidence.** Market Intelligence uses attributed World Bank World Development Indicators for aggregate country context. Consultant uses an individually cleared, pinned EUR-Lex edition within the approved Article 1 scope. The registry records scope, source, permission and provenance. [H4 operator verification](docs/architecture/hackathon-h4-feature-api-actor-completion.md#h43-public-artisan-discovery-and-source-verification)
- **Synthetic and deterministic paths.** The fictional marketplace cohort demonstrates comparative presentation with explicit labels. Pricing calculates from explicit costs and assumptions. Export Readiness reports preparation gaps and coverage, with separate approval boundaries for regulatory findings.
- **Privacy.** Ordinary artisan sessions and owner-scoped database policies protect catalogue data, images and history. The owner approves the precise showcase edition and separately opts into public discovery. Withdrawal removes the published view and its media from the application. Use the ignored local configuration for credentials. [Auth architecture](docs/architecture/authentication-architecture.md) · [Portfolio architecture](docs/architecture/product-portfolio-architecture.md)
- **Local MVP status.** H6 recorded acceptance for its local scope, including genuine Studio inference. Retained evidence also covers Consultant and portfolio generation. H8.7 records the premium stack rehearsal, the publication-reader blocker, and the remaining owner and GitHub acceptance steps. The intermittent Studio cold-start timeout remains a demo limitation. [H6 acceptance](docs/architecture/hackathon-h6-5-2-mvp-acceptance.md) · [H8.7 integration and acceptance](docs/architecture/hackathon-h8-7-final-integration-and-acceptance.md)
- **Deferred and separately gated.** Commercial marketplace collection, wider regulatory guidance, CPU vector compatibility, broader model and language evaluation, and hosted rollout remain outside the verified demo. Hosted deployment and production certification require their own review. [Development roadmap](docs/architecture/development-roadmap.md)

[Contributor instructions](AGENTS.md) · [Testing strategy](docs/architecture/testing-strategy.md) · [Local Supabase development](docs/deployment/local-supabase-development.md)
