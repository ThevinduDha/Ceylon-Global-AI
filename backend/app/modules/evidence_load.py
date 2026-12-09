"""Persist Silver artifacts and transactionally load approved evidence."""

import json
from uuid import UUID, uuid4, uuid5

import psycopg
from psycopg import sql
from psycopg.types.json import Jsonb

from app.modules.evidence_etl import Bronze, Silver, sha
from app.modules.ingestion import (
    ArtifactStore,
    IngestionError,
    LocalRuns,
    canonical_json,
    now,
    revision_checkpoint,
)
from app.schemas.evidence import (
    DataQualityResult,
    IngestionRun,
    MarketListing,
    MarketObservation,
    TradeIndicatorObservation,
)

TABLES = {
    "market_listings": (MarketListing, ("source_id", "market", "external_id")),
    "market_observations": (MarketObservation, ("listing_id", "observation_key")),
    "trade_indicator_observations": (
        TradeIndicatorObservation,
        (
            "source_id",
            "indicator_code",
            "economy_code",
            "reporting_year",
            "observation_key",
        ),
    ),
}


class SilverStore:
    def __init__(self, raw_store: ArtifactStore):
        self.store = raw_store
        self.directory = raw_store.path(raw_store.root, "processed/evidence")

    def file(self, name: str):
        return self.store.path(self.directory, name)

    def manifest(self, raw: Bronze, silver: Silver) -> dict:
        files = {name: sha(data) for name, data in silver.files().items()}
        return {
            "input_run": str(raw.run_id),
            "input_bundle_sha256": raw.digest,
            "source": raw.source.code,
            "permission_revision": raw.source.permission_revision,
            "classification": raw.manifest["classification"],
            "attribution": raw.source.attribution,
            "retention_rule": raw.source.retention_rule,
            "source_metadata": raw.manifest["collection"],
            "transformation_version": raw.transformation_version,
            "configuration": {"trade_scale": raw.trade_scale, "money_scale": 8},
            "output_sha256": files,
            "silver_sha256": sha(canonical_json(files)),
            "status": "validated",
            "summary": silver.summary,
            "edge_cases": len(silver.edges),
        }

    def persist(self, runs: LocalRuns, raw: Bronze, silver: Silver) -> dict:
        expected = self.manifest(raw, silver)
        marker = self.file(f"{raw.run_id}.{raw.transformation_version}.manifest.json")
        if marker.exists():
            return self.verify(runs, raw, silver)
        for name, content in silver.files().items():
            raw.recheck(runs)
            self.store.write_once(
                self.file(f"{expected['output_sha256'][name]}.json"), content
            )
        raw.recheck(runs)
        manifest = expected | {"processed_at": now().isoformat()}
        try:
            self.store.write_once(marker, canonical_json(manifest))
        except IngestionError:
            # A concurrent equal transform may already have published its timestamp.
            return self.verify(runs, raw, silver)
        return manifest

    def verify(self, runs: LocalRuns, raw: Bronze, silver: Silver) -> dict:
        raw.recheck(runs)
        marker = self.file(f"{raw.run_id}.{raw.transformation_version}.manifest.json")
        try:
            if marker.stat().st_size > 256 * 1024:
                raise ValueError
            manifest = json.loads(marker.read_bytes())
            expected = self.manifest(raw, silver)
            if any(manifest.get(key) != value for key, value in expected.items()):
                raise ValueError
            for name, content in silver.files().items():
                path = self.file(f"{expected['output_sha256'][name]}.json")
                if path.stat().st_size != len(content) or path.read_bytes() != content:
                    raise ValueError
        except (OSError, TypeError, ValueError, AttributeError) as exc:
            raise IngestionError(
                "storage",
                "Silver artifact is missing or differs from verified Bronze input.",
            ) from exc
        raw.recheck(runs)
        return manifest

    def report(self, runs: LocalRuns, raw: Bronze, result: dict) -> None:
        raw.recheck(runs)
        path = self.file(
            f"{UUID(result['run_id'])}.{raw.transformation_version}.quality.json"
        )
        self.store.write_once(path, canonical_json(result))


class RowConflict(Exception):
    def __init__(self, table: str, record_id: UUID):
        super().__init__("Evidence identity already has different content.")
        self.table = table
        self.record_id = record_id


def parameters(row: dict):
    return [
        Jsonb(value) if isinstance(value, dict) else value for value in row.values()
    ]


def statement(table: str, fields, key=()):
    prefix = sql.SQL("INSERT INTO evidence.{} ({}) VALUES ({})").format(
        sql.Identifier(table),
        sql.SQL(", ").join(map(sql.Identifier, fields)),
        sql.SQL(", ").join(sql.Placeholder() for _ in fields),
    )
    if not key:
        return prefix
    return prefix + sql.SQL(" ON CONFLICT ({}) DO NOTHING RETURNING id").format(
        sql.SQL(", ").join(map(sql.Identifier, key)),
    )


def insert_evidence(connection, table: str, payload: dict, run_id: UUID) -> bool:
    model, key = TABLES[table]
    excluded = {"run_id", "retrieved_at"}
    record = model.model_validate(
        payload if table == "market_listings" else payload | {"run_id": run_id}
    )
    data = record.model_dump()
    saved = connection.execute(statement(table, data, key), parameters(data)).fetchone()
    if saved is not None:
        return True
    query = sql.SQL("SELECT * FROM evidence.{} WHERE {}").format(
        sql.Identifier(table),
        sql.SQL(" AND ").join(
            sql.SQL("{} = %s").format(sql.Identifier(column)) for column in key
        ),
    )
    current = connection.execute(query, [data[column] for column in key]).fetchone()
    if current is None or model.model_validate(current).model_dump(
        exclude=excluded
    ) != record.model_dump(exclude=excluded):
        raise RowConflict(table, record.id)
    return False


