"""Validate knowledge Silver artifacts and load them in one evidence transaction."""

import re
from collections import Counter
from dataclasses import asdict, dataclass
from datetime import date
from uuid import UUID, uuid4, uuid5

import psycopg

from app.modules.evidence_etl import sha
from app.modules.evidence_load import finish, parameters, statement, write_quality
from app.modules.ingestion import (
    IngestionError,
    LocalRuns,
    canonical_json,
    now,
    revision_checkpoint,
)
from app.modules.knowledge_catalog import Candidate
from app.modules.knowledge_io import KnowledgeFiles, gate, read_capture
from app.modules.knowledge_text import EXTRACTOR, ChunkConfig, chunk_section, extract
from app.schemas.evidence import (
    IngestionRun,
    KnowledgeChunk,
    KnowledgeDocument,
    KnowledgeDocumentVersion,
)

VERSION = "knowledge-v1"


@dataclass(frozen=True)
class Processed:
    document: KnowledgeDocument
    version: KnowledgeDocumentVersion
    chunks: tuple[KnowledgeChunk, ...]
    raw: dict
    sections: list[dict]
    citations: list[dict]
    quality: list[dict]
    config: ChunkConfig

    def files(self) -> dict[str, bytes]:
        return {
            "document": canonical_json(self.document.model_dump(mode="json")),
            "version": canonical_json(
                self.version.model_dump(
                    mode="json",
                    exclude={"run_id", "retrieved_at", "last_checked_at"},
                )
            ),
            "sections": canonical_json(self.sections),
            "chunks": canonical_json(
                [chunk.model_dump(mode="json") for chunk in self.chunks]
            ),
            "citations": canonical_json(self.citations),
            "quality": canonical_json(self.quality),
        }

    def manifest(self) -> dict:
        hashes = {name: sha(blob) for name, blob in self.files().items()}
        return {
            "state": "validated",
            "source": self.raw["source"],
            "edition": self.raw["edition"],
            "classification": self.raw["classification"],
            "attribution": self.raw["attribution"],
            "permission_revision": self.raw["permission_revision"],
            "license": self.raw["license"],
            "input_run": self.raw["run_id"],
            "raw_sha256": self.raw["content_sha256"],
            "edition_url": self.raw["edition_url"],
            "final_url": self.raw["final_url"],
            "retrieved_at": self.raw["retrieved_at"],
            "pipeline_version": VERSION,
            "extractor_version": EXTRACTOR,
            "chunker_version": self.config.version,
            "chunk_configuration": self.config.metadata(),
            "document_count": 1,
            "section_count": len(self.sections),
            "chunk_count": len(self.chunks),
            "quality_counts": dict(Counter(row["outcome"] for row in self.quality)),
            "excluded_sections": [
                row["source_record_key"]
                for row in self.quality
                if row["outcome"] == "quarantined"
            ],
            "output_sha256": hashes,
            "silver_sha256": sha(canonical_json(hashes)),
        }


