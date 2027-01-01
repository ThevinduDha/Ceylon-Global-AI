"""Read-only candidate retrieval for the reviewed EU pilot editions."""

import re
from collections import Counter
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from math import ceil, fsum, log1p
from threading import Lock
from time import perf_counter
from typing import Literal, Protocol
from uuid import UUID, uuid5

import psycopg
from pydantic import ValidationError

from app.modules.embedding_model import INPUT_VERSION, MODELS
from app.modules.embedding_store import EMBEDDING_REVISION, PINS, EditionPin, PgSearch
from app.modules.evidence_etl import sha
from app.modules.export_query import ExportQuery, QueryPlan, plan_query
from app.modules.export_references import ReferenceLimit, parse_references
from app.modules.ingestion import IngestionError
from app.modules.knowledge_catalog import CANDIDATES, LICENSE
from app.modules.knowledge_embeddings import SearchHit, SearchQuery
from app.modules.knowledge_text import ChunkConfig
from app.modules.retrieval_evaluation import tokenize

STRATEGY_VERSION = "export-retrieval-v2"
CHANNEL_LIMIT = 12
RRF_K = 60
RETRIEVAL_SECONDS = 4
MAX_PARENT_BYTES = 8192
METADATA_LIMIT = sum(pin.count for pin in PINS.values()) + 1
EDITION_KEYS = {pin.version_id: key for key, pin in PINS.items()}
MODEL = MODELS["e5-small"]
SECTION = re.compile(
    r"(Article [1-9][0-9]*[a-z]?|ANNEX(?: [IVXLCDM]+)?) · text blocks ([1-9][0-9]*)–([1-9][0-9]*)"
)
Identity = tuple[UUID, UUID]
Mode = Literal["hybrid", "semantic", "lexical", "none"]
Issue = Literal[
    "unsupported_jurisdiction",
    "cancelled",
    "busy",
    "rights_unavailable",
    "deadline",
    "semantic_unavailable",
    "lexical_unavailable",
    "token_limit",
]


class RetrievalDeadline(TimeoutError):
    pass


class RetrievalCancelled(Exception):
    pass


class TokenLimit(ValueError):
    pass


class VectorWorker(Protocol):
    def vector(
        self, query: SearchQuery, deadline: float, cancelled: Callable[[], bool]
    ) -> list[float]: ...


def remaining(deadline: float, cancelled: Callable[[], bool]) -> float:
    if cancelled():
        raise RetrievalCancelled()
    seconds = deadline - perf_counter()
    if seconds <= 0:
        raise RetrievalDeadline()
    return seconds


def not_cancelled() -> bool:
    return False


@dataclass(frozen=True, repr=False)
class Parent:
    version_id: UUID
    chunk_id: UUID
    document_id: UUID
    edition: str
    title: str
    section: str | None
    page_number: int | None
    official_url: str
    language: str
    jurisdiction: str
    issuing_authority: str
    attribution: str
    text_content: str

    @property
    def identity(self) -> Identity:
        return self.version_id, self.chunk_id

    @property
    def source(self):
        return next(
            source
            for source in CANDIDATES.values()
            if (source.edition, source.official_url)
            == (self.edition, self.official_url)
        )

    @property
    def locator(self) -> str:
        return (self.section or f"Page {self.page_number}").split(" · ", 1)[0]

    @property
    def judgment_key(self) -> str:
        return f"{self.source.official_id}:{self.locator}"


@dataclass(frozen=True)
class LexicalHit:
    identity: Identity
    score: float


@dataclass(frozen=True, repr=False)
class Candidate:
    parent: Parent
    semantic: SearchHit | None
    semantic_rank: int | None
    lexical_rank: int | None
    lexical_score: float | None
    fusion_score: float


@dataclass(frozen=True)
class Timings:
    rights_ms: float = 0.0
    lexical_ms: float = 0.0
    embedding_ms: float = 0.0
    semantic_db_ms: float = 0.0
    fusion_ms: float = 0.0
    total_ms: float = 0.0


