import asyncio
import hashlib
import json
import logging
import os
import subprocess
import sys
from dataclasses import replace
from pathlib import Path
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import Settings
from app.main import create_app
from app.modules.products import local_vision as vision
from app.modules.products.analysis import AnalysisProcessingError
from app.modules.products.preprocessing import ImageSnapshot, prepare_image
from scripts import evaluate_local_vision
from scripts.evaluate_local_vision import fixture
from scripts.local_vision_worker import deny_network


def result(**updates):
    return {
        "codes": "C,I,G,C",
        "complete": True,
        "tiles": 1,
        "input_tokens": 250,
        "output_tokens": 8,
        "load_ms": 1200,
        "inference_ms": 1500,
        "peak_host_mib": 1000,
        "peak_gpu_allocated_mib": 980,
        "peak_gpu_reserved_mib": 1024,
        **updates,
    }


@pytest.fixture
def prepared():
    data = fixture("scarf")
    return prepare_image(
        data,
        ImageSnapshot(
            UUID(int=1), UUID(int=2), 1, UUID(int=3), 512, 512, len(data), None
        ),
    )


@pytest.fixture
def fake_runtime(tmp_path, monkeypatch):
    model = tmp_path / vision.MODEL_REVISION
    model.mkdir()
    blob = b"fictional model"
    (model / "model.safetensors").write_bytes(blob)
    monkeypatch.setattr(
        vision,
        "ARTIFACTS",
        {"model.safetensors": (len(blob), hashlib.sha256(blob).hexdigest())},
    )
    worker = tmp_path / "worker.py"
    monkeypatch.setattr(vision, "WORKER", worker)
    return vision.LocalVision(Path(sys.executable), model), worker


def test_disabled_application_keeps_existing_routes():
    assert not Settings().local_vision_enabled
    with TestClient(create_app(Settings(local_vision_enabled=False))) as client:
        assert client.get("/health").status_code == 200
        paths = client.get("/openapi.json").json()["paths"]
        assert set(paths["/me/products/{product_id}/ai-analyses"]) == {"get", "post"}
        assert set(paths["/me/export-consultant/query"]) == {"post"}
        assert not hasattr(client.app.state, "product_analyzer")


@pytest.mark.parametrize("error", ["PROVIDER_UNAVAILABLE", "ANALYSIS_TIMEOUT"])
def test_evaluation_stops_without_scoring_a_runtime_failure(monkeypatch, capsys, error):
    class UnavailableRuntime:
        async def measure(self, image, *, evaluation_edge):
            raise AnalysisProcessingError(error)

    monkeypatch.setattr(
        evaluate_local_vision,
        "configured_runtime",
        lambda settings: UnavailableRuntime(),
    )

    asyncio.run(evaluate_local_vision.evaluate(["scarf", "checked-fabric"], 1024))

    _, report, summary = map(json.loads, capsys.readouterr().out.splitlines())
    assert report == {
        "name": "scarf",
        "structured": False,
        "error": error,
    }
    assert summary["scores"] == {
        "category": [0, 0],
        "colours": [0, 0],
        "pattern": [0, 0],
        "all_unknown": [0, 0],
    }


@pytest.mark.parametrize(
    "case",
    [
        "production",
        "missing_paths",
        "missing_executable",
        "missing_model",
        "changed_model",
    ],
)
def test_invalid_config_fails_closed(fake_runtime, tmp_path, monkeypatch, case):
    runtime, worker = fake_runtime
    worker.touch()
    interpreter = tmp_path / ("worker.exe" if os.name == "nt" else "worker")
    interpreter.touch(mode=0o700)
    data = {
        "local_vision_enabled": True,
        "local_auth": True,
        "local_vision_python": interpreter,
        "local_vision_model_dir": runtime.model_dir,
    }
    if case == "production":
        data["environment"] = "production"
    elif case == "missing_paths":
        data["local_vision_python"] = None
    elif case == "missing_executable":
        data["local_vision_python"] = tmp_path / "missing"
    elif case == "missing_model":
        (runtime.model_dir / "model.safetensors").unlink()
    else:
        (runtime.model_dir / "model.safetensors").write_bytes(
            b"x" * len(b"fictional model")
        )
    with pytest.raises(
        RuntimeError, match="Invalid isolated local vision configuration"
    ) as error:
        vision.configure(Settings(**data))
    assert str(tmp_path) not in str(error.value)


def test_success_accepts_only_validated_catalogue_suggestions(
    fake_runtime, prepared, monkeypatch
):
    runtime, worker = fake_runtime
    monkeypatch.setenv("CEYLON_PROFILE_DB_PASSWORD", "should-not-be-in-child")
    monkeypatch.setenv("PYTHONPATH", "should-not-be-in-child")
    monkeypatch.setenv("HTTP_PROXY", "should-not-be-in-child")
    worker.write_text(
        "import json, os, sys\n"
        "assert not any(key.startswith('CEYLON_') or key in ('PYTHONPATH','HTTP_PROXY') for key in os.environ)\n"
        "assert os.environ['HF_HUB_OFFLINE']=='1'\n"
        "head=sys.stdin.buffer.readline()\n"
        "assert b'prompt' in head and b'should-not-be-in-child' not in head\n"
        "assert sys.stdin.buffer.read().startswith(b'RIFF')\n"
        f"print({json.dumps(result())!r})\n",
        encoding="utf-8",
    )
    output = asyncio.run(runtime.analyze(prepared, "si"))
    values = output["suggestions"]
    assert values["category"]["value"] == "accessory"
    assert values["colours"]["value"] == ["blue", "yellow"]
    assert values["pattern"]["value"] == "Geometric"
    assert values["materials"]["value"] is None
    assert values["visual_description"]["value"] is None
    assert "codes" not in output
    with pytest.raises(AnalysisProcessingError, match="IMAGE_INVALID"):
        asyncio.run(runtime.analyze(replace(prepared, prepared_sha256=b"x" * 32), "en"))


