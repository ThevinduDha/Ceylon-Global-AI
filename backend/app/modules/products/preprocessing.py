"""Deterministic in-memory transforms for authorized stored product photos."""

import hashlib
from contextlib import closing, contextmanager
from dataclasses import dataclass, field
from hmac import compare_digest
from io import BytesIO
from typing import Literal
from uuid import UUID

from PIL import Image, ImageStat

from app.core.product_storage import OUTPUT_LIMIT
from app.modules.products import processing
from app.modules.products.service import ProductError

VISION_VERSION = "product-vision-webp-v1"
VISION_LONG_EDGE = 1024
CLIP_VERSION = "laion-vit-b32-224-rgb-v1"
CLIP_REVISION = "1a25a446712ba5ee05982a381eed697ef9b435cf"
CLIP_SIDE = 224
CLIP_MEAN = (0.48145466, 0.4578275, 0.40821073)
CLIP_STD = (0.26862954, 0.26130258, 0.27577711)
# The upload pipeline's 8192-by-320 ratio fits without a padded variant.
CLIP_RESIZE_PIXEL_LIMIT = 1_500_000
QUALITY_LONG_EDGE = 256
PIXEL_LIMIT = processing.LONG_EDGE**2
MATTE = (240, 240, 240)
Profile = Literal["vision-webp", "laion-vit-b32"]


@dataclass(frozen=True, slots=True)
class ImageSnapshot:
    business_id: UUID
    product_id: UUID
    product_revision: int
    image_id: UUID
    width: int
    height: int
    byte_size: int
    # None is reserved for a first authorized read without a recorded digest.
    expected_sha256: bytes | None


@dataclass(frozen=True, slots=True)
class ImageQuality:
    sample_size: tuple[int, int]
    aspect_ratio: float
    mean_luminance: float
    dark_fraction: float
    bright_fraction: float
    luminance_stddev: float
    laplacian_variance: float | None
    warnings: tuple[str, ...]


@dataclass(frozen=True, slots=True)
class PreparedImage:
    source: ImageSnapshot
    original_sha256: bytes
    data: bytes = field(repr=False)
    prepared_sha256: bytes
    size: tuple[int, int]
    format: Literal["image/webp", "rgb8-hwc"]
    profile: Profile
    version: str
    quality: ImageQuality


@dataclass(frozen=True, slots=True)
class PreparedHybridImage(PreparedImage):
    clip: PreparedImage = field(repr=False)


def invalid_image() -> ProductError:
    return ProductError(422, "IMAGE_INVALID", "Select a usable product photo.")


def _source_digest(data: bytes, snapshot: ImageSnapshot) -> bytes:
    if not data:
        raise ProductError(
            503, "IMAGE_UNAVAILABLE", "The selected image is unavailable."
        )
    if (
        not 12 <= len(data) <= OUTPUT_LIMIT
        or len(data) != snapshot.byte_size
        or data[:4] != b"RIFF"
        or data[8:12] != b"WEBP"
        or int.from_bytes(data[4:8], "little") + 8 != len(data)
    ):
        raise invalid_image()
    digest = hashlib.sha256(data).digest()
    if snapshot.expected_sha256 is not None and not compare_digest(
        digest, snapshot.expected_sha256
    ):
        raise invalid_image()
    return digest


@contextmanager
def _rgb(source: Image.Image):
    if source.mode == "RGB":
        yield source
    elif source.mode == "RGBA":
        with (
            closing(Image.new("RGB", source.size, MATTE)) as canvas,
            closing(source.getchannel("A")) as alpha,
        ):
            canvas.paste(source, mask=alpha)
            yield canvas
    else:
        with closing(source.convert("RGB")) as converted:
            yield converted


def _laplacian_variance(gray: Image.Image) -> float | None:
    width, height = gray.size
    if min(width, height) < 3:
        return None
    values = gray.tobytes()
    count = (width - 2) * (height - 2)
    total = squared = 0
    for row in range(1, height - 1):
        for at in range(row * width + 1, (row + 1) * width - 1):
            delta = (
                values[at - 1]
                + values[at + 1]
                + values[at - width]
                + values[at + width]
                - 4 * values[at]
            )
            total += delta
            squared += delta * delta
    return squared / count - (total / count) ** 2