@dataclass(frozen=True, repr=False)
class RetrievalResult:
    version: str
    query: QueryPlan
    mode: Mode
    issues: tuple[Issue, ...]
    candidates: tuple[Candidate, ...]
    timings: Timings

    @property
    def semantic_available(self) -> bool:
        return self.mode in {"semantic", "hybrid"}

    @property
    def lexical_available(self) -> bool:
        return self.mode in {"lexical", "hybrid"}


METADATA_QUERY = """
    SELECT version_id, chunk_id, edition, official_url, language
    FROM evidence.current_knowledge_evidence WHERE jurisdiction = %s
    LIMIT %s
"""
PARENT_QUERY = """
    SELECT version_id, chunk_id, document_id, edition, title, section, page_number,
           official_url, language, jurisdiction, issuing_authority, attribution,
           CASE WHEN octet_length(text_content) <= %s THEN text_content END AS text_content
    FROM evidence.current_knowledge_evidence
    WHERE jurisdiction = %s AND language = %s AND
        ((version_id = %s AND edition = %s AND official_url = %s)
          OR (version_id = %s AND edition = %s AND official_url = %s))
    LIMIT %s
"""
ORDINAL_QUERY = """
    SELECT version_id, chunk_id, ordinal
    FROM evidence.current_knowledge_evidence
    WHERE jurisdiction = %s AND version_id IN (%s, %s)
    LIMIT %s
"""


def portable_chunks_digest(
    parents: Sequence[Parent], pin: EditionPin, ordinals: dict[Identity, int]
) -> str:
    """Verify local identities, then hash the exact corpus in its reviewed namespace.

    Source UUIDs are installation-local. Raw-content and complete ordered passage
    pins remain identical; this does not authorize a new edition or delivery grant.
    """
    normalized = []
    for parent in parents:
        section = SECTION.fullmatch(parent.section or "")
        ordinal = ordinals.get(parent.identity)
        if (
            not section
            or type(ordinal) is not int
            or not 0 <= ordinal < pin.count
            or uuid5(parent.document_id, pin.document_sha256) != parent.version_id
        ):
            raise IngestionError("authorization", "Unverified local edition identity.")
        label, first, last = section.groups()
        if int(first) > int(last):
            raise IngestionError("authorization", "Unverified local passage range.")
        checksum = sha(parent.text_content.encode())
        name = f"{ChunkConfig().version}:{label.lower().replace(' ', '-')}:{ordinal}:{first}:{last}:{checksum}"
        if uuid5(parent.version_id, name) != parent.chunk_id:
            raise IngestionError("authorization", "Unverified local passage identity.")
        normalized.append((uuid5(pin.version_id, name), checksum))
    if len({ordinals[parent.identity] for parent in parents}) != len(parents):
        raise IngestionError("authorization", "Duplicate local passage ordinal.")
    return sha(
        "\n".join(
            f"{identity}:{checksum}" for identity, checksum in sorted(normalized)
        ).encode()
    )


