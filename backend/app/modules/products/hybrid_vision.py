"""Opt-in OpenCLIP and deterministic palette suggestions for private products."""

import asyncio
import hashlib
import math
from pathlib import Path
from time import monotonic
from typing import Annotated, Literal

from pydantic import Field, ValidationError, field_validator

from app.core.config import BACKEND_DIR, Settings
from app.core.product_storage import OUTPUT_LIMIT
from app.modules.products import colour_extraction, local_vision
from app.modules.products.analysis import (
    AnalysisOutput,
    AnalysisProcessingError,
    Analyzer,
)
from app.modules.products.preprocessing import (
    CLIP_REVISION,
    CLIP_SIDE,
    CLIP_VERSION,
    VISION_VERSION,
    PreparedHybridImage,
    PreparedImage,
    prepare_hybrid_image,
)
from app.schemas.product import StrictModel
from app.schemas.product_ai import REVIEW_VALUES, Locale, ModelSummary
from scripts.product_clip_labels import CATEGORIES, PATTERNS, VERSION, select
from scripts.product_clip_protocol import (
    CPU_OPTION,
    CPU_PROVIDER,
    CPU_RUNTIME,
    DIMENSION,
    PAIR_OPERATION,
    PAIR_PROFILE,
    PAIR_RESPONSE_LIMIT,
    TEXT_LIMIT,
)

MODEL_ID = "laion/CLIP-ViT-B-32-laion2B-s34B-b79K"
MODEL_REVISION = CLIP_REVISION
NOTICE_VERSION = "local-hybrid-v1"
WORKER = BACKEND_DIR / "scripts" / "local_clip_worker.py"
ARTIFACTS = {
    "config.json": (
        4355,
        "1284cbff35169abb23a1c5525a8b0f543c7bd191d4b9aed63880c1571bc4191c",
    ),
    "preprocessor_config.json": (
        316,
        "910e70b3956ac9879ebc90b22fb3bc8a75b6a0677814500101a4c072bd7857bd",
    ),
    "tokenizer.json": (
        2224041,
        "b556ac8c99757ffb677208af34bc8c6721572114111a6e0aaf5fa69ff0b8d842",
    ),
    "tokenizer_config.json": (
        904,
        "e19f34ef773563fb695f96cfcae1e4c7b112ab6ad532f6962061df5242d924f0",
    ),
    "special_tokens_map.json": (
        389,
        "f8c0d6c39aee3f8431078ef6646567b0aba7f2246e9c54b8b99d55c22b707cbf",
    ),
    "model.safetensors": (
        605157884,
        "74813fbcdc750f235c9784c367ca1394d2a5c25eb0aac92761752ac239db7cff",
    ),
}
TEXT_COUNT = sum(len(prompts) for prompts in (CATEGORIES | PATTERNS).values())
Cosine = Annotated[float, Field(ge=-1, le=1, allow_inf_nan=False)]


class WorkerScores(StrictModel):
    prompt_version: Literal["clip-textile-en-v2"]
    dimension: Literal[512]
    text_count: int
    scores: dict[str, Cosine]


class CpuWorkerScores(WorkerScores):
    runtime: str


Vector = Annotated[list[Cosine], Field(min_length=DIMENSION, max_length=DIMENSION)]


class WorkerEmbeddings(StrictModel):
    profile_id: Literal["laion-vit-b32-paired-v1"]
    visual: Vector
    text: Vector

    @field_validator("visual", "text")
    @classmethod
    def unit_vector(cls, value: list[float]) -> list[float]:
        if abs(math.sqrt(math.fsum(v * v for v in value)) - 1) > 1e-5:
            raise ValueError("Expected a finite unit vector")
        return value


def parse_scores(payload: bytes, *, cpu: bool = False) -> WorkerScores:
    try:
        schema = CpuWorkerScores if cpu else WorkerScores
        result = schema.model_validate(local_vision.worker_response(payload))
    except ValidationError:
        raise AnalysisProcessingError("MODEL_OUTPUT_INVALID") from None
    if (
        result.text_count != TEXT_COUNT
        or result.scores.keys() != (CATEGORIES | PATTERNS).keys()
        or (isinstance(result, CpuWorkerScores) and result.runtime != CPU_RUNTIME)
    ):
        raise AnalysisProcessingError("MODEL_OUTPUT_INVALID")
    return result


def _checked_image(image: PreparedImage) -> PreparedHybridImage:
    if (
        not isinstance(image, PreparedHybridImage)
        or image.version != VISION_VERSION
        or image.format != "image/webp"
        or image.profile != "vision-webp"
        or not 12 <= len(image.data) <= OUTPUT_LIMIT
        or hashlib.sha256(image.data).digest() != image.prepared_sha256
        or image.clip.source != image.source
        or image.clip.original_sha256 != image.original_sha256
    ):
        raise AnalysisProcessingError("IMAGE_INVALID")
    _checked_clip(image.clip)
    return image


