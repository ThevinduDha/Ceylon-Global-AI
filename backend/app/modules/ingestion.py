"""Shared source authorization, local run tracking and Bronze artifacts."""

import hashlib
import json
import os
import re
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import Literal
from uuid import UUID, uuid4

import psycopg
from dotenv import dotenv_values
from psycopg.rows import dict_row

from app.schemas.evidence import DataSource, IngestionRun

ROOT = Path(__file__).resolve().parents[3]
LOGIN = "cgai_ingestion_login"
PIPELINE_VERSION = "bronze-v1"
FailureCode = Literal[
    "authorization",
    "timeout",
    "rate_limit",
    "transport",
    "validation",
    "storage",
    "internal",
]
ArtifactGroup = Literal["world_bank", "market", "market_feed"]
GROUPS: dict[str, tuple[str, str]] = {
    "world_bank": ("raw", "world_bank"),
    "market": ("synthetic", "market"),
    "market_feed": ("raw", "market_feeds"),
}


class IngestionError(Exception):
    def __init__(self, code: FailureCode, message: str):
        super().__init__(message)
        self.code = code


def now() -> datetime:
    return datetime.now(timezone.utc)


def revision_checkpoint(source: DataSource) -> str:
    return f"revision:{hashlib.sha256(source.permission_revision.encode()).hexdigest()}"


def authorize(
    source: DataSource, code: str, kind: str, revision: str, at: datetime
) -> DataSource:
    expiry = source.permission_expires_at
    if (
        source.code != code
        or source.kind != kind
        or source.permission_revision != revision
        or source.authorization_status != "verified"
        or not all(
            (source.active, source.can_collect, source.can_retain, source.can_analyze)
        )
        or (expiry is not None and expiry <= at)
        or (kind != "synthetic" and source.authorization_reference is None)
        or (
            kind == "synthetic"
            and source.permitted_scope.get("synthetic_only") is not True
        )
        or not source.attribution.strip()
        or not source.retention_rule.strip()
    ):
        raise IngestionError(
            "authorization",
            "Source is not authorized for collection, retention and analytics.",
        )
    return source