@dataclass
class RetrievalStore:
    connection: psycopg.Connection

    def set_timeout(self, deadline: float, cancelled: Callable[[], bool]):
        milliseconds = max(1, ceil(remaining(deadline, cancelled) * 1000))
        self.connection.execute(
            "SELECT set_config('statement_timeout', %s, true)", (str(milliseconds),)
        )

    def parents(
        self, deadline: float, cancelled: Callable[[], bool]
    ) -> dict[Identity, Parent]:
        # PgSearch can filter only by jurisdiction. Prove the full EU scope
        # inside the same snapshot before allowing that function to score it.
        self.set_timeout(deadline, cancelled)
        metadata = self.connection.execute(
            METADATA_QUERY, ("EU", METADATA_LIMIT)
        ).fetchall()
        if not metadata or len(metadata) >= METADATA_LIMIT:
            raise IngestionError("authorization", "Unverified EU retrieval corpus.")
        allowed = []
        for key, pin in PINS.items():
            source = CANDIDATES[key]
            if source.clearance != "permitted" or not {
                "retrieve",
                "index",
                "internal_citation",
            }.issubset(source.permitted_use):
                raise IngestionError("authorization", "Unverified edition rights.")
            allowed.append((pin.version_id, source.edition, source.official_url))
        portable = any(row["version_id"] not in EDITION_KEYS for row in metadata)
        if portable:
            resolved = []
            for _, edition, url in allowed:
                versions = {
                    row["version_id"]
                    for row in metadata
                    if (row["edition"], row["official_url"]) == (edition, url)
                }
                if len(versions) != 1:
                    raise IngestionError(
                        "authorization", "Ambiguous local edition identity."
                    )
                resolved.append((versions.pop(), edition, url))
            allowed = resolved
        if any(
            (row["version_id"], row["edition"], row["official_url"]) not in allowed
            or row["language"] != "en"
            for row in metadata
        ):
            raise IngestionError("authorization", "Unverified EU retrieval edition.")
        self.set_timeout(deadline, cancelled)
        rows = self.connection.execute(
            PARENT_QUERY,
            (MAX_PARENT_BYTES, "EU", "en", *allowed[0], *allowed[1], METADATA_LIMIT),
        ).fetchall()
        parents = {(row["version_id"], row["chunk_id"]): Parent(**row) for row in rows}
        if (
            len(parents) != len(rows)
            or parents.keys()
            != {(row["version_id"], row["chunk_id"]) for row in metadata}
            or any(
                not parent.text_content
                or parent.issuing_authority != parent.source.authority
                or parent.title != parent.source.title
                or not parent.attribution
                for parent in parents.values()
            )
        ):
            raise IngestionError(
                "authorization", "Invalid authorized parent projection."
            )
        ordinals = {}
        if portable:
            self.set_timeout(deadline, cancelled)
            rows = self.connection.execute(
                ORDINAL_QUERY, ("EU", allowed[0][0], allowed[1][0], METADATA_LIMIT)
            ).fetchall()
            ordinals = {
                (row["version_id"], row["chunk_id"]): row["ordinal"] for row in rows
            }
            if len(rows) != len(ordinals) or ordinals.keys() != parents.keys():
                raise IngestionError(
                    "authorization", "Unverified local passage ordinals."
                )
        for pin, (version, _, _) in zip(PINS.values(), allowed, strict=True):
            edition = sorted(
                (parent for parent in parents.values() if parent.version_id == version),
                key=lambda parent: parent.chunk_id,
            )
            digest = sha(
                "\n".join(
                    f"{parent.chunk_id}:{sha(parent.text_content.encode())}"
                    for parent in edition
                ).encode()
            )
            if portable:
                digest = portable_chunks_digest(edition, pin, ordinals)
            if len(edition) != pin.count or digest != pin.chunks_sha256:
                raise IngestionError(
                    "authorization", "Unverified authorized chunk set."
                )
        return parents

    def semantic(
        self,
        query: SearchQuery,
        vector: list[float],
        parents: dict[Identity, Parent],
        deadline: float,
        cancelled: Callable[[], bool],
    ) -> list[SearchHit]:
        with self.connection.transaction():
            self.set_timeout(deadline, cancelled)
            hits = PgSearch(self.connection).rank_for_profile(query, vector, MODEL)
        if len(hits) != min(CHANNEL_LIMIT, len(parents)):
            raise IngestionError("validation", "Semantic coverage is unavailable.")
        for hit in hits:
            parent = parents.get((hit.version_id, hit.chunk_id))
            if parent is None or not _verified_hit(hit, parent):
                raise IngestionError("authorization", "Unverified semantic candidate.")
        return hits


def _verified_hit(hit: SearchHit, parent: Parent) -> bool:
    source = parent.source
    expected_input = (
        f"{MODEL.passage_prefix}{parent.title}\n{parent.locator}\n{hit.passage}"
    )
    return (
        hit.document_id == parent.document_id
        and hit.edition == parent.edition
        and hit.title == parent.title
        and hit.section == parent.section
        and hit.page_number == parent.page_number
        and hit.source_url == source.edition_url
        and hit.language == parent.language
        and hit.jurisdiction == parent.jurisdiction
        and hit.issuing_authority == parent.issuing_authority
        and bool(hit.attribution)
        and hit.license_url == LICENSE
        and hit.permission_revision == EMBEDDING_REVISION
        and hit.model_revision == MODEL.revision
        and hit.input_version == INPUT_VERSION
        and hit.segment >= 0
        and bool(hit.passage)
        and hit.passage in parent.text_content
        and hit.input_sha256 == sha(expected_input.encode())
    )


