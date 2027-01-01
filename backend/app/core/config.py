from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr, field_validator, model_validator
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
    hosted_staging: bool = False
    staging_password_signup: bool = False
    local_password_signup: bool = False
    staging_project_ref: str = ""
    staging_web_origin: str = ""
    staging_gateway_key: SecretStr = SecretStr("")
    staging_db_host: str = ""
    staging_db_ca: Path | None = Field(default=None, repr=False)
    staging_storage_secret: SecretStr = SecretStr("")
    local_auth: bool = False
    local_actor_access: bool = False
    local_demo_accounts: bool = False
    actor_lookup_db_password: SecretStr = SecretStr("")
    actor_enrol_db_password: SecretStr = SecretStr("")
    payhere_sandbox_enabled: bool = False
    payment_simulation_enabled: bool = False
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
    gemini_enabled: bool = False
    gemini_api_key: SecretStr = SecretStr("")
    gemini_model: Literal["gemini-3.5-flash-lite"] = "gemini-3.5-flash-lite"
    gemini_free_tier_confirmed: bool = False
    gemini_daily_request_limit: int = Field(default=20, ge=1, le=100)
    gemini_portfolio_enabled: bool = False
    gemini_product_enabled: bool = False
    gemini_consultant_enabled: bool = False
    local_vision_enabled: bool = False
    local_vision_runtime: Literal["legacy-cu126", "cpu-v5"] = "legacy-cu126"

    @model_validator(mode="after")
    def gemini_configuration(self):
        features = (
            self.gemini_portfolio_enabled
            or self.gemini_product_enabled
            or self.gemini_consultant_enabled
        )
        if features and not self.gemini_enabled:
            raise ValueError(
                "Gemini must be enabled before selecting a Gemini feature."
            )
        if self.gemini_enabled and (
            not self.gemini_api_key.get_secret_value().strip()
            or not self.gemini_free_tier_confirmed
        ):
            raise ValueError(
                "Gemini requires a server-only key and confirmation of an unbilled free-tier project."
            )
        if (
            (self.gemini_portfolio_enabled and self.local_portfolio_description_enabled)
            or (self.gemini_product_enabled and self.local_vision_enabled)
            or (
                self.gemini_consultant_enabled
                and self.local_consultant_article1_enabled
            )
        ):
            raise ValueError("Select one provider for each AI feature.")
        return self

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

    @property
    def staging_enabled(self) -> bool:
        return (
            self.hosted_staging
            and self.environment == "staging"
            and not self.local_auth
        )

    @property
    def account_enabled(self) -> bool:
        return self.staging_enabled or (
            self.local_auth and self.environment == "development"
        )

    @property
    def staging_password_signup_enabled(self) -> bool:
        return self.staging_enabled and self.staging_password_signup

    @property
    def password_signup_enabled(self) -> bool:
        return self.staging_password_signup_enabled or (
            self.account_enabled
            and self.local_actor_access
            and self.local_password_signup
            and not self.hosted_staging
        )

    @property
    def actors_enabled(self) -> bool:
        return self.staging_enabled or (
            self.account_enabled and self.local_actor_access
        )

    @property
    def allowed_request_origins(self) -> list[str]:
        if self.staging_enabled:
            return [self.staging_web_origin]
        return self.cors_allowed_origins

    @field_validator("cors_allowed_origins")
    @classmethod
    def require_explicit_origins(cls, origins: list[str]) -> list[str]:
        if "*" in origins:
            raise ValueError("CORS origins must list explicit origins")
        return origins
