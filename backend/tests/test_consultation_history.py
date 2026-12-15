from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from time import perf_counter
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import UUID, uuid4

import httpx
import pytest

from app.api.routes import export_consultant as query_route
from app.core.config import Settings
from app.main import create_app
from app.modules import consultation_history as history
from app.modules.export_article1 import CHUNK, CLAIMS, DIGEST, EDITION
from app.modules.export_retrieval import RETRIEVAL_SECONDS
from app.modules.knowledge_catalog import CANDIDATES
from app.schemas.export_response import (
    Article1Claim,
    Article1Response,
    PredefinedResponse,
    ResponseRetrieval,
)

pytestmark = pytest.mark.anyio
HISTORY_PATH = "/me/export-consultant/history"
OWNER = uuid4()


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
def source():
    return SimpleNamespace(
        version_id=uuid4(),
        chunk_id=CHUNK,
        edition=EDITION,
        content_sha256=DIGEST,
        permission_revision="step-7.1",
        title="Regulation (EU) No 1007/2011",
        edition_url=CANDIDATES["eu-textiles"].edition_url,
    )


def generated(source):
    return Article1Response(
        request_id=uuid4(),
        language="ta",
        retrieval=ResponseRetrieval(mode="lexical"),
        claims=(Article1Claim(text=CLAIMS["ta"][0]),),
        citations=(history.citation(source),),
    )


def predefined():
    return PredefinedResponse(
        request_id=uuid4(),
        status="insufficient_evidence",
        language="si",
        target_jurisdiction="EU",
        retrieval=ResponseRetrieval(mode="lexical"),
        message_code="INSUFFICIENT_EVIDENCE",
    )


async def test_history_admits_before_opening_the_database():
    app = create_app(Settings(_env_file=None, local_auth=True))
    app.state.get_profile_pool = AsyncMock(
        side_effect=AssertionError("database opened")
    )
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        for method, path in (
            ("GET", HISTORY_PATH),
            ("GET", f"{HISTORY_PATH}/{uuid4()}"),
            ("DELETE", f"{HISTORY_PATH}/{uuid4()}"),
        ):
            response = await client.request(method, path)
            assert response.status_code == 401
            assert response.headers["cache-control"] == "private, no-store"
    app.state.get_profile_pool.assert_not_awaited()


async def test_query_saves_only_server_results_after_explicit_opt_in(monkeypatch):
    result = predefined()
    worker = AsyncMock(return_value=result)
    save = AsyncMock(return_value="saved")
    monkeypatch.setattr(query_route, "admitted_identity", AsyncMock(return_value=OWNER))
    monkeypatch.setattr(query_route, "consult", worker)
    monkeypatch.setattr(history, "save", save)
    app = create_app(Settings(_env_file=None))
    app.state.get_profile_pool = AsyncMock()
    opt_in = str(uuid4())
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        response = await client.post(
            query_route.QUERY_PATH, json={"question": "Fixture question?"}
        )
        assert response.status_code == 200
        assert "X-Consultation-History" not in response.headers
        save.assert_not_awaited()

        for field, value in (
            ("claims", ["fabricated answer"]),
            ("citations", ["https://example.test/forged"]),
        ):
            response = await client.post(
                query_route.QUERY_PATH,
                json={
                    "question": "Fixture question?",
                    "history_save_id": opt_in,
                    field: value,
                },
            )
            assert response.status_code == 422
        save.assert_not_awaited()
        assert worker.await_count == 1

        response = await client.post(
            query_route.QUERY_PATH,
            json={"question": "Fixture question?", "history_save_id": opt_in},
        )
        assert response.status_code == 200
        assert response.headers["X-Consultation-History"] == "saved"
        assert response.json() == result.model_dump(mode="json")
        assert save.await_args.args[1:] == (
            OWNER,
            UUID(opt_in),
            result,
        )


@pytest.mark.parametrize(
    "enabled,withdrawn,forged",
    [(False, False, False), (True, True, False), (True, False, True)],
)
async def test_ineligible_article_never_opens_a_write_transaction(
    source, monkeypatch, enabled, withdrawn, forged
):
    result = generated(source)
    if forged:
        bad = result.citations[0].model_copy(
            update={"url": "https://example.test/forged"}
        )
        result = result.model_copy(update={"citations": (bad,)})
    monkeypatch.setattr(
        history, "current_source", AsyncMock(return_value=None if withdrawn else source)
    )
    pool = AsyncMock(side_effect=AssertionError("unauthorized history write"))
    assert (
        await history.save(
            pool,
            OWNER,
            uuid4(),
            result,
            assessment=None,
            article1_enabled=enabled,
            deadline=perf_counter() + 1,
        )
        == "not_eligible"
    )
    pool.assert_not_awaited()


async def test_permitted_article_persists_only_the_variant_and_provenance(
    source, monkeypatch
):
    connection = SimpleNamespace(execute=AsyncMock())

    @asynccontextmanager
    async def transaction(pool, owner):
        assert owner == OWNER
        yield connection

    monkeypatch.setattr(history, "profile_transaction", transaction)
    monkeypatch.setattr(history, "current_source", AsyncMock(return_value=source))
    result = generated(source)
    assert (
        await history.save(
            AsyncMock(),
            OWNER,
            uuid4(),
            result,
            assessment=None,
            article1_enabled=True,
            deadline=perf_counter() + 1,
        )
        == "saved"
    )
    insert = connection.execute.await_args
    assert "ON CONFLICT (owner_profile_id, save_id) DO NOTHING" in insert.args[0]
    fields = insert.args[1]
    assert fields[5].obj == {
        "variant": 0,
        "claim_digest": history.sha(CLAIMS["ta"][0].encode()),
    }
    assert fields[6:] == history.source_pin(source)
    assert source.edition_url not in str(fields)


@pytest.mark.parametrize(
    "state", ["active", "revoked", "withdrawn", "different_digest", "different_claim"]
)
async def test_history_detail_only_releases_current_exact_claim(
    source, monkeypatch, state
):
    result = generated(source)
    now = datetime.now(timezone.utc)
    row = {
        "id": result.request_id,
        "language": "ta",
        "status": "answered",
        "created_at": now,
        "expires_at": now + timedelta(days=30),
        "display": {
            "variant": 0,
            "claim_digest": history.sha(CLAIMS["ta"][0].encode()),
        },
        **dict(zip(history.SOURCE_FIELDS, history.source_pin(source), strict=True)),
    }
    if state == "different_digest":
        row["evidence_digest"] = "f" * 64
    if state == "different_claim":
        row["display"]["claim_digest"] = "f" * 64
    proof = object()
    reader = SimpleNamespace(assess=AsyncMock(return_value=proof))
    monkeypatch.setattr(
        history,
        "approved_parent",
        lambda decision: source if decision is proof and state != "withdrawn" else None,
    )
    started = perf_counter()
    detail = await history.present(
        row, assessment=reader, article1_enabled=state != "revoked"
    )
    assert detail.item.language == "ta"
    assert detail.response == (result if state == "active" else None)
    if state == "active":
        query, product, deadline, _ = reader.assess.await_args.args
        assert query.response_language == "ta" and product is None
        assert deadline - started > RETRIEVAL_SECONDS
