"""Edition authorization, content-addressed artifacts and restricted vector storage."""

import json
import math
import re
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from statistics import median
from time import perf_counter
from uuid import UUID, uuid4

import psycopg
from dotenv import dotenv_values
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from pydantic import SecretStr

from app.modules.embedding_model import (
    INPUT_VERSION,
    REPLAY_TOLERANCE,
    Encoder,
    ModelProfile,
    validate_vector,
)
from app.modules.evidence_etl import sha
from app.modules.ingestion import (
    ROOT,
    ArtifactStore,
    IngestionError,
    LocalRuns,
    canonical_json,
    now,
)
from app.modules.knowledge_catalog import (
    CANDIDATES,
    LICENSE,
    PERMISSION_REVISION,
    POLICY,
    check_document,
)
from app.modules.knowledge_embeddings import (
    BATCH_SIZE,
    Passage,
    SearchHit,
    SearchQuery,
    Segment,
    segment_passage,
)
from app.schemas.evidence import DataSource

EMBEDDING_REVISION = "step-7.6-eu-embeddings-v1"
FORMAT = "knowledge-embeddings-json-v1"
MAX_ARTIFACT_BYTES = 20 * 1024 * 1024
READER_LOGIN = "cgai_retrieval_login"


@dataclass(frozen=True)
class EditionPin:
    version_id: UUID
    document_sha256: str
    chunks_sha256: str
    count: int


PINS = {
    "eu-textiles": EditionPin(
        UUID("3fb35a3a-7a4e-5903-935e-70239959f71e"),
        "54409c4de555446a460f51222722bcb9be60d4f08975694ff6729ff25f3d0008",
        "32bf6bc0732d7b299507ba49303f4cbee4fc51c9f957a21e8cf093c314c4d29e",
        43,
    ),
    "eu-product-safety": EditionPin(
        UUID("6ebb28d1-ce46-57f4-a944-c5e30e3fe688"),
        "e780aaafb7e5da0b0d7db3928a949e1e4e6706816d760a2ec952710ec7fe986e",
        "403ea71c10caea7edbd3b62215225eb09b31b350d8a3c05abc3496a12f8a1ed6",
        79,
    ),
}


def authorize_edition(source: DataSource, key: str, rows: list[dict]) -> None:
    item, pin = CANDIDATES[key], PINS[key]
    check_document(item, source, "retain", "index", "internal_citation")
    if (
        not source.can_embed
        or len(rows) != pin.count
        or len({row["chunk_id"] for row in rows}) != pin.count
        or any(
            row["version_id"] != pin.version_id
            or row["edition"] != item.edition
            or row["official_id"] != item.official_id
            or row["document_sha256"] != pin.document_sha256
            or row["chunks_sha256"] != pin.chunks_sha256
            or row["embedding_permission_revision"] != EMBEDDING_REVISION
            or row["document_status"] != "active"
            or row["document_permission_status"] != "permitted"
            or row["edition_url"] != item.edition_url
            or row["license_url"] != LICENSE
            for row in rows
        )
    ):
        raise IngestionError(
            "authorization",
            "The exact edition and chunk set require embedding approval.",
        )


def authorized_rows(runs: LocalRuns) -> list[dict]:
    source = runs.source("eur-lex")
    if not source.can_embed:
        raise IngestionError(
            "authorization", "EUR-Lex embedding permission is disabled."
        )
    for item in CANDIDATES.values():
        check_document(item, source, "retain", "index", "internal_citation")
    corpus = []
    for key, pin in PINS.items():
        rows = runs.connection.execute(
            "SELECT * FROM evidence.embedding_eligible_chunks WHERE version_id = %s ORDER BY chunk_id",
            (pin.version_id,),
        ).fetchall()
        authorize_edition(source, key, rows)
        corpus.extend(rows)
    return corpus


def permission_status(runs: LocalRuns) -> dict:
    source = runs.source("eur-lex")
    status = {
        "source": source.code,
        "source_revision": source.permission_revision,
        "required_source_revision": PERMISSION_REVISION,
        "registry_can_embed": source.can_embed,
        "proposed_grant_revision": EMBEDDING_REVISION,
        "policy_url": POLICY,
        "license_url": LICENSE,
        "proposed_scope": {key: asdict(pin) for key, pin in PINS.items()},
    }
    try:
        status["eligible_chunks"] = len(authorized_rows(runs))
    except IngestionError as error:
        status["eligible_chunks"] = 0
        status["blocked_reason"] = str(error)
    except psycopg.errors.UndefinedTable:
        status["eligible_chunks"] = 0
        status["blocked_reason"] = "The reviewed vector migration is required."
    return status


