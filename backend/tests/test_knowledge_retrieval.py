import sys
from dataclasses import replace
from datetime import timedelta
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, Mock
from uuid import uuid4

import pytest
from pydantic import SecretStr, ValidationError

from app.modules import embedding_model
from app.modules import embedding_store as store
from app.modules.embedding_model import INPUT_VERSION, MODELS, validate_vector
from app.modules.evidence_etl import sha
from app.modules.ingestion import IngestionError, now
from app.modules.knowledge_catalog import CANDIDATES, LICENSE, POLICY
from app.modules.knowledge_embeddings import (
    KnowledgeSearch,
    Passage,
    SearchQuery,
    query_vector,
    segment_passage,
)
from app.modules.retrieval_evaluation import (
    Evaluation,
    LexicalIndex,
    evaluate,
    metrics,
    tokenize,
)
from app.schemas.evidence import DataSource
from scripts import retrieve_knowledge as cli


@pytest.mark.parametrize(
    "effective_password", [None, SecretStr(""), SecretStr("process")]
)
def test_reader_uses_effective_credential_or_explicit_cli_default(
    monkeypatch, effective_password
):
    dotenv = Mock(return_value={"CEYLON_RETRIEVAL_DB_PASSWORD": "file"})
    connect = Mock()
    connect.return_value.execute.return_value.fetchone.return_value = {
        "role": store.READER_LOGIN,
        "login": store.READER_LOGIN,
    }
    monkeypatch.setattr(store, "dotenv_values", dotenv)
    monkeypatch.setattr(store.psycopg, "connect", connect)

    if effective_password == SecretStr(""):
        with pytest.raises(IngestionError):
            store.connect_reader(effective_password)
        dotenv.assert_not_called()
        connect.assert_not_called()
        return

    assert store.connect_reader(effective_password) is connect.return_value
    if effective_password is None:
        dotenv.assert_called_once()
        assert connect.call_args.kwargs["password"] == "file"
    else:
        dotenv.assert_not_called()
        assert connect.call_args.kwargs["password"] == "process"
    assert connect.call_args.kwargs["user"] == store.READER_LOGIN
    assert connect.call_args.kwargs["host"] == "127.0.0.1"


class FixtureEncoder:
    profile = replace(MODELS["e5-small"], dimension=2, max_tokens=14)

    def token_count(self, text):
        return len(text.split()) + 2

    def encode(self, texts):
        assert all(self.token_count(text) <= self.profile.max_tokens for text in texts)
        return [[1.0, 0.0] if "loom" in text else [0.0, 1.0] for text in texts]

    def runtime(self):
        return {"device": "cpu", "encoder": "fixture-v1"}


def test_cached_e5_checks_all_model_artifacts_before_loading(tmp_path, monkeypatch):
    files = {
        "config.json": b"abc",
        "tokenizer.json": b"abcdef",
        "tokenizer_config.json": b"abcd",
        "model.safetensors": b"abcdefgh",
    }
    for name, body in files.items():
        (tmp_path / name).write_bytes(body)
    weights = files["model.safetensors"]
    profile = replace(
        MODELS["e5-small"], weight_bytes=len(weights), weight_sha256=sha(weights)
    )
    monkeypatch.setitem(MODELS, "e5-small", profile)
    monkeypatch.setattr(Path, "home", lambda: tmp_path)
    monkeypatch.setattr(
        embedding_model,
        "E5_SMALL_METADATA",
        {
            name: (len(body), sha(body))
            for name, body in files.items()
            if name != "model.safetensors"
        },
    )
    snapshot = Mock(return_value=str(tmp_path))
    monkeypatch.setitem(
        sys.modules,
        "huggingface_hub",
        SimpleNamespace(snapshot_download=snapshot),
    )
    assert embedding_model.cached_model(profile) == tmp_path
    assert snapshot.call_args.kwargs["local_files_only"] is True
    config = tmp_path / "config.json"
    config.write_bytes(b"xyz")
    with pytest.raises(IngestionError, match="integrity verification"):
        embedding_model.cached_model(profile)
    config.write_bytes(files["config.json"])
    (tmp_path / "extra.model").write_bytes(b"unreviewed")
    with pytest.raises(IngestionError, match="unexpected files"):
        embedding_model.cached_model(profile)


@pytest.fixture
def approved():
    key = "eu-textiles"
    item, pin = CANDIDATES[key], store.PINS[key]
    source = DataSource(
        id=uuid4(),
        code=item.source,
        name="Fictional permission contract exercise",
        kind="knowledge",
        official_url=item.official_url,
        authorization_status="verified",
        authorization_reference=POLICY,
        permission_revision=item.permission_revision,
        reviewed_on=item.reviewed_on,
        active=True,
        can_collect=True,
        can_retain=True,
        can_analyze=True,
        can_embed=True,
        retention_rule="Fixture only",
        attribution="Fictional test metadata",
        permitted_scope={"document_review_required": True},
    )
    rows = [
        {
            "chunk_id": uuid4(),
            "version_id": pin.version_id,
            "edition": item.edition,
            "official_id": item.official_id,
            "document_sha256": pin.document_sha256,
            "chunks_sha256": pin.chunks_sha256,
            "embedding_permission_revision": store.EMBEDDING_REVISION,
            "document_status": "active",
            "document_permission_status": "permitted",
            "edition_url": item.edition_url,
            "license_url": LICENSE,
        }
        for _ in range(pin.count)
    ]
    return key, source, rows


