# Ceylon Global AI contributor instructions

These instructions apply to both developers and coding agents working in this repository.

## 1. Project overview

Ceylon Global AI is a two-person competition project for Sri Lankan artisans and small-scale craft businesses. The platform will help them evaluate export readiness and understand international market opportunities.

- **Implemented:** Next.js welcome page, shared UI and the temporary `/design-system` showcase, FastAPI liveness and API documentation, and Supabase client configuration. The Supabase API responded and accepted the publishable key. Application database queries await application tables.
- **Planned:** Build the core website first, including account, business, product and portfolio interfaces and their supporting APIs. Advanced market intelligence, AI, RAG and machine learning belong to later phases.

## 2. Technology stack

| Area | Current tooling and planned use |
| --- | --- |
| Frontend | Next.js App Router, React, strict TypeScript, Tailwind CSS, shadcn/ui, Lucide React, ESLint, React Hook Form, Zod, and Recharts are installed. Vitest and React Testing Library cover units and components, and Playwright covers Chromium browser behavior. |
| Backend | Python 3.10.6, FastAPI, Uvicorn, Pydantic, Pydantic Settings, Ruff, and Pytest are available. |
| Database and services | Supabase PostgreSQL is the planned application data store. The JavaScript and Python clients are installed. Application schema, Supabase Auth, Supabase Storage and pgvector integration are planned. |
| Development | VS Code, Codex, Git, GitHub and PowerShell on Windows. Use `npm.cmd` and the backend virtual environment's Python executable. |

## 3. Architecture rules

- Keep the Next.js frontend in `frontend/` and the FastAPI backend in `backend/`. The frontend owns presentation and interaction. The backend owns API contracts, business rules and authorization.
- Put routes in `frontend/src/app/`, feature-specific UI and state in `frontend/src/features/`, and reusable UI in `frontend/src/components/`. Keep presentation separate from API calls and business logic.
- Keep FastAPI modular. Use `backend/app/api/routes/` for HTTP handling and `backend/app/core/` for configuration and integration. Organize future domain behavior in `backend/app/modules/` and reusable Pydantic contracts in `backend/app/schemas/` when sharing is needed.
- Agree on request and response shapes, status codes, and validation and error behavior before integration. Keep FastAPI's OpenAPI definitions, frontend types or schemas, and fixtures aligned.
- Load configuration through the existing environment handling and Supabase factories. Keep `supabase/migrations/` as the authoritative history for database schema, grants and policies.
- Keep deployment in the existing two applications. Add microservices, layers or abstractions only when the task has a concrete need for them.

## 4. Team responsibilities

- **Developer A, Team Leader:** Own architecture, backend development, database and Supabase configuration, authentication integration, API contracts, security, business logic, frontend/backend integration, AI/RAG/ML, testing, deployment, shared infrastructure and pull request review.
- **Developer B, Frontend UI Developer:** Own assigned landing page UI, authentication interfaces, dashboard layout, business onboarding forms, product management interfaces, portfolio interfaces, feature-specific components and responsive improvements.
- Scope Developer B's tasks to fit limited availability. Supply typed mock data, component props and callbacks so interface work can proceed independently of backend implementation and privileged access. Both developers agree on interface contracts before integration.

## 5. Frontend development standards

- Keep TypeScript strict. Reuse the established shadcn/ui primitives, shared components and layout primitives. Compose existing variants before creating new ones.
- Use semantic CSS tokens and mobile-first layouts. Provide labeled fields, visible keyboard focus, accessible interaction, and clear loading, error and empty states. Use React Hook Form and Zod when the form or validation warrants them.
- Prefer Server Components where appropriate. Use Client Components for interactivity, browser APIs or client state, and keep the client boundary as small as practical.
- Keep production credentials and private user data out of source and samples. Coordinate changes to shared design tokens, `globals.css` and existing shared components with the team leader. See the [design system guide](docs/architecture/design-system.md).

## 6. Backend development standards

- Keep route handlers focused on HTTP. Use type hints and Pydantic request and response schemas, validate input at boundaries, and use consistent error responses. Separate business services and data access when their responsibilities warrant it.
- Sanitize logs and client-facing errors. Keep credentials, tokens, private data and internal exception details out of responses. Enforce authentication and authorization on protected operations when those features are implemented.
- Run Ruff lint and format checks. Add Pytest coverage for new behavior and regressions, using mocks for external dependencies where appropriate.

## 7. Supabase and database security