def rank_lexical(
    parents: Sequence[Parent], text: str, *, reference_text: str | None = None
) -> list[LexicalHit]:
    terms = tokenize(text)
    try:
        references = parse_references(
            text if reference_text is None else reference_text
        )
    except ReferenceLimit:
        references = ()
    acts = {ref.document for ref in references if ref.document}
    editions = {ref.edition for ref in references if ref.document and ref.edition}
    edition_dates = {ref.edition for ref in references if ref.kind == "edition"}
    locators_requested = {ref.locator for ref in references if ref.locator}
    identified = (
        len(acts) == 1
        and len(editions) <= 1
        and len(edition_dates) <= 1
        and not any(ref.kind == "unsupported" for ref in references)
    )
    documents = []
    for parent in parents:
        source = parent.source
        labels = (
            f"{source.official_id} {source.edition} {parent.locator} {parent.title}"
        )
        exact = (
            identified
            and source.official_id in acts
            and (not editions or source.edition in editions)
            and (
                not edition_dates or source.edition.rsplit("-", 1)[-1] in edition_dates
            )
            and (not locators_requested or parent.locator in locators_requested)
        )
        documents.append(
            (
                parent,
                terms & tokenize(f"{labels} {parent.text_content}"),
                exact,
            )
        )
    frequencies = Counter(term for _, matches, _ in documents for term in matches)
    weights = {
        term: log1p((len(parents) - count + 0.5) / (count + 0.5))
        for term, count in frequencies.items()
    }
    scored = [
        (parent, exact, fsum(weights[term] for term in sorted(matches)) + 4 * exact)
        for parent, matches, exact in documents
        if matches or exact
    ]
    ranked = {}
    for parent, _, score in sorted(
        scored, key=lambda row: (-row[1], -row[2], row[0].identity)
    ):
        # One candidate per edition and locator. The evidence index still
        # resolves all parent chunks for a provision and its dependencies.
        ranked.setdefault(
            (parent.version_id, parent.locator), LexicalHit(parent.identity, score)
        )
        if len(ranked) == CHANNEL_LIMIT:
            break
    return list(ranked.values())


def fuse(
    parents: dict[Identity, Parent],
    semantic: Sequence[SearchHit],
    lexical: Sequence[LexicalHit],
) -> tuple[Candidate, ...]:
    sem_hits = {}
    lex_hits = {}
    for hit in semantic:
        sem_hits.setdefault((hit.version_id, hit.chunk_id), hit)
    for hit in lexical:
        lex_hits.setdefault(hit.identity, hit)
    sem_ranks = {key: i for i, key in enumerate(sem_hits, 1)}
    lex_ranks = {key: i for i, key in enumerate(lex_hits, 1)}
    ranked = []
    for key in sem_ranks.keys() | lex_ranks.keys():
        sr, lr = sem_ranks.get(key), lex_ranks.get(key)
        ranks = [rank for rank in (sr, lr) if rank is not None]
        item = Candidate(
            parents[key],
            sem_hits.get(key),
            sr,
            lr,
            lex_hits[key].score if key in lex_hits else None,
            fsum(1 / (RRF_K + rank) for rank in ranks),
        )
        ranked.append((item, min(ranks)))
    return tuple(
        item
        for item, _ in sorted(
            ranked,
            key=lambda row: (-row[0].fusion_score, row[1], row[0].parent.identity),
        )
    )


