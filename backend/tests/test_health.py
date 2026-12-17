from collections.abc import AsyncIterator

import httpx
import pytest
from pydantic import ValidationError

from app.core.config import Settings
from app.main import create_app


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


@pytest.fixture
async def client(monkeypatch: pytest.MonkeyPatch) -> AsyncIterator[httpx.AsyncClient]:
    monkeypatch.delenv("CEYLON_APP_VERSION", raising=False)
    monkeypatch.delenv("CEYLON_CORS_ALLOWED_ORIGINS", raising=False)
    transport = httpx.ASGITransport(app=create_app(Settings(_env_file=None)))
    async with httpx.AsyncClient(
        transport=transport, base_url="http://testserver"
    ) as test_client:
        yield test_client


@pytest.mark.anyio
async def test_health_returns_liveness(client: httpx.AsyncClient) -> None:
    response = await client.get("/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "service": "ceylon-global-ai-api",
        "version": "0.1.0",
    }


@pytest.mark.anyio
async def test_health_uses_the_configured_version(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("CEYLON_APP_VERSION", "0.2.0")

    transport = httpx.ASGITransport(app=create_app(Settings(_env_file=None)))
    async with httpx.AsyncClient(
        transport=transport, base_url="http://testserver"
    ) as client:
        response = await client.get("/health")

    assert response.status_code == 200
    assert response.json()["version"] == "0.2.0"


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("origin", "expected_status"),
    [
        ("http://localhost:3000", 200),
        ("http://127.0.0.1:3000", 200),
        ("https://other.example", 400),
    ],
)
async def test_health_cors_preflight(
    client: httpx.AsyncClient, origin: str, expected_status: int
) -> None:
    response = await client.options(
        "/health",
        headers={"Origin": origin, "Access-Control-Request-Method": "GET"},
    )

    assert response.status_code == expected_status
    expected_origin = origin if expected_status == 200 else None
    assert response.headers.get("access-control-allow-origin") == expected_origin


def test_cors_rejects_a_wildcard_origin() -> None:
    with pytest.raises(
        ValidationError, match="CORS origins must list explicit origins"
    ):
        Settings(cors_allowed_origins=["*"], _env_file=None)


@pytest.mark.anyio
@pytest.mark.parametrize("environment", ["production", "staging"])
async def test_non_development_errors_remain_generic_with_debug_requested(
    environment: str,
) -> None:
    app = create_app(Settings(environment=environment, debug=True, _env_file=None))

    @app.get("/test-server-error", include_in_schema=False)
    async def test_server_error() -> None:
        raise RuntimeError("fixture exception details")

    transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
    async with httpx.AsyncClient(
        transport=transport, base_url="http://testserver"
    ) as client:
        response = await client.get("/test-server-error")

    assert response.status_code == 500
    assert response.text == "Internal Server Error"
