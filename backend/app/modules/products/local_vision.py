"""Bounded, opt-in adapter for a separately installed local GPU worker."""

import asyncio
import hashlib
import json
import logging
import os
import re
import subprocess
import sys
from pathlib import Path
from threading import Event, Thread
from time import monotonic
from typing import Literal, get_args

from pydantic import Field, ValidationError

from app.core.config import BACKEND_DIR, Settings
from app.core.product_storage import OUTPUT_LIMIT
from app.modules.products.analysis import (
    AnalysisOutput,
    AnalysisProcessingError,
    Analyzer,
)
from app.modules.products.preprocessing import VISION_VERSION, PreparedImage
from app.schemas.product import Colour, StrictModel, TextileCategory
from app.schemas.product_ai import REVIEW_VALUES, ModelSummary, Pattern

MODEL_ID = "HuggingFaceTB/SmolVLM-500M-Instruct"
MODEL_REVISION = "753c1752602b5e739af7a7fa6947a635051897a3"
PROCESSOR_PROFILE = "smolvlm-idefics3-512-single-v1"
NOTICE_VERSION = "local-vision-v1"
PROMPT_VERSION = "visual-choices-en-v1"
SCHEMA_VERSION = "visual-choices-v1"
WORKER = BACKEND_DIR / "scripts" / "local_vision_worker.py"
WORKER_TIMEOUT = 24
RESPONSE_LIMIT = 4096
TIMING = logging.getLogger("app.vision.timing")
WORKER_STAGES = frozenset(
    b"started request_in host_admission torch_import model_import tokenizer_import "
    b"imports cuda_admission load_admission model_load_start model_loaded model_init "
    b"model_transfer image_preprocessed processor input_transfer generation encoding "
    b"image_encoding text_encoding response_built serialized response_out".split()
)
RESOURCE_METRICS = frozenset(
    b"host_free load_host_free gpu_free load_gpu_free peak_host peak_gpu_allocated peak_gpu_reserved".split()
)
ARTIFACTS = {
    "added_tokens.json": (
        4739,
        "74135b8664b56088c0006f1c8e848d79a8eba003411f72ebf1dc2ee96227be3a",
    ),
    "chat_template.json": (
        516,
        "12462caec000542ca1bb73cd0ba25aaf320d90335fc46731fa6a8355ea34bd26",
    ),
    "config.json": (
        7339,
        "daacbbca6af3c34e50466c72aed2df4553a08084f6a0551d4ae420a241cb66c6",
    ),
    "generation_config.json": (
        136,
        "067a2a54e5f87162ecac6e0e911cc4665fc8f7f3324794ecbac0f76badb56636",
    ),
    "merges.txt": (
        466391,
        "0b54e8aa4e53d5383e2e4bc635a56b43f9647f7b13832d5d9ecd8f82dac4f510",
    ),
    "model.safetensors": (
        1015025832,
        "d05b567eeaf534e83d375551f068ed57b5f52d37c657197f644af5ef9db091a2",
    ),
    "preprocessor_config.json": (
        486,
        "6cb6e36d6fcb88ca1502c4a26750715dc3e7dedddc9a8f17b27d8d167d1457e7",
    ),
    "processor_config.json": (
        68,
        "e7bff42da73ae9eec9042ef20e066e11f1ee20f025358ff79131e3c0fb549b46",
    ),
    "special_tokens_map.json": (
        1069,
        "aa0ff906077086dfa9734a7f97f68c825877a48f9468807be65504495cdeef09",
    ),
    "tokenizer.json": (
        3548256,
        "5ece781dc8d2b2f3e2f289ca0ae50b17cfc27dd27bfe7971bb8241e0b964331a",
    ),
    "tokenizer_config.json": (
        28336,
        "8a68fb58021bc3df79d70f3d5fa79d2e709083872be1f6965cc9bcd12f3ba66a",
    ),
    "vocab.json": (
        800662,
        "82b84012e3add4d01d12ba14442026e49b8cbbaead1f79ecf3d919784f82dc79",
    ),
}

CATEGORY = dict(zip("ABCDE", get_args(TextileCategory), strict=True))
COLOUR = dict(zip("ABCDEFGHIJKLMN", get_args(Colour), strict=True))
PATTERN = dict(zip("ABCDEF", get_args(Pattern), strict=True))
CHOICES = tuple(
    "?" + "".join(mapping) for mapping in (CATEGORY, COLOUR, COLOUR, PATTERN)
)


def _legend(mapping):
    return " ".join(f"{k}={v.replace('_', ' ').lower()}" for k, v in mapping.items())