class LocalRuns:
    def __init__(self, connection: psycopg.Connection):
        self.connection = connection

    @classmethod
    def connect(cls) -> "LocalRuns":
        config = ROOT / "backend" / ".env.ingestion"
        credential = (
            dotenv_values(config, interpolate=False).get("CEYLON_EVIDENCE_DB_PASSWORD")
            if config.is_file()
            else None
        )
        if not credential:
            raise IngestionError(
                "authorization", "Provision the restricted local ingestion login first."
            )
        try:
            connection = psycopg.connect(
                host="127.0.0.1",
                hostaddr="127.0.0.1",
                port=54322,
                dbname="postgres",
                user=LOGIN,
                password=credential,
                sslmode="disable",
                connect_timeout=5,
                options="-c statement_timeout=5000",
                row_factory=dict_row,
                autocommit=True,
            )
        except psycopg.Error:
            raise IngestionError(
                "transport", "Restricted loopback database connection failed."
            ) from None
        try:
            identity = connection.execute(
                "SELECT current_user AS current_role, session_user AS session_role"
            ).fetchone()
            if not identity or set(identity.values()) != {LOGIN}:
                raise IngestionError("authorization", "Unexpected database identity.")
        except BaseException:
            connection.close()
            raise
        return cls(connection)

    def source(self, code: str) -> DataSource:
        row = self.connection.execute(
            "SELECT * FROM evidence.data_sources WHERE code = %s", (code,)
        ).fetchone()
        if row is None:
            raise IngestionError(
                "authorization", "Source is absent from the local registry."
            )
        return DataSource.model_validate(row)

    def start(
        self,
        source: DataSource,
        run_type: Literal["market", "trade", "knowledge"],
        *,
        pipeline_version: str = PIPELINE_VERSION,
    ) -> IngestionRun:
        run_id = uuid4()
        run = IngestionRun(
            id=run_id,
            source_id=source.id,
            is_synthetic=source.kind == "synthetic",
            run_type=run_type,
            snapshot_key=f"{source.code}:{run_id.hex}",
            pipeline_version=pipeline_version,
            checkpoint=revision_checkpoint(source),
            started_at=now(),
        )
        self.connection.execute(
            """INSERT INTO evidence.ingestion_runs
               (id, source_id, is_synthetic, run_type, snapshot_key, pipeline_version,
                checkpoint, started_at)
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s)""",
            (
                run.id,
                run.source_id,
                run.is_synthetic,
                run.run_type,
                run.snapshot_key,
                run.pipeline_version,
                run.checkpoint,
                run.started_at,
            ),
        )
        return run

    def finish(
        self,
        run: IngestionRun,
        *,
        digest: str | None = None,
        failure: FailureCode | None = None,
    ) -> None:
        # The raw stage has no transformed accepted, rejected, quarantined or warning counts.
        if (digest is None) == (failure is None) or not run.checkpoint:
            raise IngestionError(
                "internal", "Run completion requires a digest or failure code."
            )
        revision = run.checkpoint.split(":")[-1]
        finished = IngestionRun.model_validate(
            run.model_dump()
            | {
                "completed_at": now(),
                "status": "failed" if failure else "succeeded",
                "failure_code": failure,
                "checkpoint": f"raw_complete:{digest}:{revision}"
                if digest
                else f"raw_incomplete:{revision}",
            }
        )
        result = self.connection.execute(
            """UPDATE evidence.ingestion_runs SET completed_at = %s, status = %s,
               failure_code = %s, checkpoint = %s
               WHERE id = %s AND status = 'running' AND checkpoint = %s""",
            (
                finished.completed_at,
                finished.status,
                finished.failure_code,
                finished.checkpoint,
                finished.id,
                run.checkpoint,
            ),
        )
        if result.rowcount != 1:
            raise IngestionError(
                "internal", "The ingestion run could not be finalized."
            )

    def status(self, run_id: UUID) -> dict:
        row = self.connection.execute(
            """SELECT r.id, s.code AS source, r.started_at, r.completed_at, r.status, r.is_synthetic,
                      r.pipeline_version, r.run_type,
                      CASE WHEN r.checkpoint LIKE 'raw_complete:%%' THEN split_part(r.checkpoint, ':', 2)
                           ELSE r.artifact_sha256 END AS artifact_sha256, r.checkpoint, r.failure_code,
                      r.accepted_count, r.rejected_count, r.quarantined_count, r.warning_count
               FROM evidence.ingestion_runs r JOIN evidence.data_sources s ON s.id = r.source_id
               WHERE r.id = %s""",
            (run_id,),
        ).fetchone()
        if row is None:
            raise IngestionError("validation", "Unknown ingestion run.")
        return row

    def running(self, run_id: UUID, source: DataSource) -> IngestionRun:
        row = self.connection.execute(
            "SELECT * FROM evidence.ingestion_runs WHERE id = %s AND source_id = %s AND status = 'running'",
            (run_id, source.id),
        ).fetchone()
        if row is None or row["checkpoint"] != revision_checkpoint(source):
            raise IngestionError(
                "authorization",
                "No incomplete run with the current permission revision.",
            )
        return IngestionRun.model_validate(row)


def canonical_json(value: object) -> bytes:
    return (
        json.dumps(
            value,
            sort_keys=True,
            separators=(",", ":"),
            ensure_ascii=False,
            allow_nan=False,
        )
        + "\n"
    ).encode()


@dataclass(frozen=True)
class Artifact:
    name: str
    content: bytes
    record_count: int


