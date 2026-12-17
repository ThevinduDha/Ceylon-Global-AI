"""Controlled fixtures for the export retrieval policy and trust boundaries."""

from contextlib import contextmanager
from pathlib import Path
from types import SimpleNamespace
from uuid import UUID

import psycopg
import pytest
from pydantic import ValidationError

from app.modules import export_query as planning
from app.modules import export_retrieval as retrieval
from app.modules.embedding_model import INPUT_VERSION
from app.modules.embedding_store import EMBEDDING_REVISION, PINS, EditionPin, PgSearch
from app.modules.evidence_etl import sha
from app.modules.export_embedding_worker import CpuRetrievalWorker
from app.modules.export_query import ExportQuery, plan_query
from app.modules.export_retrieval import (
    CHANNEL_LIMIT,
    MODEL,
    RRF_K,
    ExportRetriever,
    LexicalHit,
    RetrievalDeadline,
    RetrievalStore,
    TokenLimit,
    fuse,
    rank_lexical,
)
from app.modules.ingestion import IngestionError
from app.modules.knowledge_catalog import CANDIDATES, LICENSE
from app.modules.knowledge_embeddings import SearchHit, SearchQuery
from app.modules.retrieval_evaluation import metrics
from scripts.evaluate_export_retrieval import FIXTURE, FIXTURE_SHA, file_digest


@pytest.mark.parametrize(
    ("raw", "normalized", "script", "language"),
    [
        ("  Cafe\u0301\tEU  \nArticle 9  ", "Café EU Article 9", "latin", "en"),
        ("\tපිරිසිදු කපු\n", "පිරිසිදු කපු", "sinhala", "si"),
        ("  தூய பருத்தி\t", "தூய பருத்தி", "tamil", "ta"),
        ("பொருள்  EU\t1007/2011", "பொருள் EU 1007/2011", "mixed", "ta"),
        ("EU සහ 2023/988", "EU සහ 2023/988", "mixed", "si"),
        ("රෙදි துணி", "රෙදි துணி", "mixed", "en"),
        ("商品", "商品", "unsupported", "en"),
        ("EU 商品", "EU 商品", "ambiguous", "en"),
        ("02011R1007", "02011R1007", "latin", "en"),
        ("100 %", "100 %", "ambiguous", "en"),
        ("Étiquetage", "Étiquetage", "latin", "en"),
    ],
)
def test_query_normalization_and_script(raw, normalized, script, language):
    plan = plan_query(ExportQuery(question=raw))
    assert plan.original == raw and plan.normalized == normalized
    assert (plan.script, plan.response_language) == (script, language)
    assert plan_query(ExportQuery(question=normalized)).normalized == normalized


@pytest.mark.parametrize("raw", ["", " " * 2001, "අ" * 2001, 42, b"EU"])
def test_raw_input_is_strict_and_bounded(raw):
    with pytest.raises(ValidationError) as error:
        ExportQuery(question=raw)
    assert "input_value" not in str(error.value)


@pytest.mark.parametrize(
    "raw", ["  \t\r\n", "\u202eEU", "e\x00u", "a\ud800b", "a\x7fb"]
)
def test_blank_and_unsafe_unicode_are_rejected(raw):
    with pytest.raises(ValueError):
        plan_query(ExportQuery(question=raw))


def test_protected_query_and_explicit_preference():
    query = "EU — not pure cotton, except 2.5 kg / 100%; Article 7, § 2, 02011R1007-20180215; ප්‍රමාණය, தூய பருத்தி."
    plan = plan_query(
        ExportQuery(question=query, response_language="si", jurisdiction="GB")
    )
    assert plan.original == plan.normalized == query
    assert plan.lexical == f"{query} pure cotton"
    assert plan.jurisdiction == "GB"
    assert (plan.explicit_language, plan.response_language, plan.script) == (
        True,
        "si",
        "mixed",
    )
    assert query not in repr(plan)
    assert "ප්‍ර" in plan.lexical


