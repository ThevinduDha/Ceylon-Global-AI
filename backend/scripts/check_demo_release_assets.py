"""Check current local build assets against configured private values without logging them."""

import argparse
import json
import re
import subprocess
from datetime import datetime, timezone
from pathlib import Path

from dotenv import dotenv_values

from scripts.prepare_demo_ingestion import require_local_demo
from scripts.prepare_password_demo import ROOT

PRIVATE = re.compile(
    r"PASSWORD|SECRET|TOKEN|SIGNING_KEY|API_KEY|ENROLMENT_KEY|DATABASE_URL"
)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--local-demo", action="store_true", required=True)
    parser.parse_args()
    require_local_demo()
    values: set[bytes] = set()
    for directory in (ROOT / "backend", ROOT / "frontend"):
        for file in directory.glob(".env*"):
            if not file.is_file() or file.name.endswith(".example"):
                continue
            for key, value in dotenv_values(file, interpolate=False).items():
                if (
                    "PUBLISHABLE" not in key
                    and PRIVATE.search(key)
                    and value
                    and len(value) >= 16
                ):
                    values.add(value.encode("utf-8"))
    if not values:
        raise RuntimeError("Private configuration inventory unavailable.")
    directory = ROOT / "frontend/.next/static"
    files = [
        file
        for file in directory.rglob("*")
        if file.is_file() and file.suffix in {".js", ".css", ".map", ".json", ".html"}
    ]
    if not files:
        raise RuntimeError("Build the frontend before checking release assets.")
    for file in files:
        content = file.read_bytes()
        if any(value in content for value in values):
            raise RuntimeError(
                "A configured private value appears in client assets; details withheld."
            )
    tracked = (
        subprocess.run(
            ["git", "ls-files", "-z"], cwd=ROOT, capture_output=True, check=True
        )
        .stdout.decode("utf-8")
        .split("\0")
    )
    for filename in filter(None, tracked):
        name = Path(filename).name
        if (
            (name == ".env" or name.startswith(".env."))
            and not name.endswith(".example")
        ) or name in {"fixtures.private.json", "signing_keys.json"}:
            raise RuntimeError(
                "A private configuration file is tracked; details withheld."
            )
    for file in (
        "backend/.env",
        "backend/.env.ingestion",
        "frontend/.env.local",
        "backend/test-results/devb-live/fixtures.private.json",
    ):
        subprocess.run(
            ["git", "check-ignore", "--quiet", "--", file],
            cwd=ROOT,
            capture_output=True,
            check=True,
        )
    report = {
        "date": datetime.now(timezone.utc).isoformat(),
        "client_assets_checked": len(files),
        "configured_private_values_checked": len(values),
        "private_value_matches": 0,
        "tracked_private_configurations": 0,
        "local_private_files_ignored": True,
        "scope": "current local configuration and existing production build only; not hosted verification",
    }
    output = ROOT / "backend/test-results/devb-live"
    output.mkdir(parents=True, exist_ok=True)
    (output / "phase-08-assets.json").write_text(
        json.dumps(report, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps(report))


if __name__ == "__main__":
    try:
        main()
    except (
        OSError,
        RuntimeError,
        ValueError,
        KeyError,
        IndexError,
        subprocess.SubprocessError,
    ):
        raise SystemExit(
            "Local release asset check did not complete; private diagnostics withheld."
        ) from None
