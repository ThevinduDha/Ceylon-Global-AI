"""Inspect source rights and collect bounded Bronze datasets."""

import argparse
import json
import sys
from collections.abc import Callable
from contextlib import closing
from datetime import date
from pathlib import Path
from uuid import UUID

import httpx
import psycopg
from pydantic import ValidationError

from app.modules import market_feed, synthetic_market, world_bank
from app.modules.ingestion import (
    Artifact,
    ArtifactGroup,
    ArtifactStore,
    IngestionError,
    LocalRuns,
    authorize,
    now,
)
from app.schemas.evidence import DataSource


def output(value: object) -> None:
    print(json.dumps(value, default=str, sort_keys=True))


def report_source(source: DataSource) -> dict:
    return source.model_dump(
        mode="json",
        include={
            "code",
            "kind",
            "authorization_status",
            "permission_revision",
            "active",
            "can_collect",
            "can_retain",
            "can_analyze",
            "can_process_images",
            "can_embed",
            "permission_expires_at",
            "retention_rule",
            "attribution",
            "authorization_reference",
            "permitted_scope",
        },
    )


def guard(
    runs: LocalRuns, code: str, kind: str, revision: str
) -> Callable[[], DataSource]:
    return lambda: authorize(runs.source(code), code, kind, revision, now())


def market_blocked(runs: LocalRuns, provider: str) -> None:
    source = runs.source(provider)
    authorize(source, provider, "marketplace", source.permission_revision, now())
    raise IngestionError(
        "authorization", "Marketplace collection is unavailable in this step."
    )


def collect_wdi(
    scope: world_bank.TradeScope, recheck: Callable[[], DataSource]
) -> tuple[list[Artifact], dict]:
    endpoints: list[str] = []
    statuses: list[int] = []
    with httpx.Client(
        trust_env=False,
        follow_redirects=False,
        event_hooks={
            "request": [lambda request: endpoints.append(str(request.url))],
            "response": [lambda response: statuses.append(response.status_code)],
        },
    ) as http:
        try:
            return world_bank.collect(http, scope, recheck)
        except IngestionError:
            print(
                json.dumps(
                    {
                        "requests": len(endpoints),
                        "http_statuses": statuses,
                        "attempted_endpoints": list(dict.fromkeys(endpoints)),
                        "collection": "incomplete",
                    }
                ),
                file=sys.stderr,
            )
            raise


def run_collection(
    runs: LocalRuns,
    store: ArtifactStore,
    group: ArtifactGroup,
    recheck: Callable[[], DataSource],
    collect: Callable[[], tuple[list[Artifact], dict]],
) -> dict:
    source = recheck()
    if group == market_feed.GROUP:
        run = runs.start(source, "market", pipeline_version=market_feed.BRONZE_VERSION)
    else:
        run = runs.start(source, "trade" if group == "world_bank" else "market")
    try:
        artifacts, metadata = collect()
        manifest = store.save(group, run, artifacts, metadata, recheck)
    except (IngestionError, OSError, ValidationError, psycopg.Error) as exc:
        if isinstance(exc, IngestionError):
            error = exc
        elif isinstance(exc, OSError):
            error = IngestionError("storage", "Could not persist the Bronze artifact.")
        else:
            error = IngestionError("internal", "Could not complete the Bronze run.")
        runs.finish(run, failure=error.code)
        print(f"Failed run {run.id}.", file=sys.stderr)
        raise error from None
    runs.finish(run, digest=manifest["raw_sha256"])
    return manifest


def parser() -> argparse.ArgumentParser:
    root = argparse.ArgumentParser(description=__doc__)
    commands = root.add_subparsers(dest="command", required=True)
    commands.add_parser(
        "source", help="Inspect the local registry, without HTTP"
    ).add_argument("code")
    commands.add_parser(
        "marketplace", help="Check blocked marketplace access, without HTTP"
    ).add_argument("provider", choices=("etsy", "ebay"))
    wdi = commands.add_parser(
        "world-bank", help="Collect WDI over HTTPS, unless --dry-run is used"
    )
    wdi.add_argument(
        "--countries",
        nargs="+",
        choices=world_bank.COUNTRIES,
        default=world_bank.COUNTRIES,
    )
    wdi.add_argument("--start-year", type=int, default=2021)
    wdi.add_argument("--end-year", type=int, default=2025)
    wdi.add_argument("--dry-run", action="store_true")
    fixtures = commands.add_parser(
        "synthetic", help="Generate local fictional textiles, without HTTP"
    )
    fixtures.add_argument("--seed", type=int, default=73)
    fixtures.add_argument("--listings", type=int, default=300)
    fixtures.add_argument(
        "--observations",
        type=int,
        default=3,
        help="Historical observations per listing",
    )
    fixtures.add_argument(
        "--reference-date", type=date.fromisoformat, default=date(2026, 12, 8)
    )
    fixtures.add_argument("--dry-run", action="store_true")
    feed = commands.add_parser(
        "partner-feed", help="Capture an approved local JSON offer feed"
    )
    feed.add_argument("source", help="Reviewed source code in the existing registry")
    feed.add_argument("--permission-revision", required=True)
    feed.add_argument("--file", type=Path, required=True)
    feed.add_argument("--dry-run", action="store_true")
    inspect = commands.add_parser(
        "artifact", help="Verify a completed manifest and its content hashes"
    )
    inspect.add_argument("group", choices=("world_bank", "market", market_feed.GROUP))
    inspect.add_argument("run_id", type=UUID)
    recover = commands.add_parser(
        "recover",
        help="Finalize a stopped run from its complete Bronze manifest, without HTTP",
    )
    recover.add_argument("group", choices=("world_bank", "market", market_feed.GROUP))
    recover.add_argument("run_id", type=UUID)
    commands.add_parser(
        "run", help="Read a local ingestion run, without HTTP"
    ).add_argument("run_id", type=UUID)
    return root