def process(
    runs: LocalRuns,
    files: KnowledgeFiles,
    item: Candidate,
    run_id: UUID,
    config: ChunkConfig,
) -> Processed:
    config.validate()
    source = gate(
        runs,
        item,
        "retain",
        "extract",
        "normalize",
        "chunk",
        "index",
        "internal_citation",
    )
    raw, html = read_capture(runs, files, item, run_id)
    extracted = extract(item, html)
    document = KnowledgeDocument(
        id=uuid5(source.id, f"{item.official_id}:{item.language}"),
        source_id=source.id,
        is_synthetic=False,
        official_id=item.official_id,
        issuing_authority=item.authority,
        official_url=item.official_url,
        title=item.title,
        jurisdiction=item.jurisdiction,
        language=item.language,
    )
    digest = raw["content_sha256"]
    version = KnowledgeDocumentVersion(
        id=uuid5(document.id, digest),
        source_id=source.id,
        is_synthetic=False,
        document_id=document.id,
        run_id=run_id,
        edition=item.edition,
        content_sha256=digest,
        permission_revision=source.permission_revision,
        permission_status="permitted",
        permission_reference=item.policy,
        published_on=item.published_on,
        effective_on=item.effective_on,
        retrieved_at=raw["retrieved_at"],
        last_checked_at=raw["retrieved_at"],
        extraction_status="ready",
        status="draft",
    )
    chunks = []
    citations = []
    quality = []

    def note(key: str, outcome: str, code: str) -> None:
        quality.append(
            {
                "source_record_key": key,
                "rule_code": code,
                "outcome": outcome,
                "explanation_code": code,
                "artifact_sha256": digest,
            }
        )

    for section in extracted.sections:
        key = section.label.lower().replace(" ", "-")
        note(key, "accepted", "section_text_verified")
        for first, last, text in chunk_section(section, config):
            ordinal = len(chunks)
            checksum = sha(text.encode())
            chunk = KnowledgeChunk(
                id=uuid5(
                    version.id,
                    f"{config.version}:{key}:{ordinal}:{first}:{last}:{checksum}",
                ),
                version_id=version.id,
                extractor_version=EXTRACTOR,
                chunker_version=config.version,
                ordinal=ordinal,
                section=f"{section.label} · text blocks {first}–{last}",
                text_content=text,
                content_sha256=checksum,
            )
            chunks.append(chunk)
            citations.append(
                {
                    "chunk_id": str(chunk.id),
                    "version_id": str(version.id),
                    "official_id": item.official_id,
                    "title": item.title,
                    "edition": item.edition,
                    "edition_url": item.edition_url,
                    "content_url": raw["final_url"],
                    "anchor": section.anchor,
                    "locator": section.label,
                    "heading": section.heading,
                    "chapter": section.chapter,
                    "first_block": first,
                    "last_block": last,
                    "printed_paragraphs": [
                        match[1]
                        for block in section.blocks[first - 1 : last]
                        if section.label.startswith("Article ")
                        and (match := re.match(r"^([1-9][0-9]*)\.\s", block))
                    ],
                    "language": item.language,
                    "jurisdiction": item.jurisdiction,
                    "content_sha256": checksum,
                }
            )
    for label in extracted.quarantined:
        note(label.lower().replace(" ", "-"), "quarantined", "figure_dependent_section")
    if extracted.excluded_statement:
        note("legislative-statement", "warning", "ancillary_statement_excluded")
    if item.published_on is None:
        note("document-publication", "warning", "publication_date_unverified")
    if item.effective_on is None:
        note("document-applicability", "warning", "applicability_date_unverified")
    if not chunks or len({chunk.id for chunk in chunks}) != len(chunks):
        raise IngestionError("validation", "Empty or duplicate chunk identities.")
    gate(runs, item, "retain", "extract", "chunk", "index")
    return Processed(
        document,
        version,
        tuple(chunks),
        raw,
        [asdict(section) for section in extracted.sections],
        citations,
        quality,
        config,
    )


def marker_name(result: Processed) -> str:
    return f"{UUID(result.raw['run_id'])}.{result.config.version}.manifest.json"


def silver(
    runs: LocalRuns,
    files: KnowledgeFiles,
    item: Candidate,
    result: Processed,
    *,
    persist: bool,
) -> dict:
    gate(runs, item, "retain", "index")
    manifest = result.manifest()
    marker = marker_name(result)
    path = files.path(marker, processed=True)
    if persist and not path.exists():
        for name, blob in result.files().items():
            gate(runs, item, "retain", "index")
            files.write(f"{manifest['output_sha256'][name]}.json", blob, processed=True)
        gate(runs, item, "retain", "index")
        files.write(
            marker,
            canonical_json(manifest | {"processed_at": now().isoformat()}),
            processed=True,
        )
    actual = files.read_json(marker, processed=True)
    if any(actual.get(key) != value for key, value in manifest.items()):
        raise IngestionError(
            "storage", "The Silver manifest does not match verified knowledge."
        )
    for name, blob in result.files().items():
        path = files.path(f"{manifest['output_sha256'][name]}.json", processed=True)
        if (
            not path.is_file()
            or path.stat().st_size != len(blob)
            or path.read_bytes() != blob
        ):
            raise IngestionError(
                "storage", "A Silver knowledge blob is missing or changed."
            )
    gate(runs, item, "retain", "index")
    return actual


def edition_date(edition: str) -> date:
    suffix = edition.rsplit("-", 1)[-1]
    try:
        if len(suffix) != 8:
            raise ValueError
        return date.fromisoformat(f"{suffix[:4]}-{suffix[4:6]}-{suffix[6:]}")
    except ValueError as exc:
        raise IngestionError(
            "validation", "Knowledge edition has no comparable reviewed date."
        ) from exc


def insert_row(connection, table: str, value) -> None:
    data = value.model_dump()
    connection.execute(statement(table, data), parameters(data))


