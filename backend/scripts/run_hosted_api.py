"""Start the hosted preview API with local account and inference modes disabled."""

import os
import sys

import uvicorn
from PIL import __version__ as pillow_version
from pydantic import ValidationError

from app.core.config import Settings
from app.core.staging import StagingConfigurationError, validate_staging


def main() -> None:
    if sys.version_info[:3] != (3, 14, 11) or pillow_version != "13.0.0":
        raise SystemExit("Hosted API requires Python 3.14.11 and Pillow 13.0.0.")
    try:
        settings = Settings()
        port = int(os.environ.get("PORT", "10000"))
    except (ValidationError, ValueError):
        raise SystemExit("Invalid hosted API settings.") from None
    if settings.hosted_staging:
        try:
            validate_staging(settings)
        except StagingConfigurationError as exc:
            raise SystemExit(str(exc)) from None
    if (
        settings.environment not in ("production", "staging")
        or (settings.environment == "staging" and not settings.staging_enabled)
        or settings.debug
        or settings.local_auth
        or settings.local_vision_enabled
        or settings.cors_allowed_origins
        or not 1 <= port <= 65535
    ):
        raise SystemExit(
            "Hosted API requires production preview or explicitly configured staging mode, disabled debug and local modes, "
            "an empty CORS allowlist, and a valid port."
        )
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=port,
        workers=1,
        access_log=False,
        proxy_headers=False,
        log_level="warning",
    )


if __name__ == "__main__":
    main()