@pytest.mark.parametrize(
    "change",
    [
        {"codes": "!,I,G,C"},
        {"codes": "?,I,G,C"},
        {"codes": "C,?,G,C"},
        {"codes": "C,I,I,C"},
        {"codes": "C,I,G,C cotton"},
        {"complete": False},
        {"output_tokens": 7},
        {"price": 100},
    ],
)
def test_strict_parser_rejects_invalid_or_truncated_choices(change):
    with pytest.raises((AnalysisProcessingError, ValidationError)):
        vision.parse_result(vision.WorkerResult.model_validate(result(**change)))


def test_unknown_values_include_the_existing_reason():
    output = vision.parse_result(
        vision.WorkerResult.model_validate(result(codes="?,?,?,?"))
    )
    assert output.suggestions.category.value is None
    assert output.suggestions.colours.reason_code == "insufficient_evidence"


@pytest.mark.parametrize(
    "event", ["socket.connect", "socket.getaddrinfo", "socket.sendto"]
)
def test_isolated_worker_denies_network_events(event):
    with pytest.raises(PermissionError, match="Network access is disabled"):
        deny_network(event, ())


@pytest.mark.parametrize(
    ("source", "error"),
    [
        ("print('not JSON; private output')", "MODEL_OUTPUT_INVALID"),
        ('print(\'{"error":"resource"}\')', "PROVIDER_UNAVAILABLE"),
        ('print(\'{"error":"oom"}\')', "PROVIDER_UNAVAILABLE"),
        ('print(\'{"error":"busy"}\')', "PROVIDER_RATE_LIMITED"),
        ("print('x'*8000)", "MODEL_OUTPUT_INVALID"),
        ("import os; os._exit(2)", "PROVIDER_UNAVAILABLE"),
        ('print(\'{"error":"busy","error":"resource"}\')', "MODEL_OUTPUT_INVALID"),
    ],
)
def test_worker_failures_are_bounded_and_sanitized(
    fake_runtime, prepared, source, error
):
    runtime, worker = fake_runtime
    worker.write_text(source, encoding="utf-8")
    with pytest.raises(AnalysisProcessingError, match=f"^{error}$"):
        asyncio.run(runtime.analyze(prepared, "en"))


def test_timings_on_stderr_are_bounded_and_allowlisted(fake_runtime, prepared, caplog):
    runtime, worker = fake_runtime
    worker.write_text(
        "import os, sys\n"
        "assert os.environ['CGAI_VISION_TIMING']=='1'\n"
        "sys.stdin.buffer.read()\n"
        "print('private worker text', file=sys.stderr)\n"
        "print('x'*10240, file=sys.stderr)\n"
        "print('VST imports 21', file=sys.stderr)\n"
        "print('VST model_loaded 24', file=sys.stderr)\n"
        "print('VST image_preprocessed 25', file=sys.stderr)\n"
        "print('VST text_encoding 26', file=sys.stderr)\n"
        "print('VST response_built 27', file=sys.stderr)\n"
        "print('VSR host_free 3010', file=sys.stderr)\n"
        "print('VST unexpected 100', file=sys.stderr)\n"
        f"print({json.dumps(result())!r})\n",
        encoding="utf-8",
    )
    with caplog.at_level(logging.DEBUG, logger="app.vision.timing"):
        output = asyncio.run(runtime.analyze(prepared, "en"))
    assert output["suggestions"]["category"]["value"] == "accessory"
    assert "vision worker imports 21 ms" in caplog.text
    assert "vision worker model_loaded 24 ms" in caplog.text
    assert "vision worker image_preprocessed 25 ms" in caplog.text
    assert "vision worker text_encoding 26 ms" in caplog.text
    assert "vision worker response_built 27 ms" in caplog.text
    assert "vision worker host_free 3010 MiB" in caplog.text
    assert "private worker text" not in caplog.text
    assert "unexpected" not in caplog.text


def test_timeout_and_cancellation_reap_child_before_releasing_slot(
    fake_runtime, prepared, monkeypatch
):
    runtime, worker = fake_runtime
    worker.write_text("import time; time.sleep(30)", encoding="utf-8")
    original = subprocess.Popen
    processes = []

    def track(*args, **kwargs):
        process = original(*args, **kwargs)
        processes.append(process)
        return process

    monkeypatch.setattr(vision.subprocess, "Popen", track)

    async def run():
        with pytest.raises(AnalysisProcessingError, match="ANALYSIS_TIMEOUT"):
            await runtime.measure(prepared, timeout=0.25)
        assert processes and processes[0].poll() is not None
        assert not runtime.slot.locked()
        task = asyncio.create_task(runtime.measure(prepared))
        for _ in range(100):
            if len(processes) == 2:
                break
            await asyncio.sleep(0.02)
        assert len(processes) == 2 and runtime.slot.locked()
        with pytest.raises(AnalysisProcessingError, match="PROVIDER_RATE_LIMITED"):
            await runtime.measure(prepared)
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task
        assert processes[1].poll() is not None
        assert not runtime.slot.locked()

    asyncio.run(run())