def passage(row: dict) -> Passage:
    locator = row["section"] or f"Page {row['page_number']}"
    return Passage(
        row["chunk_id"],
        row["version_id"],
        row["title"],
        locator.split(" · ", 1)[0],
        row["text_content"],
        row["chunk_sha256"],
    )


def prepare(rows: list[dict], encoder: Encoder) -> tuple[dict, list[Segment]]:
    counts, segments = [], []
    for row in rows:
        count, parts = segment_passage(passage(row), encoder)
        counts.append(count)
        segments.extend(parts)
    if not counts:
        raise IngestionError("validation", "Knowledge corpus is empty.")
    ordered = sorted(counts)
    return {
        "chunk_count": len(counts),
        "vector_count": len(segments),
        "extra_vectors": len(segments) - len(counts),
        "min_tokens": ordered[0],
        "max_tokens": ordered[-1],
        "median_tokens": median(ordered),
        "p95_tokens": ordered[math.ceil(0.95 * len(counts)) - 1],
        "over_limit_count": sum(count > encoder.profile.max_tokens for count in counts),
        "split_parent_count": sum(segment.ordinal == 1 for segment in segments),
        "max_final_tokens": max(segment.token_count for segment in segments),
    }, segments


def encode_segments(
    segments: list[Segment], encoder: Encoder, batch_size: int = BATCH_SIZE
) -> list[list[float]]:
    if batch_size not in (1, 2):
        raise IngestionError("validation", "Passage batch size must be one or two.")
    vectors = []
    for offset in range(0, len(segments), batch_size):
        batch = segments[offset : offset + batch_size]
        values = encoder.encode([segment.model_input for segment in batch])
        if len(values) != len(batch):
            raise IngestionError(
                "validation", "The encoder returned an incomplete batch."
            )
        for vector in values:
            validate_vector(vector, encoder.profile.dimension)
        vectors.extend(values)
    return vectors


def identity(segment: Segment) -> dict:
    return {
        "version_id": str(segment.passage.version_id),
        "chunk_id": str(segment.passage.chunk_id),
        "chunk_sha256": segment.passage.chunk_sha256,
        "segment": segment.ordinal,
        "start_char": segment.start,
        "end_char": segment.end,
        "input_sha256": segment.input_sha256,
    }


def artifact_path(digest: str):
    if not re.fullmatch(r"[a-f0-9]{64}", digest):
        raise IngestionError("validation", "Use a SHA-256 artifact identifier.")
    parent = ROOT / "data" / "knowledge_base" / "embeddings"
    if parent.resolve() != parent:
        raise IngestionError(
            "storage", "Embedding artifact directory must stay in the local data root."
        )
    return ArtifactStore().path(parent, f"{digest}.json")


def generate(
    runs: LocalRuns, encoder: Encoder, rows: list[dict], batch_size: int = BATCH_SIZE
) -> dict:
    counts, segments = prepare(rows, encoder)
    started = perf_counter()
    vectors = encode_segments(segments, encoder, batch_size)
    encoding_seconds = perf_counter() - started
    if rows != authorized_rows(runs):
        raise IngestionError(
            "authorization",
            "Embedding authorization or corpus changed during generation.",
        )
    artifact = {
        "format": FORMAT,
        "corpus_sha256": corpus_identity(rows),
        "input_version": INPUT_VERSION,
        "permission_revision": EMBEDDING_REVISION,
        "model": asdict(encoder.profile),
        "tokenizer_revision": encoder.profile.revision,
        "runtime": encoder.runtime(),
        "generation_id": str(uuid4()),
        "generated_at": now().isoformat(),
        "counts": counts,
        "vectors": [
            identity(segment) | {"vector": vector}
            for segment, vector in zip(segments, vectors, strict=True)
        ],
    }
    content = canonical_json(artifact)
    if len(content) > MAX_ARTIFACT_BYTES:
        raise IngestionError(
            "storage", "The embedding artifact exceeds its size bound."
        )
    digest = sha(content)
    ArtifactStore.write_once(artifact_path(digest), content)
    return {
        "artifact_sha256": digest,
        "batch_size": batch_size,
        "encoding_seconds": round(encoding_seconds, 3),
        **counts,
    }