def test_lexical_alias_boundaries_and_cap(monkeypatch):
    assert plan_query(ExportQuery(question="නිෂ්පාදනය")).aliases == ()
    assert plan_query(ExportQuery(question="ம்தூய பருத்தி")).aliases == ()
    assert plan_query(ExportQuery(question="தூய பருத்திம்")).aliases == ()
    monkeypatch.setattr(
        planning,
        "TERMS",
        tuple(planning.Term(f"කපු{i}", f"alias{i}", "test") for i in range(6)),
    )
    plan = plan_query(ExportQuery(question=" ".join(f"කපු{i}" for i in range(6))))
    assert plan.aliases == ("alias0", "alias1", "alias2", "alias3")
    assert plan.lexical.startswith(plan.normalized)


class Connection:
    def __init__(self, rows):
        self.rows = rows
        self.calls = []
        self.hits = []
        self.failure = None

    @contextmanager
    def transaction(self):
        yield

    def execute(self, sql, params=None):
        self.calls.append((sql, params))
        if sql == retrieval.METADATA_QUERY and self.failure:
            raise self.failure
        if sql == retrieval.METADATA_QUERY:
            fields = ("version_id", "chunk_id", "edition", "official_url", "language")
            return SimpleNamespace(
                fetchall=lambda: [
                    {key: row[key] for key in fields} for row in self.rows
                ]
            )
        if sql == retrieval.PARENT_QUERY:
            return SimpleNamespace(fetchall=lambda: self.rows)
        return SimpleNamespace(fetchall=lambda: self.hits)


@pytest.fixture()
def rows(monkeypatch):
    result = []
    for index, (key, pin) in enumerate(PINS.items(), 1):
        source = CANDIDATES[key]
        chunk_id = UUID(int=index)
        passage = (
            "textile fibre composition pure cotton labelling",
            "safety reporting accidents caused products",
        )[index - 1]
        monkeypatch.setitem(
            PINS,
            key,
            EditionPin(
                pin.version_id,
                pin.document_sha256,
                sha(f"{chunk_id}:{sha(passage.encode())}".encode()),
                1,
            ),
        )
        result.append(
            {
                "version_id": pin.version_id,
                "chunk_id": chunk_id,
                "document_id": UUID(int=index + 10),
                "edition": source.edition,
                "title": source.title,
                "section": f"Article {index} · text blocks 4–5",
                "page_number": None,
                "official_url": source.official_url,
                "language": "en",
                "jurisdiction": "EU",
                "issuing_authority": source.authority,
                "attribution": source.attribution,
                "text_content": passage,
            }
        )
    return result


def hit_for(row, segment=0):
    parent = retrieval.Parent(**row)
    return SearchHit(
        chunk_id=parent.chunk_id,
        version_id=parent.version_id,
        document_id=parent.document_id,
        edition=parent.edition,
        title=parent.title,
        passage=parent.text_content,
        section=parent.section,
        page_number=parent.page_number,
        source_url=parent.source.edition_url,
        language=parent.language,
        jurisdiction=parent.jurisdiction,
        issuing_authority=parent.issuing_authority,
        attribution=parent.source.attribution,
        license_url=LICENSE,
        permission_revision=EMBEDDING_REVISION,
        model_revision=MODEL.revision,
        input_version=INPUT_VERSION,
        input_sha256=sha(
            f"{MODEL.passage_prefix}{parent.title}\n{parent.locator}\n{parent.text_content}".encode()
        ),
        segment=segment,
        cosine_similarity=0.8,
    )


class Worker:
    def __init__(self, failure=None):
        self.failure = failure
        self.queries = []

    def vector(self, query, deadline, cancelled):
        self.queries.append(query)
        if self.failure:
            raise self.failure
        return [1.0] + [0.0] * (MODEL.dimension - 1)


