import asyncio
import hashlib
import sys
from contextlib import asynccontextmanager
from dataclasses import replace
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import UUID

import httpx
import pytest
from pydantic import ValidationError

from app.api.routes import products
from app.core.config import Settings
from app.main import create_app
from app.modules.products import embeddings, hybrid_vision, local_vision, service
from app.modules.products.analysis import AnalysisProcessingError
from app.modules.products.preprocessing import ImageSnapshot, prepare_image
from app.schemas.product_embeddings import (
    EmbeddingReference,
    EmbeddingSet,
    EmbeddingStatus,
)
from scripts.evaluate_local_vision import fixture
from scripts.product_clip_protocol import CPU_PROVIDER

BUSINESS, PRODUCT, IMAGE, ANALYSIS = (UUID(int=i) for i in range(1, 5))
URL = f"/me/products/{PRODUCT}/ai-embeddings"
REQUEST = {"analysis_id": str(ANALYSIS), "expected_revision": 3}
VECTOR = [1.0] + [0.0] * 511


@pytest.mark.parametrize(
    "category,craft", [("woodcraft", "wood_carving"), ("accessory", "jewellery_making")]
)
def test_nontextile_product_cannot_source_textile_embeddings(
    monkeypatch, category, craft
):
    monkeypatch.setattr(
        service,
        "owned_product",
        AsyncMock(
            return_value={
                "status": "draft",
                "revision": 3,
                "category": category,
                "craft_type": craft,
            }
        ),
    )
    find = AsyncMock()
    monkeypatch.setattr(embeddings.analysis, "find", find)
    with pytest.raises(service.ProductError) as caught:
        asyncio.run(embeddings.source_for(None, BUSINESS, PRODUCT, ANALYSIS, 3))
    assert caught.value.status == 422
    assert caught.value.error[0] == "ANALYSIS_OUTSIDE_PILOT"
    find.assert_not_awaited()


def pair(**updates):
    return hybrid_vision.WorkerEmbeddings.model_validate(
        {"profile_id": embeddings.PROFILE.id, "visual": VECTOR, "text": VECTOR}
        | updates
    )


@pytest.mark.parametrize(
    "changes",
    [
        {"visual": VECTOR[:-1]},
        {"text": [0.0] * 512},
        {"text": [float("nan"), *VECTOR[1:]]},
        {"text": [float("inf"), *VECTOR[1:]]},
        {"profile_id": "foreign"},
        {"visual": [0.9, *VECTOR[1:]]},
    ],
)
def test_vector_contract(changes):
    with pytest.raises(ValidationError):
        pair(**changes)


def test_canonical_text_uses_confirmed_allowlist_in_stable_order():
    def confirmed(value):
        return {"basis": "human_confirmed", "value": value}

    values = {
        "colours": confirmed(["yellow", "blue"]),
        "category": confirmed("accessory"),
        "visual_description": confirmed("private@example.test"),
        "cost": confirmed("100"),
    }
    assert (
        embeddings.canonical_text(values)
        == "textile product; category: accessory; colours: blue, yellow"
    )
    assert embeddings.canonical_text(
        dict(reversed(tuple(values.items())))
    ) == embeddings.canonical_text(values)
    with pytest.raises(service.ProductError, match="EMBEDDING_TEXT_UNAVAILABLE"):
        embeddings.canonical_text({"colours": {"value": ["blue"]}})


@pytest.mark.parametrize(
    "product_revision,confirmed_revision,expected_status,expected_code",
    [
        (3, 3, 503, "EMBEDDING_UNAVAILABLE"),
        (3, 2, 409, "ANALYSIS_STALE"),
        (4, 3, 409, "PRODUCT_VERSION_CONFLICT"),
    ],
)
def test_cpu_analysis_cannot_source_a_legacy_vector_pair(
    monkeypatch, product_revision, confirmed_revision, expected_status, expected_code
):
    monkeypatch.setattr(
        service,
        "owned_product",
        AsyncMock(
            return_value={
                "status": "draft",
                "revision": product_revision,
                "category": "accessory",
                "craft_type": "batik",
            }
        ),
    )
    monkeypatch.setattr(
        embeddings.analysis,
        "find",
        AsyncMock(
            return_value={
                "state": "succeeded",
                "confirmed_at": datetime.now(timezone.utc),
                "confirmed_revision": confirmed_revision,
                "image_id": IMAGE,
                "model": {
                    "provider": CPU_PROVIDER,
                    "model_id": embeddings.PROFILE.model_id,
                    "model_revision": embeddings.PROFILE.model_revision,
                    "image_preparation": {
                        "processor_profile": embeddings.PROFILE.preprocessing_version
                    },
                },
            }
        ),
    )
    monkeypatch.setattr(
        embeddings.analysis, "image", AsyncMock(return_value={"state": "ready"})
    )
    with pytest.raises(service.ProductError, match=expected_code) as error:
        asyncio.run(embeddings.source_for(object(), BUSINESS, PRODUCT, ANALYSIS, 3))
    assert error.value.status == expected_status