- Use modern publishable keys for appropriate client access. Use privileged secret keys only in a trusted server-side environment when explicitly required. Keep them out of frontend code and variables, logs, examples, fixtures and Git. Commit sanitized templates only and keep real environment files ignored.
- Grant only required database privileges. Enable Row Level Security before exposing private data, apply owner-scoped policies, and protect objects with bucket- and owner-scoped Storage policies. Review and test anonymous access and isolation between two users before claiming database security is verified.
- Use version-controlled SQL migrations for schema, grants and policies. Get explicit approval before destructive database changes or cloud project modifications. Keep mutable authenticated client sessions isolated per user or request.
- Treat API reachability, key acceptance, data access and policy enforcement as distinct checks. See the [Supabase architecture and migration guide](docs/architecture/supabase.md) and [local configuration guide](docs/deployment/supabase-local.md).

## 8. Git and GitHub workflow

The following is the planned workflow. Branch creation belongs to a separate task.

| Branch | Purpose |
| --- | --- |
| `main` | Stable, reviewed versions |
| `develop` | Integration branch |
| `feature/*` | Short-lived branches for individual features |
| `fix/*` | Short-lived branches for bug fixes |

Normally branch from the latest `develop`, integrate feature and fix work through reviewed pull requests to `develop`, and promote reviewed changes to `main`. Keep commits small and focused, review the changed files before committing, and use descriptive Conventional Commit messages such as `feat: add business onboarding form`. Keep unrelated changes out of feature pull requests. Use pull requests for changes to `main` in normal development. Force-push only with explicit approval. Codex commits or pushes only when requested.

Examples: `feature/ui-landing-page`, `feature/ui-auth-pages`, `feature/ui-dashboard-layout`, `feature/ui-business-onboarding`, `feature/auth-backend`, `feature/business-api`, and `feature/product-api`.

## 9. Merge conflict prevention

- Assign each task an owner, branch and feature directory. Agree on shared API and type contracts before parallel implementation, and synchronize regularly with `develop` once it exists.
- Coordinate edits to global CSS, shared tokens, shared components and types, package manifests and lockfiles, and database migrations. Agree on edit order or one owner when tasks overlap.
- Preserve both developers' work when resolving a conflict. Discuss ambiguous changes with the relevant owner before choosing what to keep.

## 10. Codex implementation workflow

1. **Before implementation:** Read applicable `AGENTS.md` files. Check the current branch and Git status, inspect relevant files, confirm the requested scope, and identify dependencies, affected files and behavior to preserve.
2. **During implementation:** Stay within the task, reuse existing code, and make the smallest maintainable change. Add dependencies only when needed. Preserve unrelated work, keep credentials out of tool output and changes, and leave future-phase features for their assigned tasks.
3. **After implementation:** Run relevant verification, claim only checks that completed successfully, and report changed files, actual test results, warnings, limitations, unresolved issues and Git status. Stop after the requested task.

## 11. Verification commands

Run each command from the indicated directory in PowerShell. Keep a separate terminal for each development server.

From `frontend/`:

```powershell
npm.cmd run dev -- --hostname 127.0.0.1
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run test:watch
npm.cmd run build
npx.cmd playwright install chromium
npm.cmd run test:e2e
npm.cmd run test:e2e:ui
```

Build before running Playwright. Run the watch and UI commands separately as needed. See the [testing strategy](docs/architecture/testing-strategy.md) for test directories and smoke checks, and the [CI guide](docs/deployment/ci-workflow.md) for pull request checks.

From `backend/`, using the existing virtual environment:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
.\.venv\Scripts\python.exe -m pip check
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m ruff format --check .
.\.venv\Scripts\python.exe -m pytest
```

For a requested read-only live Supabase check, configure the environment as documented and run from `backend/`:

```powershell
.\.venv\Scripts\python.exe -m scripts.check_supabase
```

The default check covers API reachability and publishable-key acceptance. Keep live checks separate from automated tests and CI. Database verification needs a separate approved query as explained in the [local configuration guide](docs/deployment/supabase-local.md). See the [backend README](backend/README.md) for setup and endpoint details.

## 12. Definition of done

- The requested behavior is implemented, existing behavior is preserved, and relevant checks pass.
- Responsive layout and accessibility have been considered and verified where applicable.
- Secrets and unrelated edits stay out of the change. Update relevant documentation and report known limitations.
- The focused change and verification results are ready for developer review.

## 13. Future AI and research standards

- Record dataset provenance, access permissions, versions, experiment settings, baselines and evaluation metrics so experiments can be reproduced. Label synthetic and real data clearly and report only observed research results.
- Ground recommendations in evidence and require human confirmation where appropriate. Cite source evidence for RAG responses and abstain when the evidence is insufficient.
- Use deterministic pricing calculations with explicit inputs. Keep export readiness assessments distinct from marketplace eligibility decisions.