def read_artifact(digest: str, rows: list[dict], encoder: Encoder) -> dict:
    path = artifact_path(digest)
    if path.stat().st_size > MAX_ARTIFACT_BYTES:
        raise IngestionError(
            "storage", "The embedding artifact exceeds its size bound."
        )
    content = path.read_bytes()
    if len(content) > MAX_ARTIFACT_BYTES or sha(content) != digest:
        raise IngestionError("storage", "Embedding artifact SHA-256 differs.")
    result = json.loads(content)
    counts, segments = prepare(rows, encoder)
    expected = {
        "format": FORMAT,
        "corpus_sha256": corpus_identity(rows),
        "input_version": INPUT_VERSION,
        "permission_revision": EMBEDDING_REVISION,
        "model": asdict(encoder.profile),
        "tokenizer_revision": encoder.profile.revision,
        "counts": counts,
    }
    if any(result[key] != value for key, value in expected.items()):
        raise IngestionError(
            "validation",
            "Embedding artifact metadata differs from the approved profile.",
        )
    created_at = datetime.fromisoformat(result["generated_at"])
    UUID(result["generation_id"])
    if created_at.utcoffset() != timezone.utc.utcoffset(None) or created_at > now():
        raise IngestionError("validation", "Invalid embedding generation timestamp.")
    runtime = result["runtime"]
    if (
        set(runtime) != set(encoder.runtime())
        or runtime.get("device") != "cpu"
        or any(
            not isinstance(value, str)
            or not re.fullmatch(r"[a-zA-Z0-9.+_-]{1,64}", value)
            for value in runtime.values()
        )
    ):
        raise IngestionError("validation", "Invalid embedding runtime metadata.")
    records = result["vectors"]
    if len(records) != len(segments):
        raise IngestionError("validation", "Incomplete embedding artifact.")
    for record, segment in zip(records, segments, strict=True):
        if {key: value for key, value in record.items() if key != "vector"} != identity(
            segment
        ):
            raise IngestionError(
                "validation", "Embedding input identity or span changed."
            )
        if not isinstance(record["vector"], list) or any(
            type(value) not in (float, int) for value in record["vector"]
        ):
            raise IngestionError("validation", "Invalid embedding vector contents.")
        validate_vector(record["vector"], encoder.profile.dimension)
    return result


def corpus_identity(rows: list[dict]) -> str:
    return sha(
        canonical_json(
            sorted(
                (str(row["version_id"]), str(row["chunk_id"]), row["chunk_sha256"])
                for row in rows
            )
        )
    )


def vector_literal(vector: list[float]) -> str:
    return json.dumps(vector, allow_nan=False, separators=(",", ":"))


