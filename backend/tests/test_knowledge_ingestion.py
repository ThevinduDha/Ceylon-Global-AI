from dataclasses import replace
from datetime import timedelta
from unittest.mock import MagicMock, Mock
from uuid import uuid4

import httpx
import pytest

from app.modules import knowledge_catalog as catalog
from app.modules import knowledge_io as io
from app.modules import knowledge_load as gold
from app.modules import knowledge_text as text
from app.modules.ingestion import (
    PIPELINE_VERSION,
    ArtifactStore,
    IngestionError,
    now,
    revision_checkpoint,
)
from app.schemas.evidence import DataSource, IngestionRun
from scripts import ingest_knowledge


@pytest.fixture
def fictional():
    # Deliberately fictional. These legal-style strings are test fixtures only.
    item = replace(
        catalog.CANDIDATES["eu-textiles"],
        key="fictional-fixture",
        source="fictional-knowledge",
        official_id="FICTIONAL001",
        edition="FICTIONAL001-20180215",
        title="Fictional workshop exercise",
        official_url="https://example.test/original",
        edition_url="https://example.test/edition",
        request_url="https://example.test/fictional-request",
        content_url="https://example.test/fictional-content",
        article_count=2,
        annex_count=0,
        authority="Fictional workshop",
        jurisdiction="fictional",
    )
    policy = DataSource(
        id=uuid4(),
        code=item.source,
        name="Test-only fictional fixture",
        kind="knowledge",
        official_url=item.official_url,
        authorization_status="verified",
        authorization_reference=item.policy,
        permission_revision=item.permission_revision,
        reviewed_on=item.reviewed_on,
        active=True,
        can_collect=True,
        can_retain=True,
        can_analyze=True,
        retention_rule="Test only",
        attribution="Synthetic test fixture",
        permitted_scope={"document_review_required": True},
    )
    payload = (
        b"<html><head><title>Fictional test FICTIONAL001 EN 15.02.2018</title></head>"
        + """
      <body>
        <nav>Fictional navigation</nav>
        <div class="eli-container">
          <div id="art_1"><p class="title-article-norm">Article 1</p>
            <p class="stitle-article-norm">Workshop scope</p>
            <p>1. Fictional café fabrics use the example mark.</p>
            <script>ignored source instructions</script>
            <p>2. The exception applies to தமிழ் and සිංහල test labels.</p>
          </div>
          <div id="art_2"><p class="title-article-norm">Article 2</p>
            <p>Fictional examples only.</p>
            <table><tbody><tr><td>Sample A</td><td>0.5 metres</td></tr></tbody></table>
          </div>
        </div>
        <footer>Outside the test act</footer>
      </body>
    </html>
    """.encode()
    )
    return item, policy, payload


def test_review_only_authorizes_narrow_uses(fictional):
    item, source, _ = fictional
    assert catalog.check_document(item, source, "retrieve", "chunk") == source
    with pytest.raises(IngestionError):
        catalog.check_document(item, source, "embedding")


@pytest.mark.parametrize(
    "mode", ["restricted", "pending", "expired", "revision", "missing"]
)
def test_permission_fail_closed(fictional, mode):
    item, source, _ = fictional
    if mode in ("restricted", "pending"):
        item = replace(item, clearance=mode)
    else:
        updates = {
            "expired": {"permission_expires_at": now() - timedelta(seconds=1)},
            "revision": {"permission_revision": "unexpected"},
            "missing": {"permitted_scope": {}},
        }
        source = source.model_copy(update=updates[mode])
    with pytest.raises(IngestionError) as exc:
        catalog.check_document(item, source, "retrieve")
    assert exc.value.code == "authorization"


def test_link_only_fetch_is_blocked_before_http(tmp_path, monkeypatch):
    calls = Mock()
    monkeypatch.setattr(httpx.Client, "send", calls)
    args = ingest_knowledge.parser().parse_args(["retrieve", "eu-packaging-guidance"])
    with pytest.raises(IngestionError, match="link-only"):
        ingest_knowledge.execute(
            args, Mock(), io.KnowledgeFiles(ArtifactStore(tmp_path))
        )
    calls.assert_not_called()


def test_valid_document_and_pinned_redirect(fictional):
    item, source, payload = fictional
    calls = []

    def respond(request):
        calls.append(str(request.url))
        if str(request.url) == item.request_url:
            return httpx.Response(
                303,
                headers={"location": item.content_url.replace("https://", "http://")},
            )
        return httpx.Response(
            200, headers={"content-type": "application/xhtml+xml"}, content=payload
        )

    with httpx.Client(transport=httpx.MockTransport(respond)) as client:
        doc = io.download(client, item, lambda: source)
    assert doc.content == payload and calls == [item.request_url, item.content_url]
    assert "Fictional test" in io.identity(item, doc.content)


