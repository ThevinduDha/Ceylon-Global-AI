"""Validate, transform and load a completed local evidence capture."""

import argparse
import json
import sys
from contextlib import closing
from uuid import UUID

import psycopg
from pydantic import ValidationError

from app.modules.evidence_etl import capture, transform
from app.modules.evidence_load import SilverStore, load
from app.modules.ingestion import ArtifactStore, IngestionError, LocalRuns

COMMANDS = {
    "inspect": "Verify and describe an eligible Bronze run",
    "validate": "Transform and classify in memory, without writes",
    "transform": "Persist Silver files without loading",
    "processed": "Verify and describe previously persisted Silver files",
    "quality": "Display the quality summary and isolated edge case outcomes",
    "load": "Load previously validated Silver artifacts in one local transaction",
    "run": "Verify Bronze, persist Silver and load eligible rows",
    "replay": "Verify exact replay with a rollback-only load",
}


def parser() -> argparse.ArgumentParser:
    root = argparse.ArgumentParser(description=__doc__)
    commands = root.add_subparsers(dest="command", required=True)
    for name, text in COMMANDS.items():
        command = commands.add_parser(name, help=text)
        command.add_argument("run_id", type=UUID, help="Completed Bronze run UUID")
        if name in ("transform", "load", "run"):
            command.add_argument(
                "--dry-run",
                action="store_true",
                help="Validate in memory without writes",
            )
    return root


def execute(
    args: argparse.Namespace, runs: LocalRuns, artifact_store: ArtifactStore
) -> dict:
    raw = capture(runs, artifact_store, args.run_id)
    if args.command == "inspect":
        return raw.manifest
    silver = transform(raw)
    store = SilverStore(artifact_store)
    if args.command in ("validate", "quality") or getattr(args, "dry_run", False):
        return store.manifest(raw, silver) | {
            "validation_cases": silver.edges,
            "persistent_changes": False,
        }
    manifest = (
        store.persist(runs, raw, silver)
        if args.command in ("transform", "run")
        else store.verify(runs, raw, silver)
    )
    if args.command in ("transform", "processed"):
        return manifest
    result = load(runs, raw, silver, manifest, replay=args.command == "replay")
    if args.command != "replay":
        try:
            store.report(runs, raw, result)
        except (OSError, IngestionError):
            raise IngestionError(
                "storage",
                f"Evidence load {result['run_id']} committed. The report could not be saved.",
            ) from None
    return result


def main() -> int:
    args = parser().parse_args()
    try:
        runs = LocalRuns.connect()
        with closing(runs.connection):
            result = execute(args, runs, ArtifactStore())
    except IngestionError as exc:
        print(f"{exc.code}: {exc}", file=sys.stderr)
        return 3 if exc.code == "authorization" else 1
    except (OSError, ValidationError, psycopg.Error):
        print(
            "Local ETL failed. Check the restricted login and artifact files.",
            file=sys.stderr,
        )
        return 1
    print(json.dumps(result, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
