"""Acquire, process and verify reviewed official knowledge documents."""

import argparse
import json
import sys
from contextlib import closing
from uuid import UUID

import httpx
import psycopg
from pydantic import ValidationError

from app.modules.ingestion import ArtifactStore, IngestionError, LocalRuns
from app.modules.knowledge_catalog import (
    ACCESS_POLICY,
    CANDIDATES,
    LINK_ONLY,
    candidate,
)
from app.modules.knowledge_io import (
    KnowledgeFiles,
    acquire,
    gate,
    metadata,
    read_capture,
)
from app.modules.knowledge_load import load, process, silver
from app.modules.knowledge_text import ChunkConfig

KEYS = tuple(CANDIDATES) + tuple(LINK_ONLY)


def parser() -> argparse.ArgumentParser:
    root = argparse.ArgumentParser(description=__doc__)
    commands = root.add_subparsers(dest="command", required=True)
    commands.add_parser(
        "candidates",
        help="List reviewed and link-only candidates without database or HTTP",
    )
    commands.add_parser(
        "source", help="Inspect document clearance and the current source registry"
    ).add_argument("document", choices=KEYS)
    retrieve = commands.add_parser(
        "retrieve", help="Retrieve an authorized pinned edition over HTTPS"
    )
    retrieve.add_argument("document", choices=KEYS)
    retrieve.add_argument(
        "--dry-run", action="store_true", help="Check permission without HTTP or writes"
    )
    commands.add_parser("status", help="Read an ingestion run").add_argument(
        "run_id", type=UUID
    )
    for name, description in (
        ("raw", "Verify a saved raw document"),
        ("validate", "Extract and validate in memory"),
        ("process", "Persist verified Silver artifacts"),
        ("citations", "Inspect verified citation locators"),
        ("load", "Load verified Silver into the private database"),
        ("replay", "Verify replay in a rollback-only transaction"),
    ):
        command = commands.add_parser(name, help=description)
        command.add_argument("document", choices=KEYS)
        command.add_argument("run_id", type=UUID, help="Completed raw acquisition run")
        if name != "raw":
            command.add_argument("--target-words", type=int, default=320)
            command.add_argument("--max-words", type=int, default=500)
            command.add_argument("--overlap-words", type=int, default=45)
        if name in ("process", "load"):
            command.add_argument("--dry-run", action="store_true")
    return root


def catalog() -> dict:
    return {
        "reviewed": [metadata(item) for item in CANDIDATES.values()],
        "link_only": [
            {
                "key": key,
                "source": src,
                "url": url,
                "reason": reason,
                "reuse_policy": ACCESS_POLICY if src == "access2markets" else None,
            }
            for key, (src, url, reason) in LINK_ONLY.items()
        ],
    }


def execute(args: argparse.Namespace, runs: LocalRuns, files: KnowledgeFiles) -> dict:
    if args.command == "status":
        return runs.status(args.run_id)
    if args.command == "source":
        key = args.document
        source = runs.source(
            CANDIDATES[key].source if key in CANDIDATES else LINK_ONLY[key][0]
        )
        status = source.model_dump(
            mode="json",
            include={
                "code",
                "authorization_status",
                "permission_revision",
                "active",
                "can_collect",
                "can_retain",
                "can_analyze",
                "can_embed",
                "retention_rule",
                "attribution",
            },
        )
        if key not in CANDIDATES:
            return {
                "registry": status,
                "document_status": "link_only",
                "reason": LINK_ONLY[key][2],
            }
        gate(runs, CANDIDATES[key], "retrieve", "retain", "index")
        return {
            "registry": status,
            "document_status": "permitted",
            "review": metadata(CANDIDATES[key]),
        }

    item = candidate(args.document)
    if args.command == "retrieve":
        gate(runs, item, "retrieve", "retain")
        if args.dry_run:
            return {"dry_run": True, "external_requests": 0, "review": metadata(item)}
        with httpx.Client(trust_env=False, follow_redirects=False) as http:
            return acquire(runs, files, item, http)
    if args.command == "raw":
        manifest, _ = read_capture(runs, files, item, args.run_id)
        return manifest
    config = ChunkConfig(args.target_words, args.max_words, args.overlap_words)
    processed = process(runs, files, item, args.run_id, config)
    if args.command == "validate" or getattr(args, "dry_run", False):
        return processed.manifest() | {"writes": False}
    manifest = silver(runs, files, item, processed, persist=args.command == "process")
    if args.command == "process":
        return manifest
    if args.command == "citations":
        return manifest | {"citation_examples": processed.citations[:3]}
    return load(runs, item, processed, manifest, replay=args.command == "replay")


def main() -> int:
    args = parser().parse_args()
    try:
        if args.command == "candidates":
            result = catalog()
        else:
            runs = LocalRuns.connect()
            with closing(runs.connection):
                result = execute(args, runs, KnowledgeFiles(ArtifactStore()))
    except IngestionError as error:
        print(f"{error.code}: {error}", file=sys.stderr)
        return 3 if error.code == "authorization" else 1
    except (OSError, ValidationError, psycopg.Error):
        print(
            "Local knowledge operation failed. Check the local login and artifact integrity.",
            file=sys.stderr,
        )
        return 1
    print(json.dumps(result, default=str, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
