"""Opt-in OpenCLIP and deterministic palette suggestions for private products."""

import asyncio
import hashlib
from pathlib import Path
from typing import Annotated, Literal

from pydantic import Field, ValidationError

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


def parse_scores(payload: bytes) -> WorkerScores:
    try:
        result = WorkerScores.model_validate(local_vision.worker_response(payload))
    except ValidationError:
        raise AnalysisProcessingError("MODEL_OUTPUT_INVALID") from None
    if (
        result.text_count != TEXT_COUNT
        or result.scores.keys() != (CATEGORIES | PATTERNS).keys()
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
        or image.clip.version != CLIP_VERSION
        or image.clip.format != "rgb8-hwc"
        or image.clip.profile != "laion-vit-b32"
        or image.clip.size != (CLIP_SIDE, CLIP_SIDE)
        or len(image.clip.data) != CLIP_SIDE * CLIP_SIDE * 3
        or hashlib.sha256(image.clip.data).digest() != image.clip.prepared_sha256
    ):
        raise AnalysisProcessingError("IMAGE_INVALID")
    return image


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
    def __init__(self, python: Path, model_dir: Path):
        self.python = python
        self.model_dir = model_dir
        self.identity = local_vision._verify_artifacts(model_dir, ARTIFACTS)
        self.slot = asyncio.Lock()

    async def analyze(self, image: PreparedImage, _locale: Locale) -> dict:
        prepared = _checked_image(image)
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
            payload = await local_vision.run_worker(
                [str(self.python), "-I", str(WORKER), str(self.model_dir)],
                prepared.clip.data,
                local_vision.WORKER_TIMEOUT,
            )
            scores = parse_scores(payload)
            return await asyncio.to_thread(_suggestions, prepared, scores)


def configure(settings: Settings) -> Analyzer:
    try:
        runtime = HybridVision(
            *local_vision.configured_paths(settings, WORKER, MODEL_REVISION)
        )
    except (OSError, ValueError, RuntimeError):
        raise RuntimeError(
            "Invalid isolated local vision configuration or model artifacts."
        ) from None
    return Analyzer(
        model=ModelSummary(
            provider="local-openclip-hybrid",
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
