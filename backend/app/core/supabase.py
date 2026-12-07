import re
from urllib.parse import urlsplit

from httpx import InvalidURL
from supabase import Client, ClientOptions, SupabaseException, create_client

from app.core.config import Settings


class SupabaseConfigurationError(RuntimeError):
    """Supabase configuration is missing or invalid."""


def get_supabase_config(settings: Settings) -> tuple[str, str]:
    url = (
        settings.local_supabase_url if settings.local_auth else settings.supabase_url
    ).strip()
    secret = (
        settings.local_supabase_publishable_key
        if settings.local_auth
        else settings.supabase_publishable_key
    )
    key = secret.get_secret_value().strip()
    if not url or not key:
        raise SupabaseConfigurationError(
            "Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY for the configured mode."
        )
    if not re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]+", key):
        raise SupabaseConfigurationError(
            "SUPABASE_PUBLISHABLE_KEY must be a modern publishable key."
        )

    if settings.local_auth:
        if settings.environment != "development" or url != "http://127.0.0.1:54321":
            raise SupabaseConfigurationError(
                "Expected the approved local Supabase origin."
            )
        return url, key

    try:
        origin = urlsplit(url)
        valid_origin = (
            origin.scheme == "https"
            and origin.hostname
            and origin.username is None
            and origin.password is None
            and origin.path in ("", "/")
            and not origin.query
            and not origin.fragment
            and "\\" not in url
            and (origin.port is None or origin.port > 0)
            and not any(char.isspace() for char in url)
        )
    except ValueError:
        valid_origin = False

    if not valid_origin:
        raise SupabaseConfigurationError(
            "SUPABASE_URL must be an HTTPS project origin."
        )

    return f"https://{origin.netloc}", key


def create_supabase_client(settings: Settings) -> Client:
    """Create a fresh client with session persistence and refresh disabled."""
    url, key = get_supabase_config(settings)
    try:
        return create_client(
            url,
            key,
            options=ClientOptions(persist_session=False, auto_refresh_token=False),
        )
    except (SupabaseException, InvalidURL, ValueError):
        raise RuntimeError("Supabase client initialization failed.") from None