class ExportRetriever:
    def __init__(
        self,
        store: RetrievalStore,
        worker: VectorWorker | None,
        *,
        planner: Callable[[ExportQuery], QueryPlan] = plan_query,
    ):
        self.store = store
        self.worker = worker
        self.planner = planner
        self._slot = Lock()

    def retrieve(
        self, query: ExportQuery, cancelled: Callable[[], bool] = not_cancelled
    ) -> RetrievalResult:
        started = perf_counter()
        plan = self.planner(query)
        if plan.jurisdiction != "EU":
            return RetrievalResult(
                STRATEGY_VERSION,
                plan,
                "none",
                ("unsupported_jurisdiction",),
                (),
                Timings(),
            )
        if not self._slot.acquire(blocking=False):
            return RetrievalResult(
                STRATEGY_VERSION, plan, "none", ("busy",), (), Timings()
            )
        try:
            return self._retrieve(plan, started, cancelled)
        finally:
            self._slot.release()

    def _retrieve(
        self, plan: QueryPlan, started: float, cancelled: Callable[[], bool]
    ) -> RetrievalResult:
        deadline = started + RETRIEVAL_SECONDS
        issues: list[Issue] = []
        times: dict[str, float] = {}
        ranked = ()
        mode: Mode = "none"
        try:
            remaining(deadline, cancelled)
            with self.store.connection.transaction():
                self.store.connection.execute(
                    "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY"
                )
                self.store.connection.execute("SET LOCAL transaction_timeout = '4s'")
                stage = perf_counter()
                parents = self.store.parents(deadline, cancelled)
                times["rights_ms"] = (perf_counter() - stage) * 1000
                stage = perf_counter()
                try:
                    lexical = rank_lexical(
                        tuple(parents.values()),
                        plan.lexical,
                        reference_text=plan.normalized,
                    )
                except (TypeError, ValueError):
                    lexical = []
                    issues.append("lexical_unavailable")
                times["lexical_ms"] = (perf_counter() - stage) * 1000
                semantic = self._semantic(
                    plan, parents, deadline, cancelled, issues, times
                )
                stage = perf_counter()
                ranked = fuse(parents, semantic, lexical)
                times["fusion_ms"] = (perf_counter() - stage) * 1000
            if semantic:
                mode = "semantic" if "lexical_unavailable" in issues else "hybrid"
            elif "lexical_unavailable" not in issues:
                mode = "lexical"
            remaining(deadline, cancelled)
        except TokenLimit:
            mode, ranked, issues = "none", (), ["token_limit"]
        except RetrievalCancelled:
            mode, ranked, issues = "none", (), ["cancelled"]
        except (
            RetrievalDeadline,
            psycopg.errors.QueryCanceled,
            psycopg.errors.TransactionTimeout,
        ):
            mode, ranked, issues = "none", (), ["deadline"]
        except (IngestionError, psycopg.Error, ValidationError, OSError):
            mode, ranked, issues = "none", (), ["rights_unavailable"]
        times["total_ms"] = (perf_counter() - started) * 1000
        return RetrievalResult(
            STRATEGY_VERSION, plan, mode, tuple(issues), ranked, Timings(**times)
        )

    def _semantic(
        self,
        plan: QueryPlan,
        parents: dict[Identity, Parent],
        deadline: float,
        cancelled: Callable[[], bool],
        issues: list[Issue],
        times: dict[str, float],
    ) -> list[SearchHit]:
        stage = perf_counter()
        try:
            if self.worker is None:
                raise IngestionError("storage", "Retrieval worker unavailable.")
            query = SearchQuery(
                text=plan.normalized, top_k=CHANNEL_LIMIT, jurisdiction="EU"
            )
            # Reserve measured headroom for returning independently verified lexical results.
            vector = self.worker.vector(query, deadline - 0.25, cancelled)
            times["embedding_ms"] = (perf_counter() - stage) * 1000
            stage = perf_counter()
            hits = self.store.semantic(
                query, vector, parents, deadline - 0.1, cancelled
            )
            times["semantic_db_ms"] = (perf_counter() - stage) * 1000
            return hits
        except (RetrievalDeadline, psycopg.errors.QueryCanceled):
            issues.append("deadline")
        except (IngestionError, ValidationError, psycopg.Error, OSError):
            issues.append("semantic_unavailable")
        return []