def test_only_approved_pinned_editions_pass(approved):
    key, source, rows = approved
    store.authorize_edition(source, key, rows)
    with pytest.raises(IngestionError, match="exact edition"):
        store.authorize_edition(source, key, rows[:-1])
    with pytest.raises(IngestionError, match="exact edition"):
        store.authorize_edition(source, key, [*rows[:-1], rows[0]])


@pytest.mark.parametrize(
    "update",
    [
        {"can_embed": False},
        {"active": False},
        {"can_retain": False},
        {"permission_revision": "unreviewed"},
        {"permission_expires_at": now() - timedelta(days=1)},
    ],
)
def test_registry_gate_is_fail_closed(approved, update):
    key, source, rows = approved
    with pytest.raises(IngestionError) as error:
        store.authorize_edition(source.model_copy(update=update), key, rows)
    assert error.value.code == "authorization"


@pytest.mark.parametrize(
    "patch",
    [
        {"document_status": "withdrawn"},
        {"document_status": "superseded"},
        {"document_permission_status": "restricted"},
        {"embedding_permission_revision": "older"},
        {"chunks_sha256": "1" * 64},
        {"edition_url": "https://example.test/other"},
    ],
)
def test_version_gate_is_fail_closed(approved, patch):
    key, source, rows = approved
    with pytest.raises(IngestionError, match="exact edition"):
        store.authorize_edition(source, key, [rows[0] | patch, *rows[1:]])


def test_disabled_registry_stops_cli_before_text_or_model(approved, monkeypatch):
    _, source, _ = approved
    runs = Mock()
    runs.source.return_value = source.model_copy(update={"can_embed": False})
    monkeypatch.setattr(cli.LocalRuns, "connect", lambda: runs)
    model = Mock(side_effect=AssertionError("Model must not load"))
    monkeypatch.setattr(cli, "CpuEncoder", model)
    with pytest.raises(IngestionError, match="disabled"):
        cli.execute(cli.parser().parse_args(["generate"]))
    runs.connection.execute.assert_not_called()
    model.assert_not_called()


def test_unicode_segmentation_is_lossless_deterministic_and_citable():
    encoder = FixtureEncoder()
    original = "café தமிழ் සිංහල. " * 20
    parent = Passage(
        uuid4(), uuid4(), "Fictional", "Chapter 2", original, sha(original.encode())
    )
    count, segments = segment_passage(parent, encoder)
    assert count > encoder.profile.max_tokens
    assert segments == segment_passage(parent, encoder)[1]
    assert "".join(original[item.start : item.end] for item in segments) == original
    assert [item.ordinal for item in segments] == list(range(len(segments)))
    for item in segments:
        assert item.model_input.startswith("passage: Fictional\nChapter 2\n")
        assert item.passage.chunk_id == parent.chunk_id
        assert item.passage.version_id == parent.version_id
        assert encoder.token_count(item.model_input) <= encoder.profile.max_tokens
        assert item.input_sha256 == sha(item.model_input.encode())
    with pytest.raises(IngestionError, match="hash mismatch"):
        segment_passage(replace(parent, chunk_sha256="0" * 64), encoder)


def test_query_prefix_and_token_bound():
    encoder = FixtureEncoder()
    tap = Mock(wraps=encoder.encode)
    encoder.encode = tap
    assert query_vector(SearchQuery(text="loom", language="en"), encoder) == [1.0, 0.0]
    tap.assert_called_once_with(["query: loom"])
    with pytest.raises(IngestionError, match="token limit"):
        query_vector(SearchQuery(text="loom " * 30), encoder)
    assert tap.call_count == 1


@pytest.mark.parametrize(
    "value",
    [
        [1],
        [float("nan"), 0],
        [float("inf"), 0],
        [0, 0],
        [0.5, 0.5],
        [True, 0],
        [10**400, 0],
    ],
)
def test_invalid_vectors_are_rejected(value):
    with pytest.raises(IngestionError):
        validate_vector(value, 2)


@pytest.mark.parametrize("top_k", [0, 21, True, "5"])
def test_search_bounds(top_k):
    with pytest.raises(ValidationError):
        SearchQuery(text="a query", top_k=top_k)