def _quality(rgb: Image.Image) -> ImageQuality:
    aspect_ratio = max(rgb.size) / min(rgb.size)
    with (
        closing(
            rgb.resize(_fit(rgb.size, QUALITY_LONG_EDGE), Image.Resampling.LANCZOS)
        ) as sample,
        closing(sample.convert("L")) as gray,
    ):
        histogram = gray.histogram()
        stats = ImageStat.Stat(histogram)
        count = gray.width * gray.height
        dark, bright = sum(histogram[:32]) / count, sum(histogram[224:]) / count
        mean, contrast = stats.mean[0], stats.stddev[0]
        blur = _laplacian_variance(gray)
        flags = (
            ("low_resolution", min(rgb.size) < 320),
            ("extreme_aspect_ratio", aspect_ratio > 4),
            ("potential_blur", blur is not None and blur < 40),
            ("potential_underexposure", dark >= 0.80),
            ("potential_overexposure", bright >= 0.80),
            ("low_contrast", contrast < 18),
            ("nearly_uniform", contrast < 5),
        )
        return ImageQuality(
            gray.size,
            aspect_ratio,
            mean,
            dark,
            bright,
            contrast,
            blur,
            tuple(code for code, applies in flags if applies),
        )


def _fit(size: tuple[int, int], limit: int) -> tuple[int, int]:
    scale = min(1, limit / max(size))
    width, height = size
    return max(1, round(width * scale)), max(1, round(height * scale))


def _vision(rgb: Image.Image) -> tuple[bytes, tuple[int, int]]:
    with closing(
        rgb.resize(_fit(rgb.size, VISION_LONG_EDGE), Image.Resampling.LANCZOS)
    ) as prepared:
        prepared.info.clear()
        data = processing.encode_bounded_webp(prepared)
        if data is None:
            raise invalid_image()
        return data, prepared.size


def _clip(rgb: Image.Image) -> bytes:
    short = min(rgb.size)
    width, height = (edge * CLIP_SIDE // short for edge in rgb.size)
    if width * height > CLIP_RESIZE_PIXEL_LIMIT:
        raise invalid_image()
    left, top = (width - CLIP_SIDE) // 2, (height - CLIP_SIDE) // 2
    with (
        closing(rgb.resize((width, height), Image.Resampling.BICUBIC)) as resized,
        closing(
            resized.crop((left, top, left + CLIP_SIDE, top + CLIP_SIDE))
        ) as cropped,
    ):
        return cropped.tobytes()


def prepare_image(
    data: bytes, snapshot: ImageSnapshot, *, profile: Profile = "vision-webp"
) -> PreparedImage:
    """Verify one snapshot and prepare one profile without persisting derivatives."""
    return _prepare_images(data, snapshot, (profile,))[0]


def prepare_hybrid_image(data: bytes, snapshot: ImageSnapshot) -> PreparedHybridImage:
    full, clip = _prepare_images(data, snapshot, ("vision-webp", "laion-vit-b32"))
    return PreparedHybridImage(
        full.source,
        full.original_sha256,
        full.data,
        full.prepared_sha256,
        full.size,
        full.format,
        full.profile,
        full.version,
        full.quality,
        clip,
    )


def _prepare_images(
    data: bytes, snapshot: ImageSnapshot, profiles: tuple[Profile, ...]
) -> tuple[PreparedImage, ...]:
    digest = _source_digest(data, snapshot)
    try:
        with (
            BytesIO(data) as buffer,
            closing(Image.open(buffer, formats=["WEBP"])) as source,
        ):
            if source.size != (
                snapshot.width,
                snapshot.height,
            ) or not processing.valid_image_shape(
                source,
                min_edge=1,
                max_edge=processing.LONG_EDGE,
                pixel_limit=PIXEL_LIMIT,
            ):
                raise invalid_image()
            source.load()
            # Stored WebP pixels were oriented at upload. Conflicting metadata
            # cannot silently rotate the verified snapshot a second time.
            if source.getexif().get(274, 1) != 1:
                raise invalid_image()
            with _rgb(source) as rgb:
                quality = _quality(rgb)
                return tuple(
                    _render_profile(rgb, snapshot, digest, quality, profile)
                    for profile in profiles
                )
    except processing.PILLOW_ERRORS:
        raise invalid_image() from None


def _render_profile(
    rgb: Image.Image,
    snapshot: ImageSnapshot,
    digest: bytes,
    quality: ImageQuality,
    profile: Profile,
) -> PreparedImage:
    if profile == "vision-webp":
        output, size = _vision(rgb)
        format_, version = "image/webp", VISION_VERSION
    elif profile == "laion-vit-b32":
        output, size = _clip(rgb), (CLIP_SIDE, CLIP_SIDE)
        format_, version = "rgb8-hwc", CLIP_VERSION
    else:
        raise ValueError("Unknown product image profile")
    return PreparedImage(
        snapshot,
        digest,
        output,
        hashlib.sha256(output).digest(),
        size,
        format_,
        profile,
        version,
        quality,
    )