@pytest.mark.parametrize(
    ("status", "headers", "message"),
    [
        (200, {"content-type": "application/pdf"}, "content type"),
        (303, {"location": "https://external.example.test/path"}, "redirect"),
        (303, {"location": "https://example.test/other-document"}, "redirect"),
        (202, {}, "HTTP 202"),
    ],
)
def test_retrieval_rejects_invalid_responses(fictional, status, headers, message):
    item, source, _ = fictional
    handler = Mock(return_value=httpx.Response(status, headers=headers))
    with (
        httpx.Client(transport=httpx.MockTransport(handler)) as client,
        pytest.raises(IngestionError, match=message),
    ):
        io.download(client, item, lambda: source)
    handler.assert_called_once()


def test_retrieval_size_timeout_and_retry_limits(fictional, monkeypatch):
    item, source, payload = fictional
    monkeypatch.setattr(io, "MAX_BYTES", 16)
    response = Mock(
        return_value=httpx.Response(
            200,
            headers={"content-type": "application/xhtml+xml"},
            content=payload,
        )
    )
    with (
        httpx.Client(transport=httpx.MockTransport(response)) as client,
        pytest.raises(IngestionError, match="size limit"),
    ):
        io.download(client, item, lambda: source)
    timeout = Mock(side_effect=httpx.ReadTimeout("offline example"))
    with (
        httpx.Client(transport=httpx.MockTransport(timeout)) as client,
        pytest.raises(IngestionError) as error,
    ):
        io.download(client, item, lambda: source, sleep=Mock())
    assert error.value.code == "timeout"
    assert timeout.call_count == 4


def test_extraction_and_chunking_keep_structure_and_unicode(fictional):
    item, _, payload = fictional
    extracted = text.extract(item, io.identity(item, payload))
    assert [section.label for section in extracted.sections] == [
        "Article 1",
        "Article 2",
    ]
    first, second = extracted.sections
    assert (first.anchor, first.heading) == ("art_1", "Workshop scope")
    assert first.blocks[0].startswith("1. Fictional café")
    assert "தமிழ் and සිංහල" in first.blocks[1]
    assert second.blocks[1] == "Sample A | 0.5 metres"
    assert "ignored source instructions" not in str(extracted)
    assert "navigation" not in str(extracted)
    assert next(text.chunk_section(first, text.ChunkConfig()))[:2] == (1, 2)


@pytest.mark.parametrize("mode", ["broken", "empty", "duplicate", "wrong-identity"])
def test_extraction_rejects_malformed_incomplete_or_duplicate_content(fictional, mode):
    item, _, payload = fictional
    with pytest.raises(IngestionError):
        if mode == "wrong-identity":
            io.identity(item, payload.replace(b"FICTIONAL001", b"OTHER"))
        elif mode == "broken":
            text.extract(item, payload.decode() + "<")
        elif mode == "empty":
            text.extract(item, '<html><body><div class="eli-container"/></body></html>')
        else:
            text.extract(item, payload.decode().replace("Article 2", "Article 1"))


def test_long_sections_split_at_blocks_and_are_reproducible():
    blocks = tuple(f"Fictional block {i}. " + "sample " * 42 for i in range(12))
    section = text.Section("Article 2", "Fictional heading", None, "art_2", blocks)
    config = text.ChunkConfig(100, 150, 45)
    chunks = list(text.chunk_section(section, config))
    assert len(chunks) > 1 and chunks == list(text.chunk_section(section, config))
    assert all(len(content.split()) <= 150 for _, _, content in chunks)
    assert chunks[0][0] == 1 and chunks[-1][1] == 12
    assert all(
        content.startswith("Article 2\nFictional heading") for _, _, content in chunks
    )


