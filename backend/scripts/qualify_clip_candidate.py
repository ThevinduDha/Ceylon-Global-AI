"""Run pinned OpenCLIP v5 candidates against local fictional inputs only."""

import argparse
import asyncio
import hashlib
import json
import logging
import math
import os
import runpy
import shutil
import subprocess
import sys
from pathlib import Path
from time import perf_counter
from types import SimpleNamespace
from uuid import UUID, uuid4

from app.modules.products import hybrid_vision, local_vision
from app.modules.products.analysis import AnalysisOutput, AnalysisProcessingError
from app.modules.products.preprocessing import ImageSnapshot, prepare_hybrid_image
from app.modules.products.processing import normalize_image
from scripts.evaluate_local_vision import fixture
from scripts.local_vision_worker import MIB, RAM_MIN, VRAM_MIN, available_ram
from scripts.product_clip_protocol import (
    CPU_RUNTIME,
    QUALIFICATION_OPTION,
    QUALIFICATION_RUNTIME,
)

ROOT = Path(__file__).resolve().parents[2]
CANDIDATES = ROOT / "backend/test-results/phase-13-2"
CANDIDATE = CANDIDATES / "candidate-cu126/Scripts/python.exe"
CPU_CANDIDATE = CANDIDATES / "candidate-cpu/Scripts/python.exe"
CPU_OFFLINE_MIN_MIB = 4096
CPU_TIMEOUT_MAX = 120
RESEARCH = ROOT / "research/local"
MODEL_DIR = RESEARCH / "hybrid-evaluation/cache" / hybrid_vision.MODEL_REVISION
FROZEN = RESEARCH / "phase-08-final"
FROZEN_MANIFEST_SHA256 = (
    "0ae573ee1185ce41f4c2e2748e16a35fdd56d86ea89f41e8d410cf3128b91e1f"
)


class QualificationVision(hybrid_vision.HybridVision):
    """Select candidate pins only in the offline harness, never via API settings."""

    def _command(self, *, pair: bool) -> list[str]:
        return [*super()._command(pair=pair), QUALIFICATION_OPTION]

    def _parse_pair(self, payload: object) -> hybrid_vision.WorkerEmbeddings:
        if (
            not isinstance(payload, dict)
            or payload.get("qualification_runtime") != QUALIFICATION_RUNTIME
        ):
            raise AnalysisProcessingError("MODEL_OUTPUT_INVALID")
        # The frozen scorer expects the nominal space ID. Runtime provenance is
        # recorded separately, and these vectors have no app persistence path.
        return super()._parse_pair(
            {
                key: value
                for key, value in payload.items()
                if key != "qualification_runtime"
            }
        )


class CpuQualificationVision(hybrid_vision.HybridVision):
    """Use the CPU qualification budget in the offline harness only."""

    def __init__(self, python: Path, model_dir: Path, timeout: int):
        if not local_vision.WORKER_TIMEOUT <= timeout <= CPU_TIMEOUT_MAX:
            raise ValueError(
                "CPU qualification timeout is outside its supported range."
            )
        super().__init__(python, model_dir, cpu=True)
        self._worker_timeout = timeout


def resources() -> tuple[int, int]:
    gpu_mib = int(
        subprocess.check_output(
            [
                "nvidia-smi",
                "-i",
                "0",
                "--query-gpu=memory.free",
                "--format=csv,noheader,nounits",
            ],
            text=True,
            timeout=8,
            stderr=subprocess.DEVNULL,
        ).strip()
    )
    return available_ram() // MIB, gpu_mib


def admit_cpu_offline() -> None:
    host_mib = available_ram() // MIB
    print(f"{CPU_RUNTIME}: {host_mib} MiB host RAM", flush=True)
    if host_mib < CPU_OFFLINE_MIN_MIB:
        raise SystemExit("The 4 GiB offline floor was not met. No worker was spawned.")


async def offline(runtime: hybrid_vision.HybridVision, operation: str) -> None:
    start = perf_counter()
    image = normalize_image(fixture("scarf", image_format="PNG"))
    identity = UUID(int=1)
    snapshot = ImageSnapshot(
        identity,
        identity,
        1,
        identity,
        image.width,
        image.height,
        len(image.data),
        hashlib.sha256(image.data).digest(),
    )
    prepared = prepare_hybrid_image(image.data, snapshot)
    local_vision.TIMING.debug(
        "vision qualification preprocessing %d ms",
        round((perf_counter() - start) * 1000),
    )
    if runtime.cpu:
        admit_cpu_offline()
    start = perf_counter()
    if operation == "analysis":
        result = AnalysisOutput.model_validate(
            await runtime.analyze(prepared, "en")
        ).model_dump()
        print(
            json.dumps(
                {
                    key: result["suggestions"][key]
                    for key in ("category", "pattern", "colours", "image_quality")
                },
                sort_keys=True,
            )
        )
    else:
        pair = await runtime.embed(
            prepared.clip, "textile product; category: accessory; colours: blue, yellow"
        )
        print(
            json.dumps(
                {
                    "dimension": len(pair.visual),
                    "visual_norm": math.hypot(*pair.visual),
                    "text_norm": math.hypot(*pair.text),
                    "paired_cosine": math.fsum(
                        a * b for a, b in zip(pair.visual, pair.text, strict=True)
                    ),
                },
                sort_keys=True,
            )
        )
    print(f"Elapsed seconds: {perf_counter() - start:.3f}")


