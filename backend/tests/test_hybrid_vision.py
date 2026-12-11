import asyncio
import hashlib
import json
import sys
from dataclasses import replace
from pathlib import Path
from uuid import UUID

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.modules.products import hybrid_vision as vision
from app.modules.products.analysis import AnalysisProcessingError
from app.modules.products.preprocessing import (
    ImageSnapshot,
    prepare_hybrid_image,
    prepare_image,
)
from app.schemas.product_ai import REVIEW_VALUES
from scripts.evaluate_local_vision import fixture
from scripts.product_clip_labels import CATEGORIES, PATTERNS, VERSION


def answer(category="textile_fabric", pattern="Solid"):
    return {
        "prompt_version": VERSION,
        "dimension": 512,
        "text_count": vision.TEXT_COUNT,
        "scores": dict.fromkeys(CATEGORIES | PATTERNS, 0.2)
        | {category: 0.3, pattern: 0.3},
    }


@pytest.fixture
def prepared():
    data = fixture("plain-fabric")
    snapshot = ImageSnapshot(
        UUID(int=1), UUID(int=2), 1, UUID(int=3), 512, 512, len(data), None
    )
    result = prepare_hybrid_image(data, snapshot)
    assert result.data == prepare_image(data, snapshot).data
    assert result.clip == prepare_image(data, snapshot, profile="laion-vit-b32")
    return result


@pytest.fixture
def runtime(tmp_path, monkeypatch):
    model = tmp_path / vision.MODEL_REVISION
    model.mkdir()
    contents = b"fictional checkpoint"
    artifact = model / "model.safetensors"
    artifact.write_bytes(contents)
    monkeypatch.setattr(
        vision,
        "ARTIFACTS",
        {artifact.name: (len(contents), hashlib.sha256(contents).hexdigest())},
    )
    worker = tmp_path / "worker.py"
    worker.write_text(
        "import sys\nassert len(sys.stdin.buffer.read()) == 224*224*3\n"
        + f"print({json.dumps(answer())!r})\n",
        encoding="utf-8",
    )
    monkeypatch.setattr(vision, "WORKER", worker)
    return vision.HybridVision(Path(sys.executable), model), worker, artifact


def test_enabled_startup_uses_only_the_hybrid_provider(runtime, tmp_path):
    live, _, artifact = runtime
    interpreter = tmp_path / "python.exe"
    interpreter.touch(mode=0o700)
    settings = Settings(
        local_vision_enabled=True,
        local_auth=True,
        local_vision_python=interpreter,
        local_vision_model_dir=live.model_dir,
    )
    with TestClient(create_app(settings)) as client:
        assert (
            client.app.state.product_analyzer.model.provider == "local-openclip-hybrid"
        )
        assert client.app.state.product_analyzer.notice_version == "local-hybrid-v1"
        paths = client.get("/openapi.json").json()["paths"]
        assert len(paths) == 28
        assert set(paths["/me/export-consultant/query"]) == {"post"}
    artifact.write_bytes(b"invalid")
    with (
        pytest.raises(
            RuntimeError, match="Invalid isolated local vision configuration"
        ),
        TestClient(create_app(settings)),
    ):
        pass


def test_worker_uses_distinct_verified_inputs_and_emits_only_catalogue_values(
    runtime, prepared
):
    live, _, _ = runtime
    output = asyncio.run(live.analyze(prepared, "ta"))["suggestions"]
    assert [output[key]["value"] for key in ("category", "colours", "pattern")] == [
        "textile_fabric",
        ["green"],
        "Solid",
    ]
    assert all(
        output[key]["value"] is None
        for key in set(REVIEW_VALUES) - {"category", "colours", "pattern"}
    )
    invalid = replace(prepared, clip=replace(prepared.clip, prepared_sha256=b"bad"))
    with pytest.raises(AnalysisProcessingError, match="IMAGE_INVALID"):
        asyncio.run(live.analyze(invalid, "en"))


def test_unclear_category_suppresses_even_valid_pattern_and_pixel_colours(
    runtime, prepared
):
    live, worker, _ = runtime
    worker.write_text(f"print({json.dumps(answer('ambiguous'))!r})", encoding="utf-8")
    output = asyncio.run(live.analyze(prepared, "en"))["suggestions"]
    assert all(output[key]["value"] is None for key in REVIEW_VALUES)


@pytest.mark.parametrize(
    "update",
    [
        {"prompt_version": "wrong"},
        {"dimension": 384},
        {"text_count": 0},
        {"scores": answer()["scores"] | {"material": 0.2}},
        {"scores": answer()["scores"] | {"accessory": float("nan")}},
    ],
)
def test_worker_contract_rejects_invalid_dimensions_provenance_or_scores(update):
    with pytest.raises(AnalysisProcessingError, match="MODEL_OUTPUT_INVALID"):
        vision.parse_scores(json.dumps(answer() | update).encode())


def test_runtime_rejects_artifact_changed_after_configuration(runtime, prepared):
    live, _, artifact = runtime
    artifact.write_bytes(b"changed after startup")
    with pytest.raises(AnalysisProcessingError, match="PROVIDER_UNAVAILABLE"):
        asyncio.run(live.analyze(prepared, "en"))