def _checked_clip(image: PreparedImage) -> bytes:
    if (
        image.version != CLIP_VERSION
        or image.format != "rgb8-hwc"
        or image.profile != "laion-vit-b32"
        or image.size != (CLIP_SIDE, CLIP_SIDE)
        or len(image.data) != CLIP_SIDE * CLIP_SIDE * 3
        or hashlib.sha256(image.data).digest() != image.prepared_sha256
    ):
        raise AnalysisProcessingError("IMAGE_INVALID")
    return image.data


def _suggestions(image: PreparedHybridImage, scores: WorkerScores) -> dict:
    unknown = {
        "value": None,
        "basis": "unknown",
        "reason_code": "insufficient_evidence",
    }
    suggestions = {name: unknown for name in REVIEW_VALUES}
    category = select(
        {name: scores.scores[name] for name in CATEGORIES},
        {"non_textile", "ambiguous"},
        margin=0.010,
    )
    if category is not None:
        pattern = select(
            {name: scores.scores[name] for name in PATTERNS},
            {"unclear_pattern"},
            margin=0.008,
        )
        colours = colour_extraction.estimate(image.data)
        for name, value in (
            ("category", category),
            ("pattern", pattern),
            ("colours", colours),
        ):
            if value is not None:
                suggestions[name] = {
                    "value": value,
                    "basis": "tentative",
                    "reason_code": None,
                }
    suggestions["image_quality"] = local_vision.image_quality(image)
    return AnalysisOutput(suggestions=suggestions).model_dump()


class HybridVision:
    _worker_timeout = local_vision.WORKER_TIMEOUT

    def __init__(self, python: Path, model_dir: Path, *, cpu: bool = False):
        self.python = python
        self.model_dir = model_dir
        self.cpu = cpu
        self.identity = local_vision._verify_artifacts(model_dir, ARTIFACTS)
        self.slot = asyncio.Lock()

    def _command(self, *, pair: bool) -> list[str]:
        command = [str(self.python), "-I", str(WORKER), str(self.model_dir)]
        if pair:
            command.append(PAIR_OPERATION)
        if self.cpu:
            command.append(CPU_OPTION)
        return command

    async def _execute(self, data: bytes, *, pair: bool = False) -> bytes:
        if self.slot.locked():
            raise AnalysisProcessingError("PROVIDER_RATE_LIMITED")
        async with self.slot:
            try:
                if (
                    local_vision._artifact_identity(self.model_dir, ARTIFACTS)
                    != self.identity
                ):
                    raise ValueError("Model artifacts changed.")
            except (OSError, ValueError):
                raise AnalysisProcessingError("PROVIDER_UNAVAILABLE") from None
            return await local_vision.run_worker(
                self._command(pair=pair),
                data,
                self._worker_timeout,
                response_limit=PAIR_RESPONSE_LIMIT
                if pair
                else local_vision.RESPONSE_LIMIT,
            )

    async def analyze(self, image: PreparedImage, _locale: Locale) -> dict:
        prepared = _checked_image(image)
        payload = await self._execute(prepared.clip.data)
        start = monotonic()
        scores = parse_scores(payload, cpu=self.cpu)
        output = await asyncio.to_thread(_suggestions, prepared, scores)
        local_vision.TIMING.debug(
            "vision parent output_validation %d ms", round((monotonic() - start) * 1000)
        )
        return output

    async def embed(self, image: PreparedImage, text: str) -> WorkerEmbeddings:
        if self.cpu:
            raise AnalysisProcessingError("PROVIDER_UNAVAILABLE")
        description = text.encode("utf-8")
        if not 1 <= len(description) <= TEXT_LIMIT:
            raise AnalysisProcessingError("MODEL_OUTPUT_INVALID")
        payload = await self._execute(_checked_clip(image) + description, pair=True)
        return self._parse_pair(local_vision.worker_response(payload))

    def _parse_pair(self, payload: object) -> WorkerEmbeddings:
        try:
            result = WorkerEmbeddings.model_validate(payload)
        except ValidationError:
            raise AnalysisProcessingError("MODEL_OUTPUT_INVALID") from None
        if result.profile_id != PAIR_PROFILE:
            raise AnalysisProcessingError("MODEL_OUTPUT_INVALID")
        return result


def configured_runtime(settings: Settings) -> HybridVision:
    try:
        return HybridVision(
            *local_vision.configured_paths(settings, WORKER, MODEL_REVISION),
            cpu=settings.local_vision_runtime == "cpu-v5",
        )
    except (OSError, ValueError, RuntimeError):
        raise RuntimeError(
            "Invalid isolated local vision configuration or model artifacts."
        ) from None


def analyzer(runtime: HybridVision) -> Analyzer:
    return Analyzer(
        model=ModelSummary(
            provider=CPU_PROVIDER if runtime.cpu else "local-openclip-hybrid",
            model_id=MODEL_ID,
            model_revision=MODEL_REVISION,
            prompt_version=VERSION,
            schema_version="hybrid-visible-v1",
            preprocessing_version=VISION_VERSION,
        ),
        notice_version=NOTICE_VERSION,
        external=False,
        analyze=runtime.analyze,
        processor_profile=CLIP_VERSION,
        prepare_input=prepare_hybrid_image,
        colour_profile=colour_extraction.VERSION,
    )


def configure(settings: Settings) -> Analyzer:
    return analyzer(configured_runtime(settings))