async def frozen(runtime: QualificationVision) -> None:
    manifest = (FROZEN / "holdout/manifest.json").read_bytes()
    if hashlib.sha256(manifest).hexdigest() != FROZEN_MANIFEST_SHA256:
        raise SystemExit("The frozen manifest did not match its pinned digest.")
    runner = FROZEN / "evaluate.py"
    if (
        hashlib.sha256(runner.read_bytes()).hexdigest()
        != json.loads(manifest)["evaluation_runner_sha256"]
    ):
        raise SystemExit("The frozen runner did not match its pinned digest.")
    output = RESEARCH / f"r4-candidate-holdout-{uuid4().hex}"
    output.mkdir()
    shutil.copyfile(FROZEN / "freeze.py", output / "freeze.py")
    (output / "candidate.json").write_text(
        json.dumps(
            {
                "runtime": QUALIFICATION_RUNTIME,
                "model_revision": hybrid_vision.MODEL_REVISION,
                "vision_preprocessing": hybrid_vision.VISION_VERSION,
                "clip_preprocessing": hybrid_vision.CLIP_VERSION,
            }
        )
        + "\n",
        encoding="utf-8",
    )
    evaluate = runpy.run_path(str(runner))["run"]
    evaluate.__globals__.update(
        HERE=output,
        ART=FROZEN / "holdout",
        hybrid_vision=SimpleNamespace(HybridVision=lambda *_: runtime),
    )
    await evaluate()
    results = json.loads((output / "results.json").read_bytes())
    print(f"Frozen report: {output.relative_to(ROOT) / 'results.json'}")
    if results["run_blocker"]:
        raise SystemExit("The frozen runner stopped at its existing gate.")


def _is_windows() -> bool:
    return os.name == "nt"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("operation", choices=("analysis", "pair", "frozen"))
    parser.add_argument("--cpu", action="store_true", help="run CPU v5 analysis only")
    parser.add_argument(
        "--timeout-seconds",
        type=int,
        choices=range(local_vision.WORKER_TIMEOUT, CPU_TIMEOUT_MAX + 1),
        metavar=f"{local_vision.WORKER_TIMEOUT}-{CPU_TIMEOUT_MAX}",
        help=f"offline CPU worker deadline in seconds (default: {CPU_TIMEOUT_MAX})",
    )
    parser.add_argument("--python", type=Path)
    parser.add_argument("--model-dir", type=Path, default=MODEL_DIR)
    args = parser.parse_args()
    if args.cpu and args.operation != "analysis":
        parser.error("CPU v5 qualification supports analysis only.")
    if args.timeout_seconds is not None and not args.cpu:
        parser.error("--timeout-seconds requires --cpu.")
    if not _is_windows():
        raise SystemExit("The candidate currently requires a Windows host.")
    try:
        default_python = CPU_CANDIDATE if args.cpu else CANDIDATE
        python = (args.python or default_python).resolve(strict=True)
        model_dir = args.model_dir.resolve(strict=True)
        if (
            not python.is_file()
            or python == Path(sys.executable).resolve()
            or model_dir.name != hybrid_vision.MODEL_REVISION
            or any(str(path).startswith("\\\\") for path in (python, model_dir))
        ):
            raise ValueError
        if args.cpu:
            admit_cpu_offline()
            timeout = args.timeout_seconds or CPU_TIMEOUT_MAX
            start = perf_counter()
            runtime = CpuQualificationVision(python, model_dir, timeout)
            print(
                f"Verified model artifacts in {perf_counter() - start:.3f} s. "
                f"CPU worker deadline: {timeout} s.",
                flush=True,
            )
        else:
            host_mib, gpu_mib = resources()
            print(
                f"{QUALIFICATION_RUNTIME}: {host_mib} MiB host RAM, {gpu_mib} MiB free VRAM",
                flush=True,
            )
            if host_mib * MIB < RAM_MIN or gpu_mib * MIB < VRAM_MIN:
                raise SystemExit(
                    "Existing resource floors not met. No worker was spawned."
                )
            runtime = QualificationVision(python, model_dir)
    except (OSError, ValueError, subprocess.SubprocessError):
        raise SystemExit(
            "Could not verify the local candidate paths, pinned artifacts or resources."
        ) from None
    logging.basicConfig(level=logging.WARNING, stream=sys.stdout)
    local_vision.TIMING.setLevel(logging.DEBUG)
    try:
        if args.operation == "frozen":
            asyncio.run(frozen(runtime))
        else:
            asyncio.run(offline(runtime, args.operation))
    except AnalysisProcessingError as exc:
        raise SystemExit(str(exc)) from None


if __name__ == "__main__":
    main()
