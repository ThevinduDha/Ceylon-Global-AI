"""Explicit, fail-closed configuration for a separate hosted staging project."""

import re
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlsplit

from app.core.config import Settings

_PROJECT_REF = re.compile(r"[a-z0-9]{20}")
_POOLER = re.compile(r"aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com")
_SECRET_KEY = re.compile(r"sb_secret_[A-Za-z0-9_-]{16,}")
_PUBLISHABLE_KEY = re.compile(r"sb_publishable_[A-Za-z0-9_-]+")
_PUBLIC_HOST = re.compile(r"(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}")


class StagingConfigurationError(RuntimeError):
    """Sanitized staging configuration failure."""


def https_origin(value: str) -> bool:
    try:
        url = urlsplit(value)
        return bool(
            url.scheme == "https"
            and url.hostname
            and _PUBLIC_HOST.fullmatch(url.hostname)
            and url.netloc == url.hostname
            and value == f"https://{url.hostname}"
        )
    except ValueError:
        return False


@dataclass(frozen=True, slots=True)
class StagingDatabaseTarget:
    project_ref: str
    host: str
    ca: Path

    def __post_init__(self):
        if not _PROJECT_REF.fullmatch(self.project_ref):
            raise StagingConfigurationError("Invalid staging project reference.")
        if self.host != f"db.{self.project_ref}.supabase.co" and not _POOLER.fullmatch(
            self.host
        ):
            raise StagingConfigurationError(
                "Staging requires an approved Supabase database endpoint."
            )
        if not self.ca.is_absolute() or not self.ca.is_file():
            raise StagingConfigurationError(
                "Staging requires the reviewed database CA file."
            )

    def connection_user(self, role: str) -> str:
        if _POOLER.fullmatch(self.host):
            return f"{role}.{self.project_ref}"
        return role


def staging_database(settings: Settings) -> StagingDatabaseTarget:
    if settings.staging_db_ca is None:
        raise StagingConfigurationError("Staging database CA is required.")
    return StagingDatabaseTarget(
        settings.staging_project_ref, settings.staging_db_host, settings.staging_db_ca
    )


def validate_staging(settings: Settings) -> None:
    """All settings are verified before enabling any staging request."""
    if (
        not settings.staging_enabled
        or settings.debug
        or settings.local_actor_access
        or settings.local_demo_accounts
        or settings.local_vision_python is not None
        or settings.local_vision_model_dir is not None
        or settings.export_response_provider != "disabled"
        or settings.local_vision_enabled
        or settings.local_consultant_article1_enabled
        or settings.local_consultant_article1_history_enabled
        or settings.local_portfolio_description_enabled
        or settings.cors_allowed_origins
        or settings.local_supabase_url
        or settings.local_supabase_publishable_key.get_secret_value()
        or settings.local_product_storage_secret.get_secret_value()
    ):
        raise StagingConfigurationError(
            "Staging disallows local and browser-to-API modes."
        )
    if (
        not _PROJECT_REF.fullmatch(settings.staging_project_ref)
        or settings.supabase_url
        != f"https://{settings.staging_project_ref}.supabase.co"
        or not _PUBLISHABLE_KEY.fullmatch(
            settings.supabase_publishable_key.get_secret_value()
        )
        or not https_origin(settings.staging_web_origin)
    ):
        raise StagingConfigurationError(
            "Staging project and web origin must match the approved HTTPS configuration."
        )
    staging_database(settings)
    secrets = (
        settings.staging_gateway_key,
        settings.actor_enrolment_key,
        settings.publication_signing_key,
    )
    values = [secret.get_secret_value() for secret in secrets]
    if not all(
        re.fullmatch(r"[A-Za-z0-9_-]{32,128}", value) for value in values
    ) or len(set(values)) != len(values):
        raise StagingConfigurationError(
            "Staging requires distinct strong gateway, enrolment and signing secrets."
        )
    passwords = (
        settings.profile_db_password,
        settings.publication_db_password,
        settings.actor_lookup_db_password,
        settings.actor_enrol_db_password,
        settings.buyer_db_password,
        settings.operator_db_password,
    )
    values = [password.get_secret_value() for password in passwords]
    optional_passwords = (
        settings.market_db_password.get_secret_value(),
        settings.retrieval_db_password.get_secret_value(),
        settings.payment_db_password.get_secret_value(),
    )
    configured = values + [value for value in optional_passwords if value]
    if (
        not all(values)
        or any("\x00" in value for value in configured)
        or len(set(configured)) != len(configured)
    ):
        raise StagingConfigurationError(
            "Dedicated restricted staging database credentials are required."
        )
    if not _SECRET_KEY.fullmatch(settings.staging_storage_secret.get_secret_value()):
        raise StagingConfigurationError(
            "Staging requires an authorized server-only Storage secret."
        )

    if settings.payhere_sandbox_enabled:
        from app.modules.payhere import enabled

        if not enabled(settings):
            raise StagingConfigurationError(
                "Staging requires complete sandbox payment configuration."
            )
    elif (
        settings.payhere_merchant_id
        or settings.payhere_merchant_secret.get_secret_value()
        or settings.payment_db_password.get_secret_value()
    ):
        raise StagingConfigurationError(
            "Disabled sandbox payments must have no payment credentials."
        )
