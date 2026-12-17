# Ceylon Global AI contributor instructions

These instructions apply to contributors and coding agents working in this repository.

## 1. Project overview

Ceylon Global AI is a competition project building a premium AI-powered SaaS platform for Sri Lankan artisans and small-scale craft businesses. The [development roadmap](docs/architecture/development-roadmap.md) is the source of truth for phase order, product requirements, proposed technology and delivery status. Preserve and reuse the existing application, design system, database migrations and verification work.

## 2. Technology stack

| Area | Current tooling and planned use |
| --- | --- |
| Frontend | Next.js App Router, React, strict TypeScript, Tailwind CSS, shadcn/ui, Lucide React, ESLint, React Hook Form, Zod, and Recharts are installed. Vitest and React Testing Library cover units and components, and Playwright covers Chromium browser behavior. |
| Backend | CPython 3.14.11, FastAPI, Uvicorn, Pydantic, Pydantic Settings, Ruff, and Pytest are available. |
| Database and services | Supabase Auth and PostgreSQL are the approved identity and data services. The local provider behavior, profile schema and restricted profile database access have been verified. Application authentication integration is pending. See the roadmap for proposed Storage and retrieval additions. |
| Development | VS Code, Codex, Git, GitHub and PowerShell on Windows. Use `npm.cmd` and the backend virtual environment's Python executable. |

## 3. Architecture rules

- Keep the Next.js frontend in `frontend/` and the FastAPI backend in `backend/`. The frontend owns presentation and interaction. The backend owns API contracts, business rules and authorization.
- Put routes in `frontend/src/app/`, feature-specific UI and state in `frontend/src/features/`, and reusable UI in `frontend/src/components/`. Keep presentation separate from API calls and business logic.
- Keep FastAPI modular. Use `backend/app/api/routes/` for HTTP handling and `backend/app/core/` for configuration and integration. Organize future domain behavior in `backend/app/modules/` and reusable Pydantic contracts in `backend/app/schemas/` when sharing is needed.
- Agree on request and response shapes, status codes, and validation and error behavior before integration. Keep FastAPI's OpenAPI definitions, frontend types or schemas, and fixtures aligned.
- Load configuration through the existing environment handling and Supabase factories. Keep `supabase/migrations/` as the authoritative history for database schema, grants and policies.
- Keep deployment in the existing two applications. Add microservices, layers or abstractions only when the task has a concrete need for them.

## 4. Solo development workflow

- Developer A is the primary solo developer, using VS Code and Codex, and owns architecture, implementation, security, verification, deployment and review.
- The teammate has limited availability and may contribute optional, self-contained work. Every milestone must be deliverable by Developer A independently. Use typed interfaces and synthetic fixtures for optional contributions.
- Group related implementation, tests and documentation into meaningful milestones with clear acceptance criteria. Preserve completed work and use existing components and contracts as the starting point.

## 5. Frontend development standards

- Keep TypeScript strict. Reuse the established shadcn/ui primitives, shared components and layout primitives. Compose existing variants before creating new ones.
- Establish locale and theme conventions early. Build new user-facing features with English, Sinhala and Tamil messages, language-appropriate typography, and persistent light, dark and system preferences. Use semantic CSS tokens and check mobile, tablet, laptop and desktop layouts.
- Provide labeled fields, visible keyboard focus, accessible navigation, forms, charts and AI interactions, and consistent loading, empty, error and success states. Use React Hook Form and Zod when the form or validation warrants them.
- Use purposeful motion to clarify interaction and state. Prefer CSS for simple transitions and opacity or transform for movement. Respect reduced motion, preserve keyboard access and stable layouts, keep client code small, and keep essential content and authentication usable without animation.
- Prefer Server Components where appropriate. Use Client Components for interactivity, browser APIs or client state, and keep the client boundary as small as practical.
- Keep production credentials and private user data out of source and samples. Review shared token and component changes across affected screens. See the [design system guide](docs/architecture/design-system.md).

## 6. Backend development standards

- Keep route handlers focused on HTTP. Use type hints and Pydantic request and response schemas, validate input at boundaries, and use consistent error responses. Separate business services and data access when their responsibilities warrant it.
- Sanitize logs and client-facing errors. Keep credentials, tokens, private data and internal exception details out of responses. Enforce authentication and authorization on protected operations when those features are implemented.
- Run Ruff lint and format checks. Add Pytest coverage for new behavior and regressions, using mocks for external dependencies where appropriate.

## 7. Supabase and database security

- Use modern publishable keys for appropriate client access. Use privileged secret keys only in a trusted server-side environment when explicitly required. Keep them out of frontend code and variables, logs, examples, fixtures and Git. Commit sanitized templates only and keep real environment files ignored.
- Grant only required database privileges. Enable Row Level Security before exposing private data, apply owner-scoped policies, and protect objects with bucket- and owner-scoped Storage policies. Review and test anonymous access and isolation between two users before claiming database security is verified.
- Use version-controlled SQL migrations for schema, grants and policies. Get explicit approval before destructive database changes or cloud project modifications. Keep mutable authenticated client sessions isolated per user or request.
- Treat API reachability, key acceptance, data access and policy enforcement as distinct checks. See the [Supabase architecture and migration guide](docs/architecture/supabase.md) and [local configuration guide](docs/deployment/supabase-local.md).
- Preserve the approved authentication architecture, ordinary-session admission, restricted database roles, owner-bound profile policies and OTP lifecycle safeguards. Follow these boundaries during local integration. Hosted rollout requires separate approval. [Architecture](docs/architecture/authentication-architecture.md) · [Session admission](docs/architecture/ordinary-session-admission-decision.md) · [Restricted roles](docs/architecture/restricted-database-access-decision.md) · [Profile policies](docs/architecture/profile-runtime-access-decision.md) · [Security evidence](docs/architecture/authentication-security-verification.md)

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

- Use one active milestone branch for solo work. Confirm shared API and type contracts before integration and review the `develop` baseline before opening a pull request.
- Coordinate edits to global CSS, shared tokens, shared components and types, package manifests and lockfiles, and database migrations. Agree on edit order or one owner when tasks overlap.
- Preserve existing contributions when resolving a conflict. Review ambiguous changes with the relevant contributor when available, and keep optional work outside the critical path.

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

From `backend/`, using the Python 3.14.11 virtual environment described in the [backend setup guide](backend/README.md):

```powershell
.\.venv314\Scripts\python.exe -m scripts.run_local_api
.\.venv314\Scripts\python.exe -m pip check
.\.venv314\Scripts\python.exe -m ruff check .
.\.venv314\Scripts\python.exe -m ruff format --check .
.\.venv314\Scripts\python.exe -m pytest
```

For a requested read-only live Supabase check, configure the environment as documented and run from `backend/`:

```powershell
.\.venv314\Scripts\python.exe -m scripts.check_supabase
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
- Ship functional AI features with explainable results. Never fabricate market data, citations, metrics or AI results. Keep the pilot focused on batik and handmade textiles and evaluate retrieval, vision and multilingual quality before expanding coverage.
- Use deterministic pricing calculations with explicit inputs. Keep export readiness assessments distinct from marketplace eligibility decisions.
