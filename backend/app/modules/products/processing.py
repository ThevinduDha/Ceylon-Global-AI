from dataclasses import dataclass
from io import BytesIO

from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.product_storage import OUTPUT_LIMIT
from app.modules.products.service import ProductError, invalid

SOURCE_LIMIT = 8 * 1024 * 1024
REQUEST_LIMIT = 9 * 1024 * 1024
PIXEL_LIMIT = 24_000_000
LONG_EDGE = 1920
FORMATS = {"JPEG", "PNG", "WEBP"}


@dataclass(frozen=True, slots=True)
class NormalizedImage:
    data: bytes
    width: int
    height: int


def too_large() -> ProductError:
    return ProductError(
        413, "PAYLOAD_TOO_LARGE", "The upload exceeds the allowed size."
    )


def unsupported() -> ProductError:
    return ProductError(
        415, "UNSUPPORTED_MEDIA_TYPE", "Use a supported request or image format."
    )


def normalize_image(data: bytes) -> NormalizedImage:
    if len(data) > SOURCE_LIMIT:
        raise too_large()
    try:
        with Image.open(BytesIO(data)) as probe:
            if probe.format not in FORMATS:
                raise unsupported()
            width, height = probe.size
            if (
                not 320 <= min(width, height)
                or max(width, height) > 8192
                or width * height > PIXEL_LIMIT
                or getattr(probe, "n_frames", 1) != 1
            ):
                raise invalid()
            probe.verify()
        with Image.open(BytesIO(data), formats=list(FORMATS)) as source:
            source.load()
            has_alpha = "A" in source.getbands() or "transparency" in source.info
            with ImageOps.exif_transpose(source) as oriented:
                oriented.thumbnail((LONG_EDGE, LONG_EDGE), Image.Resampling.LANCZOS)
                with oriented.convert("RGBA" if has_alpha else "RGB") as pixels:
                    pixels.info.clear()
                    for quality in (82, 70, 55):
                        with BytesIO() as encoded:
                            pixels.save(
                                encoded, format="WEBP", quality=quality, method=4
                            )
                            if encoded.tell() <= OUTPUT_LIMIT:
                                result = encoded.getvalue()
                                with Image.open(
                                    BytesIO(result), formats=["WEBP"]
                                ) as verified:
                                    verified.load()
                                    if (
                                        verified.size != pixels.size
                                        or verified.info.keys()
                                        & {"exif", "icc_profile", "xmp"}
                                    ):
                                        raise invalid()
                                return NormalizedImage(
                                    result, pixels.width, pixels.height
                                )
    except (
        UnidentifiedImageError,
        Image.DecompressionBombError,
        OSError,
        ValueError,
        SyntaxError,
    ):
        raise invalid() from None
    raise invalid()