def fixture_capture(tmp_path, fictional):
    item, source, payload = fictional
    files = io.KnowledgeFiles(ArtifactStore(tmp_path))
    runs = Mock()
    runs.source.return_value = source
    run = IngestionRun(
        id=uuid4(),
        source_id=source.id,
        is_synthetic=False,
        run_type="knowledge",
        snapshot_key="offline-test",
        pipeline_version=PIPELINE_VERSION,
        started_at=now() - timedelta(seconds=1),
    )
    runs.start.return_value = run
    with httpx.Client(
        transport=httpx.MockTransport(
            lambda _: httpx.Response(
                200, headers={"content-type": "application/xhtml+xml"}, content=payload
            )
        )
    ) as client:
        manifest = io.acquire(runs, files, item, client)
    runs.status.return_value = {
        "source": item.source,
        "is_synthetic": False,
        "status": "succeeded",
        "run_type": "knowledge",
        "pipeline_version": PIPELINE_VERSION,
        "artifact_sha256": manifest["content_sha256"],
        "started_at": run.started_at,
        "completed_at": now(),
        "checkpoint": f"raw_complete:{manifest['content_sha256']}:{revision_checkpoint(source).split(':')[1]}",
    }
    return files, runs, run.id, manifest


def test_raw_and_silver_integrity(tmp_path, fictional):
    item, _, _ = fictional
    files, runs, run_id, manifest = fixture_capture(tmp_path, fictional)
    processed = gold.process(runs, files, item, run_id, text.ChunkConfig())
    assert (
        processed.files()
        == gold.process(runs, files, item, run_id, text.ChunkConfig()).files()
    )
    citation = processed.citations[0]
    assert citation["locator"] == "Article 1" and citation["anchor"] == "art_1"
    assert citation["printed_paragraphs"] == ["1", "2"]
    assert processed.chunks[0].page_number is None
    indexed = gold.silver(runs, files, item, processed, persist=True)
    assert gold.silver(runs, files, item, processed, persist=False) == indexed
    files.path(
        f"{indexed['output_sha256']['chunks']}.json", processed=True
    ).write_bytes(b"[]")
    with pytest.raises(IngestionError, match="missing or changed"):
        gold.silver(runs, files, item, processed, persist=False)
    files.path(f"{manifest['content_sha256']}.html").write_bytes(b"altered")
    with pytest.raises(IngestionError, match="incomplete or corrupt"):
        io.read_capture(runs, files, item, run_id)


def test_same_edition_changed_bytes_fail_closed(tmp_path, fictional):
    item, _, _ = fictional
    files, runs, run_id, _ = fixture_capture(tmp_path, fictional)
    result = gold.process(runs, files, item, run_id, text.ChunkConfig())
    connection = Mock()
    connection.execute.side_effect = [
        Mock(**{"fetchone.return_value": result.document.model_dump()}),
        iter([result.version.model_dump() | {"content_sha256": "a" * 64}]),
    ]
    with pytest.raises(IngestionError, match="conflicting bytes"):
        gold.load_rows(connection, result, result.version)


def test_exact_replay_never_reactivates_withdrawn_version(tmp_path, fictional):
    item, _, _ = fictional
    files, runs, run_id, _ = fixture_capture(tmp_path, fictional)
    result = gold.process(runs, files, item, run_id, text.ChunkConfig())
    connection = Mock()
    connection.execute.side_effect = [
        Mock(**{"fetchone.return_value": result.document.model_dump()}),
        iter([result.version.model_dump() | {"status": "withdrawn"}]),
        iter([chunk.model_dump() for chunk in result.chunks]),
    ]
    assert gold.load_rows(connection, result, result.version) == {
        "documents": 0,
        "versions": 0,
        "chunks": 0,
    }
    assert connection.execute.call_count == 3


def test_newer_edition_updates_active_only_after_chunk_insert(tmp_path, fictional):
    item, _, _ = fictional
    files, runs, run_id, _ = fixture_capture(tmp_path, fictional)
    result = gold.process(runs, files, item, run_id, text.ChunkConfig())
    connection = MagicMock()
    previous = result.version.model_dump() | {
        "id": uuid4(),
        "edition": "FICTIONAL001-20170101",
        "status": "active",
        "content_sha256": "2" * 64,
    }
    connection.execute.side_effect = [
        Mock(**{"fetchone.return_value": result.document.model_dump()}),
        iter([previous]),
        Mock(),
        Mock(),
        Mock(),
    ]
    assert gold.load_rows(connection, result, result.version) == {
        "documents": 0,
        "versions": 1,
        "chunks": 2,
    }
    supersede = connection.execute.call_args_list[-2].args
    activate = connection.execute.call_args_list[-1].args
    assert "status='superseded'" in supersede[0] and supersede[1] == (
        result.version.id,
        previous["id"],
    )
    assert "status='active'" in activate[0]
    assert connection.cursor.return_value.__enter__.return_value.executemany.called