def test_verified_semantic_and_lexical_use_only_bound_reader_paths(rows):
    connection = Connection(rows)
    connection.hits = [hit_for(row).model_dump() for row in rows]
    worker = Worker()
    question = "තන්තු වර්ග Article 1'; select secret;"
    result = ExportRetriever(RetrievalStore(connection), worker).retrieve(
        ExportQuery(question=question)
    )
    assert (
        result.mode == "hybrid"
        and result.semantic_available
        and result.lexical_available
    )
    assert worker.queries[0].text == question
    top = result.candidates[0]
    assert top.parent.judgment_key == "32011R1007:Article 1"
    assert (
        top.semantic.segment == 0
        and top.semantic.source_url == top.parent.source.edition_url
    )
    assert top.semantic_rank == top.lexical_rank == 1
    assert top.fusion_score == pytest.approx(2 / (RRF_K + 1))
    calls = dict(connection.calls)
    assert calls[retrieval.METADATA_QUERY] == ("EU", retrieval.METADATA_LIMIT)
    assert calls[retrieval.PARENT_QUERY][1:3] == ("EU", "en")
    for key, pin in PINS.items():
        assert pin.version_id in calls[retrieval.PARENT_QUERY]
        assert CANDIDATES[key].edition in calls[retrieval.PARENT_QUERY]
    semantic = next(
        params for sql, params in connection.calls if "search_knowledge" in sql
    )
    assert semantic[:3] == (MODEL.repository, MODEL.revision, INPUT_VERSION)
    assert semantic[-2:] == (CHANNEL_LIMIT, "EU")
    assert all(
        question not in sql and question not in str(params)
        for sql, params in connection.calls
    )


@pytest.mark.parametrize(
    "field,value",
    [
        ("edition", "different"),
        ("official_url", "https://example.test"),
        ("language", "ta"),
        ("version_id", UUID(int=99)),
        ("text_content", "changed"),
        ("issuing_authority", "changed"),
    ],
)
def test_rights_or_edition_mismatch_prevents_both_rankings(rows, field, value):
    rows[0][field] = value
    connection = Connection(rows)
    worker = Worker()
    result = ExportRetriever(RetrievalStore(connection), worker).retrieve(
        ExportQuery(question="Article 1")
    )
    assert (result.mode, result.issues, result.candidates) == (
        "none",
        ("rights_unavailable",),
        (),
    )
    assert not worker.queries
    assert not any("search_knowledge" in sql for sql, _ in connection.calls)


@pytest.mark.parametrize(
    "field,value",
    [
        ("source_url", "https://example.test"),
        ("permission_revision", "revoked"),
        ("edition", "newer"),
        ("passage", "unknown"),
        ("input_sha256", "0" * 64),
        ("model_revision", "different"),
        ("input_version", "wrong"),
        ("segment", -1),
        ("version_id", UUID(int=99)),
    ],
)
def test_bad_vector_provenance_degrades_to_verified_lexical(rows, field, value):
    connection = Connection(rows)
    connection.hits = [hit_for(row).model_dump() for row in rows]
    connection.hits[0][field] = value
    result = ExportRetriever(RetrievalStore(connection), Worker()).retrieve(
        ExportQuery(question="cotton")
    )
    assert (result.mode, result.issues) == ("lexical", ("semantic_unavailable",))
    assert result.candidates and all(
        candidate.semantic is None for candidate in result.candidates
    )


def test_candidate_rechecks_projected_rights_after_source_withdrawal(rows):
    connection = Connection(rows.copy())
    connection.hits = [hit_for(row).model_dump() for row in rows]
    worker = Worker()
    retriever = ExportRetriever(
        RetrievalStore(connection),
        worker,
        planner=lambda query: plan_query(query, r7_terminology=True),
    )
    query = ExportQuery(question="நார் கலவையை label")
    assert retriever.retrieve(query).mode == "hybrid"
    # Revocation and expiry both remove the edition from the current SQL
    # projection. Simulate that boundary and leave stale hits in vector search.
    connection.rows.pop(0)
    result = retriever.retrieve(query)
    assert (result.mode, result.issues, result.candidates) == (
        "none",
        ("rights_unavailable",),
        (),
    )
    assert len(worker.queries) == 1


