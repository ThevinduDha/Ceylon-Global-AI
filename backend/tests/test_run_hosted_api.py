import pytest

from app.core.config import Settings
from scripts import run_hosted_api


@pytest.fixture
def hosted_environment(monkeypatch):
    for key, value in {
        "CEYLON_ENVIRONMENT": "production",
        "CEYLON_DEBUG": "false",
        "CEYLON_LOCAL_AUTH": "false",
        "CEYLON_LOCAL_VISION_ENABLED": "false",
        "CEYLON_CORS_ALLOWED_ORIGINS": "[]",
        "CEYLON_EXPORT_RESPONSE_PROVIDER": "deterministic",
        "PORT": "10000",
    }.items():
        monkeypatch.setenv(key, value)
    monkeypatch.setattr(run_hosted_api, "Settings", lambda: Settings(_env_file=None))


def test_hosted_api_startup_options(hosted_environment, monkeypatch):
    calls = []
    monkeypatch.setattr(
        run_hosted_api.uvicorn,
        "run",
        lambda *args, **options: calls.append((args, options)),
    )

    run_hosted_api.main()

    assert calls == [
        (
            ("app.main:app",),
            {
                "host": "0.0.0.0",
                "port": 10000,
                "workers": 1,
                "access_log": False,
                "proxy_headers": False,
                "log_level": "warning",
            },
        )
    ]


@pytest.mark.parametrize(
    ("key", "value"),
    [
        ("CEYLON_ENVIRONMENT", "development"),
        ("CEYLON_DEBUG", "true"),
        ("CEYLON_LOCAL_AUTH", "true"),
        ("CEYLON_LOCAL_VISION_ENABLED", "true"),
        ("CEYLON_CORS_ALLOWED_ORIGINS", '["https://www.example.test"]'),
        ("CEYLON_CORS_ALLOWED_ORIGINS", "malformed"),
        ("CEYLON_EXPORT_RESPONSE_PROVIDER", "unapproved"),
        ("PORT", "65536"),
    ],
)
def test_hosted_api_rejects_unsafe_settings(
    hosted_environment, monkeypatch, key, value
):
    monkeypatch.setenv(key, value)
    monkeypatch.setattr(
        run_hosted_api.uvicorn, "run", lambda *args, **kw: pytest.fail()
    )

    with pytest.raises(SystemExit, match=r"^(Hosted API requires|Invalid hosted API)"):
        run_hosted_api.main()