def start(runs: LocalRuns, raw: Bronze, digest: str) -> IngestionRun:
    source = raw.recheck(runs)
    run = IngestionRun(
        id=uuid4(),
        source_id=source.id,
        is_synthetic=raw.synthetic,
        run_type="market" if raw.synthetic else "trade",
        snapshot_key=f"{raw.run_id}:{raw.digest}",
        pipeline_version=raw.transformation_version,
        artifact_sha256=digest,
        checkpoint=revision_checkpoint(source),
        started_at=now(),
    )
    row = run.model_dump(exclude={"status", "completed_at", "failure_code"})
    runs.connection.execute(statement("ingestion_runs", row), parameters(row))
    return run


def finish(
    runs: LocalRuns,
    run: IngestionRun,
    counts: dict,
    checkpoint: str,
    *,
    failed: bool = False,
) -> None:
    completed = IngestionRun.model_validate(
        run.model_dump()
        | {
            "completed_at": now(),
            "status": "failed" if failed else "succeeded",
            "failure_code": "validation" if failed else None,
            "checkpoint": checkpoint,
            **{
                f"{key}_count": counts.get(key, 0)
                for key in ("accepted", "rejected", "quarantined", "warning")
            },
        }
    )
    result = runs.connection.execute(
        """UPDATE evidence.ingestion_runs SET completed_at=%s, status=%s, failure_code=%s,
           checkpoint=%s, accepted_count=%s, rejected_count=%s, quarantined_count=%s, warning_count=%s
           WHERE id=%s AND status='running' AND checkpoint=%s""",
        (
            completed.completed_at,
            completed.status,
            completed.failure_code,
            completed.checkpoint,
            completed.accepted_count,
            completed.rejected_count,
            completed.quarantined_count,
            completed.warning_count,
            completed.id,
            run.checkpoint,
        ),
    )
    if result.rowcount != 1:
        raise IngestionError("internal", "Could not finalize the ETL run.")


def write_quality(connection, run: IngestionRun, details: list[dict]) -> None:
    if not details:
        return
    processed_at = now()
    rows = [
        DataQualityResult.model_validate(
            item
            | {
                "id": uuid5(run.id, f"{item['source_record_key']}:{item['rule_code']}"),
                "run_id": run.id,
                "processed_at": processed_at,
            }
        ).model_dump()
        for item in details
    ]
    with connection.cursor() as cursor:
        cursor.executemany(
            statement("data_quality_results", rows[0]),
            (parameters(row) for row in rows),
        )


def load(
    runs: LocalRuns,
    raw: Bronze,
    silver: Silver,
    manifest: dict,
    *,
    replay: bool = False,
) -> dict:
    if replay:
        return verify_replay(runs, raw, silver, manifest)
    run = start(runs, raw, manifest["silver_sha256"])
    return apply_load(runs, raw, silver, manifest, run)


def verify_replay(runs: LocalRuns, raw: Bronze, silver: Silver, manifest: dict) -> dict:
    with runs.connection.transaction(force_rollback=True):
        run = start(runs, raw, manifest["silver_sha256"])
        result = apply_load(runs, raw, silver, manifest, run, replay=True)
    return result


def apply_load(
    runs: LocalRuns,
    raw: Bronze,
    silver: Silver,
    manifest: dict,
    run: IngestionRun,
    *,
    replay: bool = False,
) -> dict:
    connection = runs.connection
    inserted: dict[str, int] = {}
    existing: dict[str, int] = {}
    counts = silver.summary["counts"]
    try:
        with connection.transaction():
            connection.execute(
                "SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))",
                (str(raw.source.id),),
            )
            raw.recheck(runs)
            for table in TABLES:
                if table not in silver.records:
                    continue
                rows = silver.records[table]
                written = sum(
                    insert_evidence(connection, table, row, run.id) for row in rows
                )
                inserted[table] = written
                existing[table] = len(rows) - written
            if replay and any(inserted.values()):
                raise IngestionError("validation", "Replay would insert new evidence.")
            write_quality(connection, run, silver.quality)
            raw.recheck(runs)
            finish(
                runs,
                run,
                counts,
                f"loaded:{sum(inserted.values())}:{sum(existing.values())}",
            )
    except RowConflict as exc:
        with connection.transaction():
            write_quality(
                connection,
                run,
                [
                    {
                        "source_record_key": f"{exc.table}:{exc.record_id}",
                        "rule_code": "database_conflict",
                        "explanation_code": "identity_content_mismatch",
                        "outcome": "quarantined",
                        "artifact_sha256": raw.digest,
                    }
                ],
            )
            finish(runs, run, {"quarantined": 1}, "load_conflict", failed=True)
        raise IngestionError(
            "validation",
            f"ETL run {run.id} rolled back after a conflicting evidence identity.",
        ) from None
    except (psycopg.Error, IngestionError) as exc:
        finish(runs, run, {}, "load_rolled_back", failed=True)
        raise IngestionError("validation", f"ETL run {run.id} rolled back.") from exc
    return {
        "run_id": str(run.id),
        "input_run": str(raw.run_id),
        "input_bundle_sha256": raw.digest,
        "transformation_version": raw.transformation_version,
        "source": raw.source.code,
        "classification": raw.manifest["classification"],
        "permission_revision": raw.source.permission_revision,
        "attribution": raw.source.attribution,
        "silver_sha256": manifest["silver_sha256"],
        "output_sha256": manifest["output_sha256"],
        "inserted": inserted,
        "existing": existing,
        "quality_results": len(silver.quality),
        "quality_summary": silver.summary,
        "replay_rolled_back": replay,
        "completed_at": now().isoformat(),
    }
