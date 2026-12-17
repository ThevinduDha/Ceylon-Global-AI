# Ceylon Global AI API

This FastAPI service is the backend foundation for Ceylon Global AI. Its liveness endpoint reports the API process status. The API router collects HTTP routes, and `app/core/config.py` owns application settings. The `modules`, `schemas`, and `utils` packages are reserved for domain logic, shared schemas, and shared helpers.

## Local setup on Windows

Use the CPython version pinned in [`.python-version`](.python-version). The qualified Windows runtime is standard CPython 3.14.11 x64 with Pillow 13.0.0. From the repository root, run these commands in PowerShell with the explicit path to that interpreter. Create `.venv314` once, then use its executable directly.

```powershell
Set-Location backend
$python314 = Join-Path $env:LOCALAPPDATA 'Programs/Python/Python314/python.exe'
& $python314 --version
& $python314 -m venv .venv314
.\.venv314\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv314\Scripts\python.exe -m scripts.run_local_api
```

Use `requirements.txt` for an API-only install. Keep the original `.venv` for rollback. Local GPU inference uses a separate environment and is disabled by default. [Migration, deployment and rollback](../docs/architecture/phase-12-7c-secure-runtime-migration.md)

## Configuration

| Environment variable | Default |
| --- | --- |
| `CEYLON_APP_NAME` | `Ceylon Global AI API` |
| `CEYLON_APP_VERSION` | `0.1.0` |
| `CEYLON_ENVIRONMENT` | `development` |
| `CEYLON_DEBUG` | `false` |
| `CEYLON_CORS_ALLOWED_ORIGINS` | `["http://localhost:3000","http://127.0.0.1:3000"]` |

When overriding CORS, supply a JSON array of explicit origins, each containing a scheme, host and optional port.

## API endpoints

| Method and path | Purpose |
| --- | --- |
| `GET /health` | Process liveness. Returns `{"status":"ok","service":"ceylon-global-ai-api","version":"0.1.0"}` with the default settings. |
| `GET /docs` | FastAPI Swagger UI |
| `GET /redoc` | ReDoc reference |
| `GET /openapi.json` | OpenAPI schema |

The local base URL is `http://127.0.0.1:8000`.

## Checks

Run these commands from `backend`.

```powershell
.\.venv314\Scripts\python.exe -m pip check
.\.venv314\Scripts\python.exe -m ruff check .
.\.venv314\Scripts\python.exe -m ruff format --check .
.\.venv314\Scripts\python.exe -m pytest
```