def load(
    runs: LocalRuns, encoder: Encoder, rows: list[dict], digest: str, *, replay: bool
) -> dict:
    manifest = read_artifact(digest, rows, encoder)
    profile = encoder.profile
    model_key = (profile.repository, profile.revision, INPUT_VERSION)
    model_values = (
        profile.dimension,
        profile.max_tokens,
        profile.license,
        profile.pooling,
        profile.normalization,
        profile.query_prefix,
        profile.passage_prefix,
    )
    records = manifest["vectors"]
    connection = runs.connection
    inserted = 0
    with connection.transaction(force_rollback=replay):
        connection.execute("SET LOCAL lock_timeout = '2s'")
        connection.execute(
            "SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))",
            (":".join(model_key),),
        )
        if rows != authorized_rows(runs):
            raise IngestionError(
                "authorization", "Corpus authorization changed before loading."
            )
        if not replay:
            connection.execute(
                """INSERT INTO evidence.knowledge_embedding_models VALUES
                (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
                (*model_key, *model_values),
            )
        model = connection.execute(
            """SELECT dimension, max_tokens, license, pooling, normalization, query_prefix, passage_prefix
               FROM evidence.knowledge_embedding_models
               WHERE (model_id, model_revision, input_version) = (%s,%s,%s)""",
            model_key,
        ).fetchone()
        if model is None or tuple(model.values()) != model_values:
            raise IngestionError(
                "validation", "The saved model profile does not match the artifact."
            )
        for record in records:
            key = (
                *model_key,
                record["chunk_id"],
                EMBEDDING_REVISION,
                record["segment"],
            )
            if not replay:
                inserted += connection.execute(
                    """INSERT INTO evidence.knowledge_embeddings (
                        model_id, model_revision, input_version, chunk_id, permission_revision, segment,
                        version_id, dimension, start_char, end_char, input_sha256, chunk_sha256,
                        embedding, generated_at, artifact_sha256, generation_id, runtime
                       ) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
                       ON CONFLICT DO NOTHING""",
                    (
                        *key,
                        record["version_id"],
                        profile.dimension,
                        record["start_char"],
                        record["end_char"],
                        record["input_sha256"],
                        record["chunk_sha256"],
                        vector_literal(record["vector"]),
                        manifest["generated_at"],
                        digest,
                        manifest["generation_id"],
                        Jsonb(manifest["runtime"]),
                    ),
                ).rowcount
            existing = connection.execute(
                """SELECT version_id::text, start_char, end_char, input_sha256, chunk_sha256,
                          embedding::text AS vector
                   FROM evidence.knowledge_embeddings
                   WHERE (model_id,model_revision,input_version,chunk_id,permission_revision,segment)
                     = (%s,%s,%s,%s,%s,%s)""",
                key,
            ).fetchone()
            if existing is None:
                raise IngestionError(
                    "validation", "Embedding replay found a missing vector."
                )
            saved = json.loads(existing.pop("vector"))
            if any(existing[field] != record[field] for field in existing) or any(
                abs(before - after) > REPLAY_TOLERANCE
                for before, after in zip(saved, record["vector"], strict=True)
            ):
                raise IngestionError(
                    "validation", "Embedding replay conflicts with stored evidence."
                )
        count = connection.execute(
            """SELECT count(*) AS count FROM evidence.knowledge_embeddings e
               JOIN evidence.embedding_eligible_chunks k ON k.chunk_id = e.chunk_id
                 AND k.embedding_permission_revision = e.permission_revision
               WHERE (e.model_id,e.model_revision,e.input_version) = (%s,%s,%s)""",
            model_key,
        ).fetchone()["count"]
        if count != len(records) or rows != authorized_rows(runs):
            raise IngestionError(
                "validation", "Vector coverage or corpus changed during loading."
            )
    return {
        "artifact_sha256": digest,
        "inserted": inserted,
        "verified": len(records),
        "replay": replay,
    }


@dataclass
class PgSearch:
    connection: psycopg.Connection

    def rank(
        self, query: SearchQuery, vector: list[float], encoder: Encoder
    ) -> list[SearchHit]:
        return self.rank_for_profile(query, vector, encoder.profile)

    def rank_for_profile(
        self, query: SearchQuery, vector: list[float], profile: ModelProfile
    ) -> list[SearchHit]:
        validate_vector(vector, profile.dimension)
        hits = [
            SearchHit.model_validate(row)
            for row in self.connection.execute(
                "SELECT * FROM evidence.search_knowledge(%s,%s,%s,%s,%s,%s)",
                (
                    profile.repository,
                    profile.revision,
                    INPUT_VERSION,
                    vector_literal(vector),
                    query.top_k,
                    query.jurisdiction,
                ),
            ).fetchall()
        ]
        if any(
            hit.model_revision != profile.revision or hit.input_version != INPUT_VERSION
            for hit in hits
        ):
            raise IngestionError(
                "validation", "Retrieval returned an incompatible embedding profile."
            )
        return hits


def connect_reader(password: SecretStr | None = None) -> psycopg.Connection:
    if password is None:
        config = ROOT / "backend" / ".env.retrieval"
        secret = dotenv_values(config, interpolate=False).get(
            "CEYLON_RETRIEVAL_DB_PASSWORD"
        )
    else:
        secret = password.get_secret_value()
    if not secret:
        raise IngestionError(
            "authorization", "Provision the restricted loopback retrieval login first."
        )
    connection = psycopg.connect(
        host="127.0.0.1",
        hostaddr="127.0.0.1",
        port=54322,
        dbname="postgres",
        user=READER_LOGIN,
        password=secret,
        sslmode="disable",
        connect_timeout=5,
        options="-c statement_timeout=5000",
        row_factory=dict_row,
        autocommit=True,
    )
    try:
        row = connection.execute(
            "SELECT current_user AS role, session_user AS login"
        ).fetchone()
        if set(row.values()) != {READER_LOGIN}:
            raise IngestionError(
                "authorization", "Unexpected retrieval database identity."
            )
    except BaseException:
        connection.close()
        raise
    return connection
