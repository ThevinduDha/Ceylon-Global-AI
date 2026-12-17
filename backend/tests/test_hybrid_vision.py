import asyncio
import hashlib
import json
import sys
from dataclasses import replace
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock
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
from scripts import local_clip_worker, local_vision_worker, qualify_clip_candidate
from scripts.evaluate_local_vision import fixture
from scripts.local_clip_worker import infer, projected
from scripts.product_clip_labels import CATEGORIES, PATTERNS, VERSION
from scripts.product_clip_protocol import (
    CPU_OPTION,
    CPU_PROVIDER,
    CPU_RUNTIME,
    PAIR_OPERATION,
    QUALIFICATION_OPTION,
    QUALIFICATION_RUNTIME,
)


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


@pytest.mark.parametrize("cpu", [False, True])
def test_enabled_startup_uses_only_the_hybrid_provider(runtime, tmp_path, cpu):
    live, _, artifact = runtime
    interpreter = tmp_path / "python.exe"
    interpreter.touch(mode=0o700)
    settings = Settings(
        local_vision_enabled=True,
        local_auth=True,
        local_vision_runtime="cpu-v5" if cpu else "legacy-cu126",
        local_vision_python=interpreter,
        local_vision_model_dir=live.model_dir,
    )
    with TestClient(create_app(settings)) as client:
        assert client.app.state.product_analyzer.model.provider == (
            CPU_PROVIDER if cpu else "local-openclip-hybrid"
        )
        assert hasattr(client.app.state, "product_embedding_encoder") is not cpu
        assert client.app.state.product_analyzer.notice_version == "local-hybrid-v1"
        paths = client.get("/openapi.json").json()["paths"]
        disabled = create_app(
            settings.model_copy(update={"local_vision_enabled": False})
        )
        assert paths == disabled.openapi()["paths"]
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


def test_cpu_runtime_requires_pinned_worker_provenance_and_disables_pairs(
    runtime, prepared
):
    live, worker, _ = runtime
    cpu = vision.HybridVision(live.python, live.model_dir, cpu=True)
    assert cpu._command(pair=False) == [*live._command(pair=False), CPU_OPTION]
    with pytest.raises(AnalysisProcessingError, match="MODEL_OUTPUT_INVALID"):
        asyncio.run(cpu.analyze(prepared, "en"))
    payload = answer() | {"runtime": CPU_RUNTIME}
    worker.write_text(f"print({json.dumps(payload)!r})", encoding="utf-8")
    suggestions = asyncio.run(cpu.analyze(prepared, "ta"))["suggestions"]
    assert suggestions["category"]["basis"] == "tentative"
    assert suggestions["materials"]["value"] is None
    with pytest.raises(AnalysisProcessingError, match="MODEL_OUTPUT_INVALID"):
        asyncio.run(live.analyze(prepared, "en"))
    with pytest.raises(AnalysisProcessingError, match="PROVIDER_UNAVAILABLE"):
        asyncio.run(cpu.embed(prepared.clip, "textile product"))


def test_cpu_worker_checks_admission_before_runtime_import(monkeypatch):
    package_version = Mock(side_effect=AssertionError("worker was not admitted"))
    monkeypatch.setattr(local_clip_worker, "version", package_version)
    shared = vars(local_vision_worker) | {
        "available_ram": lambda: local_vision_worker.RAM_MIN - 1,
    }
    with pytest.raises(local_vision_worker.WorkerError, match="resource"):
        infer(Path("unused"), b"", shared, option=CPU_OPTION)
    package_version.assert_not_called()


def test_cpu_worker_rechecks_ram_after_import_without_querying_cuda(monkeypatch):
    load = Mock(side_effect=AssertionError("weight loading was not admitted"))
    set_threads = Mock()
    monkeypatch.setitem(
        sys.modules,
        "torch",
        SimpleNamespace(
            version=SimpleNamespace(cuda=None), set_num_threads=set_threads
        ),
    )
    monkeypatch.setitem(
        sys.modules,
        "transformers",
        SimpleNamespace(
            CLIPModel=SimpleNamespace(from_pretrained=load), CLIPTokenizer=object()
        ),
    )
    pins = local_clip_worker.QUALIFICATION_PACKAGES | {"torch": "2.13.0+cpu"}
    monkeypatch.setattr(local_clip_worker, "version", pins.__getitem__)
    samples = iter([local_vision_worker.RAM_MIN, 2047 * local_vision_worker.MIB])
    shared = vars(local_vision_worker) | {"available_ram": lambda: next(samples)}
    with pytest.raises(local_vision_worker.WorkerError, match="resource"):
        infer(Path("unused"), b"", shared, option=CPU_OPTION)
    set_threads.assert_called_once_with(2)
    load.assert_not_called()


@pytest.mark.parametrize("mib", [4095, 4096])
def test_cpu_offline_qualification_preserves_four_gib_floor(monkeypatch, mib):
    monkeypatch.setattr(
        qualify_clip_candidate,
        "available_ram",
        lambda: mib * qualify_clip_candidate.MIB,
    )
    if mib == 4095:
        with pytest.raises(SystemExit, match="4 GiB offline floor"):
            qualify_clip_candidate.admit_cpu_offline()
    else:
        qualify_clip_candidate.admit_cpu_offline()