def execute(args: argparse.Namespace, runs: LocalRuns, store: ArtifactStore) -> None:
    if args.command == "source":
        output(report_source(runs.source(args.code)))
        return
    if args.command == "run":
        output(runs.status(args.run_id))
        return
    if args.command == "marketplace":
        market_blocked(runs, args.provider)
        return
    if args.command in ("artifact", "recover"):
        status = runs.status(args.run_id)
        direct = args.group == market_feed.GROUP
        code, kind = (
            (status["source"], None)
            if direct
            else (
                (world_bank.SOURCE, "trade")
                if args.group == "world_bank"
                else (synthetic_market.SOURCE, "synthetic")
            )
        )
        expected = "succeeded" if args.command == "artifact" else "running"
        if (
            status["source"] != code
            or status["status"] != expected
            or (status["pipeline_version"] == market_feed.BRONZE_VERSION) != direct
            or (direct and status["run_type"] != "market")
        ):
            raise IngestionError(
                "storage", "No matching run for that artifact operation."
            )
        source = runs.source(code)

        def recheck() -> DataSource:
            current = runs.source(code)
            if direct:
                market_feed.scope_for(current, code, source.permission_revision, now())
            else:
                authorize(current, code, kind, source.permission_revision, now())
            return current

        current = recheck()
        if args.group == "world_bank":
            world_bank.TradeScope().validate(recheck())
        metadata = market_feed.collection(current) if direct else None
        manifest = store.inspect(
            args.group, args.run_id, current, expected_collection=metadata
        )
        current = recheck()
        if direct and metadata != market_feed.collection(current):
            raise IngestionError(
                "authorization", "Partner feed scope changed after capture."
            )
        if args.command == "recover":
            run = runs.running(args.run_id, source)
            runs.finish(run, digest=manifest["raw_sha256"])
        elif manifest["raw_sha256"] != status["artifact_sha256"]:
            raise IngestionError(
                "storage", "The artifact hash does not match the completed run."
            )
        output(manifest)
        return
    if args.command == "partner-feed":
        source = runs.source(args.source)
        scope = market_feed.scope_for(
            source, args.source, args.permission_revision, now()
        )
        metadata = market_feed.collection(source)

        def check_feed() -> DataSource:
            current = runs.source(args.source)
            market_feed.scope_for(current, args.source, args.permission_revision, now())
            if market_feed.collection(current) != metadata:
                raise IngestionError(
                    "authorization", "Partner feed scope changed after review."
                )
            return current

        artifact = market_feed.read_feed(args.file, source, scope)
        check_feed()
        if args.dry_run:
            output(
                {
                    "source": source.code,
                    "permission_revision": source.permission_revision,
                    "records": artifact.record_count,
                    "dry_run": True,
                }
            )
            return
        output(
            run_collection(
                runs,
                store,
                market_feed.GROUP,
                check_feed,
                lambda: ([artifact], metadata),
            )
        )
        return
    if args.command == "world-bank":
        trade_scope = world_bank.TradeScope(
            tuple(args.countries), args.start_year, args.end_year
        )
        source = runs.source(world_bank.SOURCE)
        recheck = guard(runs, source.code, "trade", source.permission_revision)
        indicators = trade_scope.validate(recheck())
        if args.dry_run:
            output(
                {
                    "dry_run": True,
                    "external_requests": 0,
                    "countries": trade_scope.countries,
                    "reporting_period": [trade_scope.start_year, trade_scope.end_year],
                    "indicators": indicators,
                    "permission_revision": source.permission_revision,
                }
            )
            return

        def check_trade_scope() -> DataSource:
            current = recheck()
            trade_scope.validate(current)
            return current

        output(
            run_collection(
                runs,
                store,
                "world_bank",
                check_trade_scope,
                lambda: collect_wdi(trade_scope, check_trade_scope),
            )
        )
        return
    synthetic_scope = synthetic_market.SyntheticScope(
        args.seed, args.listings, args.observations, args.reference_date
    )
    synthetic_scope.validate()
    source = runs.source(synthetic_market.SOURCE)
    recheck = guard(runs, source.code, "synthetic", source.permission_revision)
    recheck()
    if args.dry_run:
        _, summary = synthetic_market.generate(synthetic_scope)
        output(summary | {"dry_run": True, "external_requests": 0})
        return
    output(
        run_collection(
            runs,
            store,
            "market",
            recheck,
            lambda: synthetic_market.generate(synthetic_scope),
        )
    )


def main() -> int:
    args = parser().parse_args()
    try:
        runs = LocalRuns.connect()
        with closing(runs.connection):
            execute(args, runs, ArtifactStore())
    except IngestionError as exc:
        print(f"{exc.code}: {exc}", file=sys.stderr)
        return 3 if exc.code == "authorization" else 1
    except (OSError, ValidationError, psycopg.Error):
        print(
            "Local ingestion operation failed. Check the restricted login and data directory.",
            file=sys.stderr,
        )
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
