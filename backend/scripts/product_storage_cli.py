"""Read only the modern secret for the verified local product Storage gateway."""

import os
import re
from pathlib import Path

from pydantic import SecretStr

from scripts.smoke_local_supabase_auth import (
    API_URL,
    CLI_PACKAGE,
    SmokeTestError,
    read_cli_key,
    read_command_json,
)

ROOT = Path(__file__).resolve().parents[2]


def local_storage_secret() -> SecretStr:
    # Reuse the existing project checkout and loopback guard before reading
    # privileged runtime configuration from the same pinned CLI.
    publishable = read_cli_key()
    status = read_command_json(
        [
            "npx.cmd" if os.name == "nt" else "npx",
            "--offline",
            "--no-install",
            CLI_PACKAGE,
            "status",
            "--workdir",
            ".",
            "-o",
            "json",
        ],
        ROOT,
        "Local Storage credential lookup",
    )
    secret = status.get("SECRET_KEY")
    if (
        status.get("API_URL") != API_URL
        or status.get("PUBLISHABLE_KEY") != publishable
        or not isinstance(secret, str)
        or not re.fullmatch(r"sb_secret_[A-Za-z0-9_-]{16,}", secret)
    ):
        raise SmokeTestError(
            "The pinned local CLI did not provide the modern Storage credential."
        )
    return SecretStr(secret)