@pytest.mark.parametrize(
    ("option", "timeout"), [([], 120), (["--timeout-seconds", "90"], 90)]
)
def test_cpu_qualification_deadline_is_offline_only(
    runtime, prepared, monkeypatch, option, timeout
):
    live, worker, _ = runtime
    interpreter = worker.with_name("isolated-python.exe")
    interpreter.touch()
    monkeypatch.setattr(
        sys,
        "argv",
        [
            "qualify_clip_candidate",
            "analysis",
            "--cpu",
            "--python",
            str(interpreter),
            "--model-dir",
            str(live.model_dir),
            *option,
        ],
    )
    monkeypatch.setattr(qualify_clip_candidate, "_is_windows", lambda: True)
    admit = Mock()
    monkeypatch.setattr(qualify_clip_candidate, "admit_cpu_offline", admit)
    exchange = AsyncMock(
        return_value=json.dumps(answer() | {"runtime": CPU_RUNTIME}).encode()
    )
    monkeypatch.setattr(vision.local_vision, "run_worker", exchange)

    qualify_clip_candidate.main()
    assert admit.call_count == 2
    assert exchange.await_args.args[2] == timeout

    cpu = vision.HybridVision(live.python, live.model_dir, cpu=True)
    asyncio.run(cpu.analyze(prepared, "en"))
    assert exchange.await_args.args[2] == 24


def test_qualification_rejects_unsupported_host(monkeypatch):
    monkeypatch.setattr(sys, "argv", ["qualify_clip_candidate", "analysis", "--cpu"])
    monkeypatch.setattr(qualify_clip_candidate, "os", SimpleNamespace(name="posix"))
    with pytest.raises(
        SystemExit, match="The candidate currently requires a Windows host"
    ):
        qualify_clip_candidate.main()


@pytest.mark.parametrize(
    "options",
    [
        ["--cpu", "--timeout-seconds", "23"],
        ["--cpu", "--timeout-seconds", "121"],
        ["--timeout-seconds", "90"],
    ],
)
def test_qualification_rejects_invalid_deadlines(monkeypatch, options):
    monkeypatch.setattr(sys, "argv", ["qualify_clip_candidate", "analysis", *options])
    with pytest.raises(SystemExit, match="^2$"):
        qualify_clip_candidate.main()


def test_cuda_candidate_selection_and_pair_provenance_are_offline_only(runtime):
    live, _, _ = runtime
    candidate = qualify_clip_candidate.QualificationVision(live.python, live.model_dir)
    assert live._command(pair=True)[-1] == PAIR_OPERATION
    assert candidate._command(pair=True) == [
        *live._command(pair=True),
        QUALIFICATION_OPTION,
    ]
    assert candidate._command(pair=False) == [
        *live._command(pair=False),
        QUALIFICATION_OPTION,
    ]

    vector = [1.0] + [0.0] * 511
    payload = {"profile_id": vision.PAIR_PROFILE, "visual": vector, "text": vector}
    tagged = payload | {"qualification_runtime": QUALIFICATION_RUNTIME}
    assert live._parse_pair(payload).visual == vector
    assert candidate._parse_pair(tagged).visual == vector
    with pytest.raises(AnalysisProcessingError, match="MODEL_OUTPUT_INVALID"):
        live._parse_pair(tagged)


@pytest.mark.parametrize(
    "payload",
    [
        [],
        {"qualification_runtime": "another-runtime"},
        {
            "qualification_runtime": QUALIFICATION_RUNTIME,
            "profile_id": vision.PAIR_PROFILE,
            "visual": [0.0] * 512,
            "text": [1.0] + [0.0] * 511,
        },
    ],
)
def test_cuda_candidate_pair_rejects_invalid_runtime_or_vector(runtime, payload):
    live, _, _ = runtime
    candidate = qualify_clip_candidate.QualificationVision(live.python, live.model_dir)
    with pytest.raises(AnalysisProcessingError, match="MODEL_OUTPUT_INVALID"):
        candidate._parse_pair(payload)


def test_projected_features_use_v5_pooler_output_and_keep_legacy_tensor():
    vector = object()
    image = object()
    legacy = Mock(return_value=vector)
    candidate = Mock(return_value=SimpleNamespace(pooler_output=vector))

    assert projected(legacy, image, candidate=False) is vector
    legacy.assert_called_once_with(image)
    assert projected(candidate, candidate=True, input_ids=(1, 2)) is vector
    candidate.assert_called_once_with(input_ids=(1, 2), return_dict=True)


def test_frozen_qualification_checks_runner_before_loading_it(
    runtime, tmp_path, monkeypatch
):
    live, _, _ = runtime
    candidate = qualify_clip_candidate.QualificationVision(live.python, live.model_dir)
    artifact = tmp_path / "holdout"
    artifact.mkdir()
    manifest = json.dumps({"evaluation_runner_sha256": "0" * 64}).encode()
    (artifact / "manifest.json").write_bytes(manifest)
    (tmp_path / "evaluate.py").write_text(
        "raise AssertionError('runner executed')", encoding="utf-8"
    )
    monkeypatch.setattr(qualify_clip_candidate, "FROZEN", tmp_path)
    monkeypatch.setattr(
        qualify_clip_candidate,
        "FROZEN_MANIFEST_SHA256",
        hashlib.sha256(manifest).hexdigest(),
    )
    with pytest.raises(SystemExit, match="frozen runner did not match"):
        asyncio.run(qualify_clip_candidate.frozen(candidate))