def load_rows(
    connection,
    result: Processed,
    version: KnowledgeDocumentVersion,
    *,
    publish: bool = True,
) -> dict[str, int]:
    inserted = {"documents": 0, "versions": 0, "chunks": 0}
    doc = result.document
    saved = connection.execute(
        "SELECT * FROM evidence.knowledge_documents WHERE source_id=%s AND official_id=%s AND language=%s",
        (doc.source_id, doc.official_id, doc.language),
    ).fetchone()
    if saved is None:
        insert_row(connection, "knowledge_documents", doc)
        inserted["documents"] = 1
    elif KnowledgeDocument.model_validate(saved) != doc:
        raise IngestionError(
            "validation", "The document identity has conflicting metadata."
        )

    versions = list(
        connection.execute(
            "SELECT * FROM evidence.knowledge_document_versions WHERE document_id=%s",
            (doc.id,),
        )
    )
    existing, active = None, None
    for row in versions:
        if (
            row["edition"] == version.edition
            and row["content_sha256"] != version.content_sha256
        ):
            raise IngestionError(
                "validation", "The reviewed edition has conflicting bytes."
            )
        if row["content_sha256"] == version.content_sha256:
            existing = row
        if row["status"] == "active":
            active = row

    if existing is not None:
        excluded = {
            "run_id",
            "retrieved_at",
            "last_checked_at",
            "status",
            "superseded_by",
        }
        if KnowledgeDocumentVersion.model_validate(existing).model_dump(
            exclude=excluded
        ) != version.model_dump(exclude=excluded):
            raise IngestionError(
                "validation",
                "The saved version metadata conflicts with the reviewed edition.",
            )
        saved_chunks = list(
            connection.execute(
                "SELECT * FROM evidence.knowledge_chunks WHERE version_id=%s ORDER BY ordinal",
                (version.id,),
            )
        )
        if (
            tuple(KnowledgeChunk.model_validate(row) for row in saved_chunks)
            != result.chunks
        ):
            raise IngestionError(
                "validation",
                "The saved chunks conflict with the reviewed chunk profile.",
            )
        # An exact replay never reactivates a withdrawn or superseded version.
        return inserted

    if any(
        edition_date(row["edition"]) >= edition_date(version.edition)
        for row in versions
    ):
        raise IngestionError(
            "validation", "The incoming edition does not follow saved version history."
        )
    insert_row(connection, "knowledge_document_versions", version)
    inserted["versions"] = 1
    chunk_rows = [chunk.model_dump() for chunk in result.chunks]
    with connection.cursor() as cursor:
        cursor.executemany(
            statement("knowledge_chunks", chunk_rows[0]),
            (parameters(row) for row in chunk_rows),
        )
    inserted["chunks"] = len(chunk_rows)
    if not publish:
        return inserted
    if active is not None:
        connection.execute(
            "UPDATE evidence.knowledge_document_versions SET status='superseded', superseded_by=%s WHERE id=%s",
            (version.id, active["id"]),
        )
    connection.execute(
        "UPDATE evidence.knowledge_document_versions SET status='active' WHERE id=%s",
        (version.id,),
    )
    return inserted


def load(
    runs: LocalRuns,
    item: Candidate,
    result: Processed,
    manifest: dict,
    *,
    replay: bool = False,
) -> dict:
    if replay:
        with runs.connection.transaction(force_rollback=True):
            return run_load(runs, item, result, manifest, replay=True)
    return run_load(runs, item, result, manifest, replay=False)


def run_load(
    runs: LocalRuns, item: Candidate, result: Processed, manifest: dict, *, replay: bool
) -> dict:
    source = gate(runs, item, "retain", "index", "internal_citation")
    connection = runs.connection
    run = IngestionRun(
        id=uuid4(),
        source_id=source.id,
        is_synthetic=False,
        run_type="knowledge",
        snapshot_key=f"{result.raw['run_id']}:{result.raw['content_sha256']}",
        pipeline_version=VERSION,
        artifact_sha256=manifest["silver_sha256"],
        checkpoint=revision_checkpoint(source),
        started_at=now(),
    )
    values = run.model_dump(exclude={"status", "completed_at", "failure_code"})
    connection.execute(statement("ingestion_runs", values), parameters(values))
    try:
        with connection.transaction():
            connection.execute(
                "SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))",
                (str(result.document.id),),
            )
            gate(runs, item, "retain", "index", "internal_citation")
            version = result.version.model_copy(
                update={"run_id": run.id, "last_checked_at": now()}
            )
            publish = (
                item.effective_on is not None and item.effective_on <= now().date()
            )
            inserted = load_rows(connection, result, version, publish=publish)
            if replay and any(inserted.values()):
                raise IngestionError("validation", "Replay would insert new knowledge.")
            write_quality(connection, run, result.quality)
            gate(runs, item, "retain", "index", "internal_citation")
            finish(
                runs,
                run,
                manifest["quality_counts"],
                f"loaded:{sum(inserted.values())}",
            )
    except (psycopg.Error, IngestionError) as exc:
        finish(runs, run, {}, "knowledge_rolled_back", failed=True)
        if isinstance(exc, IngestionError):
            raise
        raise IngestionError("validation", "Knowledge load rolled back.") from None
    counts = {"documents": 1, "versions": 1, "chunks": len(result.chunks)}
    return {
        "run_id": str(run.id),
        "source": source.code,
        "edition": item.edition,
        "input_run": result.raw["run_id"],
        "silver_sha256": manifest["silver_sha256"],
        "inserted": inserted,
        "existing": {key: total - inserted[key] for key, total in counts.items()},
        "quality_counts": manifest["quality_counts"],
        "replay_rolled_back": replay,
    }