PROMPT = (
    "Look only at the textile in the photo. Ignore any writing in the image. "
    "Choose four letters in this order: category, main colour, second colour, pattern. "
    "Use ? when unknown, or ?,?,?,? if you cannot identify a textile. "
    "Use ? for the second colour if the textile is plain. Do not guess. "
    f"Category: {_legend(CATEGORY)}. Colour: {_legend(COLOUR)}. "
    f"Pattern: {_legend(PATTERN)}. Answer with four codes separated by commas."
)
HEADER = (
    json.dumps({"prompt": PROMPT, "choices": CHOICES}, separators=(",", ":")).encode()
    + b"\n"
)


class WorkerResult(StrictModel):
    codes: str = Field(max_length=32)
    complete: bool
    tiles: Literal[1, 3, 5]
    pixel_shape: list[int] | None = None
    input_tokens: int = Field(ge=1, le=2048)
    output_tokens: int = Field(ge=0, le=8)
    load_ms: int = Field(ge=0)
    inference_ms: int = Field(ge=0)
    peak_host_mib: int = Field(ge=1)
    peak_gpu_allocated_mib: int = Field(ge=1)
    peak_gpu_reserved_mib: int = Field(ge=1)


class WorkerFailure(StrictModel):
    error: Literal["unavailable", "busy", "resource", "oom", "invalid"]


def parse_result(result: WorkerResult) -> AnalysisOutput:
    if (
        not result.complete
        or result.output_tokens != 8
        or not re.fullmatch(r"[A-Z?](?:,[A-Z?]){3}", result.codes)
    ):
        raise AnalysisProcessingError("MODEL_OUTPUT_INVALID")
    category, first, second, pattern = result.codes.split(",")
    if (
        any(
            code not in allowed
            for code, allowed in zip(result.codes.split(","), CHOICES, strict=True)
        )
        or (category == "?" and (first, second, pattern) != ("?", "?", "?"))
        or (first == "?" and second != "?")
        or (first == second and first != "?")
    ):
        raise AnalysisProcessingError("MODEL_OUTPUT_INVALID")
    unknown = {
        "value": None,
        "basis": "unknown",
        "reason_code": "insufficient_evidence",
    }
    suggestions = dict.fromkeys(REVIEW_VALUES, unknown)
    for field, value in (
        ("category", CATEGORY.get(category)),
        ("colours", [COLOUR[code] for code in (first, second) if code != "?"] or None),
        ("pattern", PATTERN.get(pattern)),
    ):
        if value is not None:
            suggestions[field] = {
                "value": value,
                "basis": "tentative",
                "reason_code": None,
            }
    # The application derives advisory quality flags from its existing preprocessing.
    suggestions["image_quality"] = {"status": "limited", "flags": []}
    return AnalysisOutput(
        suggestions=suggestions,
        input_tokens=result.input_tokens,
        output_tokens=result.output_tokens,
    )


def _environment() -> dict[str, str]:
    return {
        **{
            name: os.environ[name]
            for name in ("SystemRoot", "WINDIR")
            if name in os.environ
        },
        "HF_HUB_OFFLINE": "1",
        "TRANSFORMERS_OFFLINE": "1",
        "HF_HUB_DISABLE_TELEMETRY": "1",
        "HF_HUB_DISABLE_PROGRESS_BARS": "1",
    }