@pytest.mark.parametrize(
    "search_unavailable", [False, True], ids=["no-vectors", "database-error"]
)
def test_missing_or_unavailable_vector_search_returns_verified_lexical(
    rows, monkeypatch, search_unavailable
):
    if search_unavailable:

        def vector_search_unavailable(*args, **kwargs):
            raise psycopg.OperationalError("private driver details")

        monkeypatch.setattr(PgSearch, "rank_for_profile", vector_search_unavailable)
    result = ExportRetriever(RetrievalStore(Connection(rows)), Worker()).retrieve(
        ExportQuery(question="cotton")
    )
    assert (result.mode, result.issues) == ("lexical", ("semantic_unavailable",))
    assert result.candidates and all(c.semantic is None for c in result.candidates)
    assert "private driver details" not in str(result.issues)


@pytest.mark.parametrize(
    "vector", [[float("nan")] * 384, [1.0], [0.0] * 384, [float("inf")] * 384]
)
def test_bad_embedding_vectors_fail_before_database(vector):
    connection = Connection([])
    with pytest.raises(IngestionError):
        PgSearch(connection).rank_for_profile(
            SearchQuery(text="example"), vector, MODEL
        )
    assert connection.calls == []


def test_rrf_deduplicates_segments_with_stable_ties(rows):
    parents = {
        parent.identity: parent for parent in (retrieval.Parent(**row) for row in rows)
    }
    first, second = (hit_for(row) for row in rows)
    a, b = parents
    result = fuse(
        parents,
        [first, hit_for(rows[0], segment=2), second],
        [LexicalHit(b, 10), LexicalHit(b, 4), LexicalHit(a, 3)],
    )
    assert [candidate.parent.identity for candidate in result] == sorted(parents)
    assert result[0].fusion_score == result[1].fusion_score
    assert result[0].fusion_score == pytest.approx(1 / (RRF_K + 1) + 1 / (RRF_K + 2))
    assert {(c.semantic_rank, c.lexical_rank) for c in result} == {(1, 2), (2, 1)}
    assert next(c for c in result if c.parent.identity == a).semantic.segment == 0
    assert next(c for c in result if c.parent.identity == b).lexical_score == 10
    only = fuse(parents, [second], [LexicalHit(a, 1)])
    assert all(c.fusion_score == pytest.approx(1 / (RRF_K + 1)) for c in only)
    assert [candidate.parent.identity for candidate in only] == sorted(parents)


def test_rank_lexical_exact_references_and_candidate_limit(rows):
    parents = [
        retrieval.Parent(**(rows[0] | {"chunk_id": UUID(int=i)})) for i in range(20)
    ]
    others = [
        retrieval.Parent(
            **(rows[1] | {"chunk_id": UUID(int=100 + i), "section": f"Article {i}"})
        )
        for i in range(1, 20)
    ]
    parent_index = {parent.identity: parent for parent in (*parents, *others)}
    ranked = rank_lexical([*parents, *others], "02011R1007-20180215 Article 1")
    assert len(ranked) == CHANNEL_LIMIT
    assert ranked[0].identity == parents[0].identity
    assert (
        len({parent_index[hit.identity].judgment_key for hit in ranked})
        == CHANNEL_LIMIT
    )
    assert rank_lexical(parents, "අනුරූප") == []


