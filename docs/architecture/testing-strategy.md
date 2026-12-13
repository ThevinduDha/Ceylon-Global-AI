# Testing strategy

Use the smallest test that exercises the behavior. Keep unit, component and browser tests independent of real accounts and cloud credentials.

| Location | Coverage |
| --- | --- |
| `frontend/tests/unit/` | Pure utilities and Supabase configuration validation with synthetic values |
| `frontend/tests/components/` | Shared UI, accessible names, interaction and validation using React Testing Library and jsdom |
| `frontend/tests/e2e/` | Next.js production build in Chromium against the homepage and design system |
| `backend/tests/` | FastAPI liveness, settings, CORS and mocked Supabase responses |

Use `*.test.ts` for unit tests, `*.test.tsx` for React component tests, and `*.spec.ts` for Playwright. Frontend shared setup restores mocks and environment stubs and cleans up mounted React components. Use accessible role and label queries. Record a behavior or regression in each new test, with representative loading, error and empty states where appropriate. Keep feature fixtures synthetic, and stub time, network and environment dependencies as needed.

## Run the suites locally

From `frontend/` in PowerShell:

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run test:watch
npm.cmd run build
npx.cmd playwright install chromium
npm.cmd run test:e2e
npm.cmd run test:e2e:ui
```

Run the watch and UI commands separately. Playwright starts the production build on loopback port 3100 and stops the server afterward. Free the port or stop your own existing server before running the suite. Chromium runs at 375px, 768px and 1440px. The suite blocks external web requests and checks for uncaught browser errors. On failure, look in `test-results/` for screenshots and traces or open the HTML report with `npx.cmd playwright show-report`. A headless-only Chromium install is sufficient for the headless suite.

From `backend/`:

```powershell
.\.venv314\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv314\Scripts\python.exe -m pip check
.\.venv314\Scripts\python.exe -m ruff check .
.\.venv314\Scripts\python.exe -m ruff format --check .
.\.venv314\Scripts\python.exe -m pytest
```

The health tests use HTTPX's in-process ASGI transport on AnyIO's asyncio backend. This retains the existing HTTPX dependency used by Supabase while avoiding the deprecated Starlette `TestClient` fallback to HTTPX. Starlette documents HTTPX2 as the supported transport for its `TestClient`. HTTPX's ASGI transport does not run lifespan events, so use a live server or an explicit lifespan harness if future tests need that coverage. [Starlette TestClient](https://starlette.dev/testclient/) · [HTTPX transports](https://www.python-httpx.org/advanced/transports/#asgi-transport)

`pip check` verifies dependency compatibility. Python vulnerability scanning requires a dedicated scanner and remains unverified in the current setup.

## Local integration smoke test

Start the frontend on `127.0.0.1:3000` and FastAPI on `127.0.0.1:8000` in separate terminals using the commands in [AGENTS.md](../../AGENTS.md). Confirm the configured frontend API base URL matches the backend before sending requests.

- Check `GET /` and `GET /design-system` on the frontend.
- Check `GET /health`, `GET /docs`, and `GET /openapi.json` on FastAPI.
- Send an `OPTIONS /health` preflight with `Access-Control-Request-Method: GET` from `http://127.0.0.1:3000`, then repeat with an unapproved origin. Verify the allowed CORS header and the denied response.
- Stop the temporary servers when done. These checks establish service availability and CORS behavior for the foundation. Business workflow integration belongs to tests for those features.

## Separate live Supabase check

Follow the [local Supabase guide](../deployment/supabase-local.md). From `backend/` run `.\.venv314\Scripts\python.exe -m scripts.check_supabase` for API reachability and publishable-key acceptance. Keep this check outside automated CI. Database query verification awaits an approved application table and column. The current browser suite covers Chromium and representative keyboard behavior. Other browsers and manual screen-reader testing are separate checks.