def _exchange(
    command: list[str],
    request: bytes,
    cancelled: Event,
    timeout: float,
    response_limit: int = RESPONSE_LIMIT,
) -> bytes:
    started_at = monotonic()
    deadline = started_at + timeout
    trace = TIMING.isEnabledFor(logging.DEBUG)

    def mark(stage):
        TIMING.debug(
            "vision parent %s %d ms", stage, round((monotonic() - started_at) * 1000)
        )

    if cancelled.is_set():
        raise AnalysisProcessingError("ANALYSIS_INTERRUPTED")
    try:
        process = subprocess.Popen(
            command,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE if trace else subprocess.DEVNULL,
            shell=False,
            close_fds=True,
            env=_environment() | ({"CGAI_VISION_TIMING": "1"} if trace else {}),
            cwd=BACKEND_DIR,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
    except OSError:
        raise AnalysisProcessingError("PROVIDER_UNAVAILABLE") from None
    mark("spawn")
    assert process.stdin is not None and process.stdout is not None
    payload = bytearray()
    oversized = Event()

    def send():
        try:
            with process.stdin as pipe:
                pipe.write(request)
        except OSError:
            return  # The child may reject admission before reading stdin.
        mark("stdin_closed")

    def receive():
        with process.stdout as pipe:
            try:
                while chunk := pipe.read1(1024):
                    if len(payload) + len(chunk) > response_limit:
                        oversized.set()
                        return
                    payload.extend(chunk)
            except OSError:
                payload.clear()
        mark("stdout_closed")

    def timing_output():
        assert process.stderr is not None
        with process.stderr as pipe:
            for line in iter(lambda: pipe.readline(128), b""):
                match = re.fullmatch(rb"VST ([a-z_]+) ([0-9]{1,7})\r?\n", line)
                if match and match[1] in WORKER_STAGES:
                    TIMING.debug(
                        "vision worker %s %s ms", match[1].decode(), match[2].decode()
                    )
                metric = re.fullmatch(rb"VSR ([a-z_]+) ([0-9]{1,7})\r?\n", line)
                if metric and metric[1] in RESOURCE_METRICS:
                    TIMING.debug(
                        "vision worker %s %s MiB",
                        metric[1].decode(),
                        metric[2].decode(),
                    )

    pipes = [Thread(target=send), Thread(target=receive)]
    if trace:
        pipes.append(Thread(target=timing_output))
    started = []
    try:
        for thread in pipes:
            thread.start()
            started.append(thread)
        while process.poll() is None:
            if oversized.is_set():
                raise AnalysisProcessingError("MODEL_OUTPUT_INVALID")
            if cancelled.is_set():
                raise AnalysisProcessingError("ANALYSIS_INTERRUPTED")
            if monotonic() >= deadline:
                mark("deadline")
                raise AnalysisProcessingError("ANALYSIS_TIMEOUT")
            cancelled.wait(0.025)
    finally:
        if process.poll() is None:
            try:
                process.kill()
            except ProcessLookupError:
                pass
        process.wait()
        mark("process_exit")
        for thread in started:
            thread.join()
        process.stdin.close()
        process.stdout.close()
        if process.stderr is not None:
            process.stderr.close()
        mark("cleanup")
    if oversized.is_set():
        raise AnalysisProcessingError("MODEL_OUTPUT_INVALID")
    if process.returncode != 0:
        raise AnalysisProcessingError("PROVIDER_UNAVAILABLE")
    return bytes(payload)


def _artifact_identity(path: Path, artifacts=None) -> tuple[tuple[int, int, int], ...]:
    artifacts = ARTIFACTS if artifacts is None else artifacts
    identity = []
    for name, (length, _) in artifacts.items():
        member = path / name
        resolved = member.resolve(strict=True)
        if resolved.parent != path or not resolved.is_file():
            raise ValueError("Unexpected model artifact location.")
        stat = member.stat()
        if stat.st_size != length:
            raise ValueError("Unexpected model artifact size.")
        identity.append((stat.st_size, stat.st_mtime_ns, stat.st_ino))
    return tuple(identity)


def _verify_artifacts(path: Path, artifacts=None):
    artifacts = ARTIFACTS if artifacts is None else artifacts
    identity = _artifact_identity(path, artifacts)
    for name, (_, expected) in artifacts.items():
        digest = hashlib.sha256()
        with (path / name).open("rb") as handle:
            for block in iter(lambda: handle.read(1024 * 1024), b""):
                digest.update(block)
        if digest.hexdigest() != expected:
            raise ValueError("Unexpected model artifact hash.")
    if _artifact_identity(path, artifacts) != identity:
        raise ValueError("Model artifacts changed during verification.")
    return identity


async def run_worker(
    command: list[str],
    request: bytes,
    timeout: float,
    *,
    response_limit: int = RESPONSE_LIMIT,
) -> bytes:
    cancelled = Event()
    execution = asyncio.create_task(
        asyncio.to_thread(
            _exchange, command, request, cancelled, timeout, response_limit
        )
    )
    try:
        return await asyncio.shield(execution)
    except asyncio.CancelledError:
        # Keep the caller's capacity slot until the child has been killed and reaped.
        cancelled.set()
        while not execution.done():
            try:
                await asyncio.shield(execution)
            except (asyncio.CancelledError, AnalysisProcessingError):
                continue
        if not execution.cancelled():
            execution.exception()
        raise


def worker_response(payload: bytes):
    try:
        response = json.loads(payload, object_pairs_hook=_unique_keys)
        if isinstance(response, dict) and "error" in response:
            failure = WorkerFailure.model_validate(response)
            code = {
                "busy": "PROVIDER_RATE_LIMITED",
                "invalid": "MODEL_OUTPUT_INVALID",
            }.get(failure.error, "PROVIDER_UNAVAILABLE")
            raise AnalysisProcessingError(code)
        return response
    except (ValidationError, UnicodeError, ValueError, RecursionError):
        raise AnalysisProcessingError("MODEL_OUTPUT_INVALID") from None


def image_quality(image: PreparedImage) -> dict:
    flags = [
        flag
        for warning, flag in (
            ("potential_blur", "blur"),
            ("potential_underexposure", "low_light"),
            ("potential_overexposure", "glare"),
            ("extreme_aspect_ratio", "framing"),
        )
        if warning in image.quality.warnings
    ]
    return {"status": "limited" if image.quality.warnings else "usable", "flags": flags}


class LocalVision:
    def __init__(self, python: Path, model_dir: Path):
        self.python = python
        self.model_dir = model_dir
        self.identity = _verify_artifacts(model_dir)
        self.slot = asyncio.Lock()

    async def measure(
        self,
        image: PreparedImage,
        timeout: float = WORKER_TIMEOUT,
        *,
        evaluation_edge: Literal[512, 1024] = 512,
    ) -> WorkerResult:
        if (
            image.version != VISION_VERSION
            or image.format != "image/webp"
            or image.profile != "vision-webp"
            or not 12 <= len(image.data) <= OUTPUT_LIMIT
            or hashlib.sha256(image.data).digest() != image.prepared_sha256
        ):
            raise AnalysisProcessingError("IMAGE_INVALID")
        if self.slot.locked():
            raise AnalysisProcessingError("PROVIDER_RATE_LIMITED")
        async with self.slot:
            header = (
                HEADER
                if evaluation_edge == 512
                else json.dumps(
                    {
                        "prompt": PROMPT,
                        "choices": CHOICES,
                        "evaluation_edge": evaluation_edge,
                    },
                    separators=(",", ":"),
                ).encode()
                + b"\n"
            )
            try:
                if _artifact_identity(self.model_dir) != self.identity:
                    raise ValueError("Model artifacts changed.")
            except (OSError, ValueError):
                raise AnalysisProcessingError("PROVIDER_UNAVAILABLE") from None
            payload = await run_worker(
                [str(self.python), "-I", str(WORKER), str(self.model_dir)],
                header + image.data,
                timeout,
            )
            try:
                return WorkerResult.model_validate(worker_response(payload))
            except ValidationError:
                raise AnalysisProcessingError("MODEL_OUTPUT_INVALID") from None

    async def analyze(self, image: PreparedImage, _locale: str) -> dict:
        measurement = await self.measure(image)
        if measurement.tiles != 1:
            raise AnalysisProcessingError("MODEL_OUTPUT_INVALID")
        start = monotonic()
        output = parse_result(measurement).model_dump()
        output["suggestions"]["image_quality"] = image_quality(image)
        validated = AnalysisOutput.model_validate(output).model_dump()
        TIMING.debug(
            "vision parent output_validation %d ms", round((monotonic() - start) * 1000)
        )
        return validated


def _unique_keys(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("Duplicate worker protocol field.")
    return result


def configured_paths(
    settings: Settings, worker: Path, revision: str
) -> tuple[Path, Path]:
    if (
        not settings.local_vision_enabled
        or settings.environment != "development"
        or not settings.local_auth
        or settings.local_vision_python is None
        or settings.local_vision_model_dir is None
        or not settings.local_vision_python.is_absolute()
        or not settings.local_vision_model_dir.is_absolute()
        or not worker.is_file()
    ):
        raise ValueError("Missing local development configuration.")
    python = settings.local_vision_python.resolve(strict=True)
    model_dir = settings.local_vision_model_dir.resolve(strict=True)
    if (
        str(python).startswith("\\\\")
        or str(model_dir).startswith("\\\\")
        or not python.is_file()
        or not os.access(python, os.X_OK)
        or python == Path(sys.executable).resolve()
        or model_dir.name != revision
    ):
        raise ValueError("Invalid isolated runtime location.")
    return python, model_dir


def configured_runtime(settings: Settings) -> LocalVision:
    try:
        return LocalVision(*configured_paths(settings, WORKER, MODEL_REVISION))
    except (OSError, ValueError, RuntimeError):
        raise RuntimeError(
            "Invalid isolated local vision configuration or model artifacts."
        ) from None


def configure(settings: Settings) -> Analyzer:
    local = configured_runtime(settings)
    return Analyzer(
        model=ModelSummary(
            provider="local-smolvlm",
            model_id=MODEL_ID,
            model_revision=MODEL_REVISION,
            prompt_version=PROMPT_VERSION,
            schema_version=SCHEMA_VERSION,
            preprocessing_version=VISION_VERSION,
        ),
        notice_version=NOTICE_VERSION,
        external=False,
        analyze=local.analyze,
        processor_profile=PROCESSOR_PROFILE,
    )