@pytest.fixture
def flow(monkeypatch):
    raw = fixture("scarf")
    snapshot = ImageSnapshot(
        BUSINESS, PRODUCT, 3, IMAGE, 512, 512, len(raw), hashlib.sha256(raw).digest()
    )
    prepared = prepare_image(raw, snapshot, profile="laion-vit-b32")
    source = embeddings.Source(
        ANALYSIS,
        snapshot,
        "fixture.webp",
        prepared.prepared_sha256,
        "textile product; colours: blue",
    )
    ref = EmbeddingReference(id=UUID(int=9), created_at=datetime.now(timezone.utc))
    result = EmbeddingSet(
        product_id=PRODUCT,
        product_revision=3,
        analysis_id=ANALYSIS,
        image_id=IMAGE,
        profile=embeddings.PROFILE,
        visual=ref,
        text=ref,
    )
    scope_locks = []

    @asynccontextmanager
    async def scoped(_request, *, lock=False):
        scope_locks.append(lock)
        yield object(), BUSINESS

    owner = AsyncMock(return_value=UUID(int=10))
    monkeypatch.setattr(products, "admitted_identity", owner)
    monkeypatch.setattr(products, "scoped", scoped)
    monkeypatch.setattr(
        products, "storage", lambda _: SimpleNamespace(download=download)
    )
    download = AsyncMock(return_value=raw)
    monkeypatch.setattr(
        embeddings, "source_for", source_for := AsyncMock(return_value=source)
    )
    monkeypatch.setattr(
        embeddings, "existing", previous := AsyncMock(return_value=None)
    )
    monkeypatch.setattr(
        embeddings, "persist", persist := AsyncMock(return_value=result)
    )
    monkeypatch.setattr(
        embeddings,
        "status",
        AsyncMock(return_value=EmbeddingStatus(status="missing", product_revision=3)),
    )
    app = create_app(Settings(local_vision_enabled=False))
    encode = AsyncMock(return_value=pair())
    app.state.product_embedding_encoder = SimpleNamespace(embed=encode)
    return SimpleNamespace(
        app=app,
        source=source,
        source_for=source_for,
        previous=previous,
        persist=persist,
        encode=encode,
        download=download,
        result=result,
        owner=owner,
        scope_locks=scope_locks,
    )


def test_refresh_and_replay_preserve_pair_and_return_metadata_only(flow):
    async def run():
        async with (
            flow.app.router.lifespan_context(flow.app),
            httpx.AsyncClient(
                transport=httpx.ASGITransport(app=flow.app), base_url="http://test"
            ) as client,
        ):
            assert (await client.get(URL)).json()["status"] == "missing"
            created = await client.post(URL, json=REQUEST)
            assert created.status_code == 201
            assert set(created.json()["visual"]) == {"id", "created_at"}
            flow.previous.return_value = flow.result
            reused = await client.post(URL, json=REQUEST)
            assert reused.status_code == 200 and reused.json() == created.json()
            flow.encode.assert_awaited_once()
            flow.persist.assert_awaited_once()
            assert flow.encode.call_args.args[1] == flow.source.text
            assert flow.scope_locks == [True, False, True, False]

    asyncio.run(run())


@pytest.mark.parametrize(
    "mode,status_code",
    [
        ("disabled", 503),
        ("cross-owner", 404),
        ("stale", 409),
        ("resource", 503),
        ("timeout", 503),
    ],
)
def test_rejection_never_persists_embeddings(flow, mode, status_code):
    if mode == "disabled":
        del flow.app.state.product_embedding_encoder
    elif mode == "cross-owner":
        flow.source_for.side_effect = service.missing()
    elif mode == "stale":
        flow.source_for.side_effect = [
            flow.source,
            replace(flow.source, visual_hash=b"changed"),
        ]
    else:
        flow.encode.side_effect = (
            AnalysisProcessingError("PROVIDER_UNAVAILABLE")
            if mode == "resource"
            else TimeoutError()
        )

    async def run():
        async with (
            flow.app.router.lifespan_context(flow.app),
            httpx.AsyncClient(
                transport=httpx.ASGITransport(app=flow.app), base_url="http://test"
            ) as client,
        ):
            assert (await client.post(URL, json=REQUEST)).status_code == status_code
            flow.persist.assert_not_called()
            if mode in {"disabled", "cross-owner"}:
                flow.download.assert_not_called()

    asyncio.run(run())


def test_concurrent_refresh_does_not_start_another_worker(flow):
    async def run():
        entered, release = asyncio.Event(), asyncio.Event()

        async def encode(*_args):
            entered.set()
            await release.wait()
            return pair()

        flow.encode.side_effect = encode
        async with (
            flow.app.router.lifespan_context(flow.app),
            httpx.AsyncClient(
                transport=httpx.ASGITransport(app=flow.app), base_url="http://test"
            ) as client,
        ):
            first = asyncio.create_task(client.post(URL, json=REQUEST))
            await asyncio.wait_for(entered.wait(), timeout=2)
            second = await client.post(URL, json=REQUEST)
            release.set()
            assert second.status_code == 409 and second.headers["retry-after"] == "2"
            assert (await first).status_code == 201
            flow.persist.assert_awaited_once()

    asyncio.run(run())


def test_embedding_ipc_reuses_bounded_worker_response(tmp_path):
    worker = tmp_path / "worker.py"
    command = [sys.executable, "-I", str(worker)]
    worker.write_text(
        "import sys\nsys.stdout.buffer.write(b'x' * 8192)", encoding="utf-8"
    )
    with pytest.raises(AnalysisProcessingError, match="MODEL_OUTPUT_INVALID"):
        asyncio.run(local_vision.run_worker(command, b"", 3))
    assert (
        len(asyncio.run(local_vision.run_worker(command, b"", 3, response_limit=32768)))
        == 8192
    )
