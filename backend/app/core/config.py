from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="CEYLON_",
        env_file=(
            BACKEND_DIR / ".env",
            BACKEND_DIR / ".env.market",
            BACKEND_DIR / ".env.retrieval",
        ),
        env_file_encoding="utf-8",
        hide_input_in_errors=True,
    )

    app_name: str = "Ceylon Global AI API"
    app_version: str = "0.1.0"
    environment: str = "development"
    debug: bool = False
    local_auth: bool = False
    local_actor_access: bool = False
    local_demo_accounts: bool = False
    actor_lookup_db_password: SecretStr = SecretStr("")
    actor_enrol_db_password: SecretStr = SecretStr("")
    payhere_sandbox_enabled: bool = False
    payhere_merchant_id: str = ""
    payhere_merchant_secret: SecretStr = SecretStr("")
    payhere_notify_url: str = ""
    payhere_return_origin: str = "http://127.0.0.1:3000"
    payment_db_password: SecretStr = SecretStr("")
    buyer_db_password: SecretStr = SecretStr("")
    operator_db_password: SecretStr = SecretStr("")
    actor_enrolment_key: SecretStr = SecretStr("")
    export_response_provider: Literal["deterministic", "disabled"] = "deterministic"
    local_consultant_article1_enabled: bool = False
    local_consultant_article1_history_enabled: bool = False
    local_portfolio_description_enabled: bool = False
    local_vision_enabled: bool = False
    local_vision_runtime: Literal["legacy-cu126", "cpu-v5"] = "legacy-cu126"
    local_vision_python: Path | None = Field(default=None, repr=False)
    local_vision_model_dir: Path | None = Field(default=None, repr=False)
    local_supabase_url: str = Field(default="", repr=False)
    local_supabase_publishable_key: SecretStr = SecretStr("")
    local_product_storage_secret: SecretStr = SecretStr("")
    profile_db_password: SecretStr = SecretStr("")
    publication_db_password: SecretStr = SecretStr("")
    market_db_password: SecretStr = SecretStr("")
    retrieval_db_password: SecretStr = SecretStr("")
    regulatory_db_password: SecretStr = SecretStr("")
    publication_signing_key: SecretStr = SecretStr("")
    cors_allowed_origins: list[str] = Field(
        default_factory=lambda: ["http://localhost:3000", "http://127.0.0.1:3000"]
    )
    supabase_url: str = Field(default="", validation_alias="SUPABASE_URL", repr=False)
    supabase_publishable_key: SecretStr = Field(
        default=SecretStr(""), validation_alias="SUPABASE_PUBLISHABLE_KEY"
    )

    @field_validator("cors_allowed_origins")
    @classmethod
    def require_explicit_origins(cls, origins: list[str]) -> list[str]:
        if "*" in origins:
            raise ValueError("CORS origins must list explicit origins")
        return origins