class ArtifactStore:
    def __init__(self, data_root: Path = ROOT / "data"):
        self.root = data_root.absolute()

    def directory(self, group: str) -> Path:
        if group not in GROUPS:
            raise IngestionError("storage", "Unknown artifact group.")
        directory = self.root.joinpath(*GROUPS[group])
        if self.root.resolve() != self.root or not directory.resolve().is_relative_to(
            self.root
        ):
            raise IngestionError("storage", "Artifact directory escapes the data root.")
        return directory

    def path(self, directory: Path, name: str) -> Path:
        path = directory / name
        if not path.resolve().is_relative_to(directory.resolve()):
            raise IngestionError("storage", "Artifact path escapes its directory.")
        return path

    @staticmethod
    def write_once(path: Path, content: bytes) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        with NamedTemporaryFile(
            dir=path.parent, prefix=".partial-", delete=False
        ) as handle:
            temp = Path(handle.name)
            try:
                handle.write(content)
                handle.flush()
                os.fsync(handle.fileno())
            except BaseException:
                handle.close()
                temp.unlink()
                raise
        try:
            try:
                os.link(temp, path)
            except FileExistsError:
                if path.stat().st_size != len(content) or path.read_bytes() != content:
                    raise IngestionError("storage", "Existing artifact does not match.")
        finally:
            temp.unlink()

    def save(
        self,
        group: ArtifactGroup,
        run: IngestionRun,
        artifacts: list[Artifact],
        metadata: dict,
        recheck: Callable[[], DataSource],
    ) -> dict:
        directory = self.directory(group)
        entries = []
        for artifact in artifacts:
            source = recheck()
            digest = hashlib.sha256(artifact.content).hexdigest()
            self.write_once(self.path(directory, f"{digest}.json"), artifact.content)
            entries.append(
                {
                    "name": artifact.name,
                    "sha256": digest,
                    "record_count": artifact.record_count,
                    "byte_count": len(artifact.content),
                    "format": "json",
                }
            )
        source = recheck()
        manifest = {
            "run_id": str(run.id),
            "source": source.code,
            "permission_revision": source.permission_revision,
            "classification": "synthetic" if run.is_synthetic else "observed",
            "captured_at": now().isoformat(),
            "pipeline_version": run.pipeline_version,
            "attribution": source.attribution,
            "authorization_reference": source.authorization_reference,
            "retention_rule": source.retention_rule,
            "permission_expires_at": source.permission_expires_at.isoformat()
            if source.permission_expires_at
            else None,
            "record_count": sum(entry["record_count"] for entry in entries),
            "raw_sha256": hashlib.sha256(canonical_json(entries)).hexdigest(),
            "state": "raw_complete",
            "transformation": "pending",
            "loading": "pending",
            "artifacts": entries,
            "collection": metadata,
        }
        self.write_once(
            self.path(directory, f"{run.id}.manifest.json"), canonical_json(manifest)
        )
        return manifest

    def inspect(
        self,
        group: str,
        run_id: UUID,
        source: DataSource,
        *,
        expected_collection: dict | None = None,
    ) -> dict:
        directory = self.directory(group)
        try:
            manifest = json.loads(
                self.path(directory, f"{run_id}.manifest.json").read_bytes()
            )
            if manifest["run_id"] != str(run_id) or manifest["state"] != "raw_complete":
                raise ValueError("Invalid manifest")
            if (
                manifest["source"] != source.code
                or manifest["permission_revision"] != source.permission_revision
                or manifest["classification"]
                != ("synthetic" if source.kind == "synthetic" else "observed")
                or (
                    expected_collection is not None
                    and manifest.get("collection") != expected_collection
                )
            ):
                raise IngestionError(
                    "authorization", "Artifact permission or source no longer matches."
                )
            entries = manifest["artifacts"]
            if (
                not entries
                or hashlib.sha256(canonical_json(entries)).hexdigest()
                != manifest["raw_sha256"]
            ):
                raise ValueError("Invalid artifact index")
            for entry in entries:
                digest = entry["sha256"]
                if not re.fullmatch(r"[0-9a-f]{64}", digest):
                    raise ValueError("Invalid digest")
                blob = self.path(directory, f"{digest}.json")
                if (
                    blob.stat().st_size != entry["byte_count"]
                    or hashlib.sha256(blob.read_bytes()).hexdigest() != digest
                ):
                    raise ValueError("Invalid artifact")
        except (OSError, KeyError, ValueError, TypeError) as exc:
            raise IngestionError(
                "storage", "Artifact is missing, incomplete or corrupt."
            ) from exc
        return manifest