def test_typed_search_preserves_citations_and_validates_profile():
    encoder = FixtureEncoder()
    connection = Mock()
    response = {
        "chunk_id": uuid4(),
        "version_id": uuid4(),
        "document_id": uuid4(),
        "edition": "fixture-edition",
        "title": "Fictional example",
        "passage": "Test only",
        "section": "Chapter 2",
        "page_number": None,
        "source_url": "https://example.test/edition",
        "language": "en",
        "jurisdiction": "EU",
        "issuing_authority": "Fictional test",
        "attribution": "Fixture",
        "license_url": "https://example.test/license",
        "permission_revision": "test",
        "model_revision": encoder.profile.revision,
        "input_version": INPUT_VERSION,
        "input_sha256": "0" * 64,
        "segment": 0,
        "cosine_similarity": 0.9,
    }
    connection.execute.return_value.fetchall.return_value = [response]
    search = KnowledgeSearch(encoder, store.PgSearch(connection))
    query = SearchQuery(text="loom", jurisdiction="EU", top_k=3)
    [hit] = search.search(query)
    assert (
        hit.section == response["section"] and hit.version_id == response["version_id"]
    )
    _, parameters = connection.execute.call_args.args
    assert parameters == (
        encoder.profile.repository,
        encoder.profile.revision,
        INPUT_VERSION,
        "[1.0,0.0]",
        3,
        "EU",
    )
    response["model_revision"] = "other"
    with pytest.raises(IngestionError, match="incompatible"):
        search.search(query)


def test_content_addressed_artifact_round_trip_and_profile_guard(tmp_path, monkeypatch):
    encoder = FixtureEncoder()
    rows, _ = cli.fictional()
    monkeypatch.setattr(store, "authorized_rows", lambda runs: rows)
    monkeypatch.setattr(
        store, "artifact_path", lambda digest: tmp_path / f"{digest}.json"
    )
    artifact = store.generate(Mock(), encoder, rows)
    digest = artifact["artifact_sha256"]
    result = store.read_artifact(digest, rows, encoder)
    assert len(result["vectors"]) == artifact["vector_count"]
    assert artifact["vector_count"] > len(rows)
    assert artifact["split_parent_count"] == artifact["over_limit_count"]
    assert artifact["max_final_tokens"] <= encoder.profile.max_tokens
    assert "loom" not in (tmp_path / f"{digest}.json").read_text()
    encoder.profile = replace(encoder.profile, revision="a" * 40)
    with pytest.raises(IngestionError, match="metadata"):
        store.read_artifact(digest, rows, encoder)
    (tmp_path / f"{digest}.json").write_bytes(b"{}")
    with pytest.raises(IngestionError, match="SHA-256"):
        store.read_artifact(digest, rows, encoder)


def test_generation_rechecks_authorization_before_persisting(monkeypatch):
    rows, _ = cli.fictional()
    monkeypatch.setattr(store, "authorized_rows", lambda runs: rows[:-1])
    persist = Mock()
    monkeypatch.setattr(store.ArtifactStore, "write_once", persist)
    with pytest.raises(IngestionError, match="changed during generation"):
        store.generate(Mock(), FixtureEncoder(), rows)
    persist.assert_not_called()


def test_loader_uses_rollback_transaction_for_failed_replay(monkeypatch):
    rows, _ = cli.fictional()
    monkeypatch.setattr(store, "authorized_rows", lambda runs: rows)
    monkeypatch.setattr(store, "read_artifact", lambda *args: {"vectors": []})
    runs = MagicMock()
    runs.connection.execute.return_value.fetchone.return_value = None
    with pytest.raises(IngestionError, match="saved model profile"):
        store.load(runs, FixtureEncoder(), rows, "0" * 64, replay=True)
    runs.connection.transaction.assert_called_once_with(force_rollback=True)
    assert not any(
        "INSERT" in call.args[0] for call in runs.connection.execute.call_args_list
    )


def test_metrics_use_passage_judgments_and_language_groups():
    result = metrics([("wrong", 0.9), ("p1", 0.7), ("p1", 0.4)], {"p1", "p2"})
    assert result == {"recall@1": 0, "recall@3": 0.5, "recall@5": 0.5, "mrr@5": 0.5}
    rows, dataset = cli.fictional()
    ids = {row["locator"] for row in rows}
    lexical = LexicalIndex([(row["locator"], row["text_content"]) for row in rows])
    report = evaluate(
        dataset, "held-out", ids, lambda *_: ([("dye-residue", 0.8)], 1, 2), lexical
    )
    assert report["overall"]["queries"] == 9
    assert report["overall"]["semantic_hits"] == {"hit@1": 3, "hit@3": 3, "hit@5": 3}
    assert all(summary["answerable"] == 2 for summary in report["by_language"].values())
    assert len(report["out_of_corpus_ranks"]) == 3
    with pytest.raises(IngestionError, match="missing corpus locators"):
        evaluate(dataset, "held-out", set(), Mock(), lexical)
    assert {"தமிழ்", "සිංහල"} <= tokenize("தமிழ், සිංහල")


def test_official_evaluation_fixture_has_grouped_provisional_translations():
    dataset = Evaluation.model_validate_json(
        (cli.FIXTURES / "eur_lex_retrieval_judgments.json").read_bytes()
    )
    assert len(dataset.needs) == 16
    assert sum(need.out_of_corpus for need in dataset.needs) == 4
    assert dataset.translation_review == "draft-not-native-reviewed"
