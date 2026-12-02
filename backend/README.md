# Ceylon Global AI API

This FastAPI service is the backend foundation for Ceylon Global AI. Its liveness endpoint reports the API process status. The API router collects HTTP routes, and `app/core/config.py` owns application settings. The `modules`, `schemas`, and `utils` packages are reserved for domain logic, shared schemas, and shared helpers.

## Local setup on Windows

Use Python 3.10.6. From the repository root, run these commands in PowerShell. The virtual environment's executable works without activating it.

```powershell
Set-Location backend
python --version
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Use `requirements.txt` for a runtime-only install. The API runs with its built-in defaults.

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
.\.venv\Scripts\python.exe -m pip check
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m ruff format --check .
.\.venv\Scripts\python.exe -m pytest
```
