from dataclasses import dataclass
from io import BytesIO

from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.product_storage import OUTPUT_LIMIT
from app.modules.products.service import ProductError, invalid

SOURCE_LIMIT = 8 * 1024 * 1024
REQUEST_LIMIT = 9 * 1024 * 1024
PIXEL_LIMIT = 24_000_000
LONG_EDGE = 1920
FORMATS = ("JPEG", "PNG", "WEBP")
# Classify common unsupported formats without opening them in a decoder.
UNSUPPORTED_SIGNATURES = (
    b"GIF87a",
    b"GIF89a",
    b"BM",
    b"II*\x00",
    b"MM\x00*",
    b"\x00\x00\x01\x00",
    b"\x00\x00\x00\x0cjP  \r\n\x87\n",
)
PILLOW_ERRORS = (
    UnidentifiedImageError,
    Image.DecompressionBombError,
    OSError,
    ValueError,
    SyntaxError,
)
PRIVATE_METADATA = {"exif", "icc_profile", "xmp"}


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


def valid_image_shape(
    image: Image.Image, *, min_edge: int, max_edge: int, pixel_limit: int
) -> bool:
    width, height = image.size
    return (
        min(width, height) >= min_edge
        and max(width, height) <= max_edge
        and width * height <= pixel_limit
        and getattr(image, "n_frames", 1) == 1
    )


def encode_bounded_webp(pixels: Image.Image) -> bytes | None:
    for quality in (82, 70, 55):
        with BytesIO() as encoded:
            pixels.save(encoded, format="WEBP", quality=quality, method=4)
            if encoded.tell() <= OUTPUT_LIMIT:
                return encoded.getvalue()
    return None


def normalize_image(data: bytes) -> NormalizedImage:
    if len(data) > SOURCE_LIMIT:
        raise too_large()
    if data.startswith(UNSUPPORTED_SIGNATURES):
        raise unsupported()
    try:
        with Image.open(BytesIO(data), formats=FORMATS) as probe:
            if not valid_image_shape(
                probe, min_edge=320, max_edge=8192, pixel_limit=PIXEL_LIMIT
            ):
                raise invalid()
            probe.verify()
        with Image.open(BytesIO(data), formats=FORMATS) as source:
            source.load()
            has_alpha = "A" in source.getbands() or "transparency" in source.info
            with ImageOps.exif_transpose(source) as oriented:
                oriented.thumbnail((LONG_EDGE, LONG_EDGE), Image.Resampling.LANCZOS)
                with oriented.convert("RGBA" if has_alpha else "RGB") as pixels:
                    pixels.info.clear()
                    result = encode_bounded_webp(pixels)
                    if result is not None:
                        with Image.open(BytesIO(result), formats=["WEBP"]) as verified:
                            verified.load()
                            if (
                                verified.size != pixels.size
                                or verified.info.keys() & PRIVATE_METADATA
                            ):
                                raise invalid()
                        return NormalizedImage(result, pixels.width, pixels.height)
    except PILLOW_ERRORS:
        raise invalid() from None
    raise invalid()