@pytest.mark.parametrize("reference", ["වගන්තිය ෧", "பிரிவு ௧", "Article １"])
def test_exact_reference_stays_bound_to_its_edition(rows, reference):
    correct = retrieval.Parent(**rows[0])
    wrong = retrieval.Parent(
        **(rows[1] | {"text_content": "rare repeated question term"})
    )
    ranked = rank_lexical(
        [wrong, correct], f"02011R1007-20180215 {reference} rare repeated question term"
    )
    assert ranked[0].identity == correct.identity
    unpinned = rank_lexical(
        [wrong, correct], f"02011R1007-20180216 {reference} rare repeated question term"
    )
    assert unpinned[0].identity == wrong.identity


def test_lexical_joiner_folding_preserves_semantic_input_and_original():
    raw = "  රෙදි ලේ‍බලය  "
    plan = plan_query(ExportQuery(question=raw))
    assert plan.original == raw
    assert plan.normalized == raw.strip()
    assert plan.aliases == ("textile labelling",)
    assert plan.lexical == f"{raw.strip()} textile labelling"


def test_degradation_timeout_cancellation_and_errors(rows, monkeypatch):
    connection = Connection(rows)
    connection.hits = [hit_for(row).model_dump() for row in rows]
    query = ExportQuery(question="cotton")
    store = RetrievalStore(connection)
    for failure, reason in (
        (RetrievalDeadline(), "deadline"),
        (OSError("postgres://secret"), "semantic_unavailable"),
    ):
        result = ExportRetriever(store, Worker(failure)).retrieve(query)
        assert (result.mode, result.issues) == ("lexical", (reason,))
        assert result.candidates
        assert "secret" not in repr(result.issues)
    retriever = ExportRetriever(store, Worker())
    stopped = retriever.retrieve(query, lambda: True)
    assert (stopped.mode, stopped.issues, stopped.candidates) == (
        "none",
        ("cancelled",),
        (),
    )
    assert ExportRetriever(store, Worker(TokenLimit())).retrieve(query).issues == (
        "token_limit",
    )
    assert retriever.retrieve(
        ExportQuery(question="cotton", jurisdiction="US")
    ).issues == ("unsupported_jurisdiction",)
    monkeypatch.setattr(retrieval, "rank_lexical", lambda *args: int("secret"))
    assert retriever.retrieve(query).mode == "semantic"
    connection.failure = psycopg.errors.QueryCanceled("raw sensitive data")
    assert retriever.retrieve(query).issues == ("deadline",)
    connection.failure = psycopg.OperationalError("raw sensitive data")
    assert retriever.retrieve(query).issues == ("rights_unavailable",)


def test_worker_timeout_retires_process_before_releasing_slot(monkeypatch):
    worker = CpuRetrievalWorker()
    closed = []
    worker._channel = SimpleNamespace(
        send=lambda text: None, close=lambda: closed.append("channel")
    )
    worker._process = SimpleNamespace(
        is_alive=lambda: "killed" not in closed,
        kill=lambda: closed.append("killed"),
        join=lambda timeout: closed.append("joined"),
        close=lambda: closed.append("closed"),
    )
    monkeypatch.setattr(
        worker, "_receive", lambda *args: retrieval.remaining(-1, lambda: False)
    )
    with pytest.raises(RetrievalDeadline):
        worker.vector(SearchQuery(text="private"), float("inf"), lambda: False)
    assert closed == ["channel", "killed", "joined", "closed"]
    assert worker._process is None and worker._channel is None


def test_metric_identity_and_frozen_fixture():
    ranking = [("A", 0.9), ("A", 0.8), ("B", 0.7), ("D", 0.5)]
    assert metrics(ranking, {"A", "B", "C"}) == {
        "recall@1": pytest.approx(1 / 3),
        "recall@3": pytest.approx(2 / 3),
        "recall@5": pytest.approx(2 / 3),
        "mrr@5": 1,
    }
    assert Path(FIXTURE).name == "eur_lex_retrieval_judgments.json"
    assert file_digest(FIXTURE) == FIXTURE_SHA
