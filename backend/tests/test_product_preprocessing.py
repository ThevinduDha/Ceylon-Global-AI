import hashlib
from contextlib import closing
from dataclasses import replace
from io import BytesIO
from uuid import uuid4

import pytest
from PIL import Image, ImageDraw, ImageFilter

from app.modules.products import preprocessing as pipeline
from app.modules.products.service import ProductError


def encoded(image, format_="WEBP", **options):
    with BytesIO() as buffer:
        image.save(
            buffer,
            format_,
            **({"lossless": True} if format_ == "WEBP" else {}),
            **options,
        )
        return buffer.getvalue()


def snapshot(data, size):
    return pipeline.ImageSnapshot(
        uuid4(), uuid4(), 3, uuid4(), *size, len(data), hashlib.sha256(data).digest()
    )


@pytest.mark.parametrize(
    ("source_size", "expected"),
    [((480, 320), (480, 320)), ((1920, 363), (1024, 194)), ((363, 1920), (194, 1024))],
)
def test_vision_output_aspect_size_and_hashes(source_size, expected):
    with Image.new("RGB", source_size, "indigo") as photo:
        data = encoded(photo)
    source = snapshot(data, source_size)
    first = pipeline.prepare_image(data, source)
    assert first == pipeline.prepare_image(data, source)
    assert (
        first.source == source
        and first.original_sha256 == hashlib.sha256(data).digest()
    )
    assert first.prepared_sha256 == hashlib.sha256(first.data).digest()
    assert first.version == "product-vision-webp-v1"
    assert first.size == expected and len(first.data) <= pipeline.OUTPUT_LIMIT
    assert first.quality.aspect_ratio == max(source_size) / min(source_size)
    assert max(first.quality.sample_size) <= 256
    with Image.open(BytesIO(first.data)) as output:
        output.load()
        assert (
            output.format == "WEBP" and output.mode == "RGB" and output.size == expected
        )
    assert hashlib.sha256(data).digest() == source.expected_sha256


def test_first_read_records_actual_hash_and_subsequent_hash_mismatch_fails():
    with Image.new("RGB", (320, 320), "blue") as photo:
        data = encoded(photo)
    known = snapshot(data, photo.size)
    first = pipeline.prepare_image(data, replace(known, expected_sha256=None))
    assert first.original_sha256 == known.expected_sha256
    with pytest.raises(ProductError, match="IMAGE_INVALID"):
        pipeline.prepare_image(data, replace(known, expected_sha256=b"x" * 32))


@pytest.mark.parametrize(
    "mode",
    [
        "missing",
        "corrupt",
        "truncated",
        "png",
        "oversized",
        "long_edge",
        "wrong_dimensions",
        "wrong_length",
        "animated",
        "orientation",
    ],
)
def test_invalid_stored_images_are_safely_rejected(mode):
    with (
        Image.new("RGB", (320, 320), "blue") as photo,
        Image.new("RGB", (320, 320), "red") as alternate,
    ):
        size = photo.size
        data = encoded(photo)
        if mode == "missing":
            data = b""
        elif mode == "corrupt":
            data = b"RIFF\x0c\x00\x00\x00WEBPVP8 \x00\x00\x00\x00"
        elif mode == "truncated":
            data = data[:-1]
        elif mode == "png":
            data = encoded(photo, "PNG")
        elif mode == "oversized":
            data += b"0" * pipeline.OUTPUT_LIMIT
        elif mode == "long_edge":
            size = (1921, 80)
            with Image.new("RGB", size) as overlong:
                data = encoded(overlong)
        elif mode == "wrong_dimensions":
            size = (319, 320)
        elif mode == "animated":
            data = encoded(photo, save_all=True, append_images=[alternate], duration=40)
        elif mode == "orientation":
            exif = Image.Exif()
            exif[274] = 6
            data = encoded(photo, exif=exif)
    source = snapshot(data, size)
    if mode == "wrong_length":
        source = replace(source, byte_size=source.byte_size + 1)
    with pytest.raises(ProductError) as error:
        pipeline.prepare_image(data, source)
    assert error.value.error[0] == (
        "IMAGE_UNAVAILABLE" if mode == "missing" else "IMAGE_INVALID"
    )


@pytest.mark.parametrize("limit", ["pixel_limit", "pillow_bomb"])
def test_pixel_guards_run_before_preparation(monkeypatch, limit):
    with Image.new("RGB", (100, 100)) as photo:
        data = encoded(photo)
    if limit == "pixel_limit":
        monkeypatch.setattr(pipeline, "PIXEL_LIMIT", 9000)
    else:
        monkeypatch.setattr(Image, "MAX_IMAGE_PIXELS", 4000)
    with pytest.raises(ProductError, match="IMAGE_INVALID"):
        pipeline.prepare_image(data, snapshot(data, (100, 100)))


def test_alpha_compositing_and_metadata_stripping():
    with Image.new("RGBA", (330, 330), (15, 20, 30, 0)) as photo:
        ImageDraw.Draw(photo).rectangle((80, 80, 250, 250), fill=(10, 15, 20, 255))
        exif = Image.Exif()
        exif[274] = 1
        exif[315] = "Fictional author"
        data = encoded(
            photo, exif=exif, xmp=b"fictional metadata", icc_profile=b"synthetic ICC"
        )
    prepared = pipeline.prepare_image(data, snapshot(data, (330, 330)))
    with Image.open(BytesIO(prepared.data)) as output:
        output.load()
        assert output.mode == "RGB"
        assert not output.info.keys() & {"exif", "icc_profile", "xmp"}
        assert all(abs(channel - 240) < 5 for channel in output.getpixel((10, 10)))
        assert max(output.getpixel((165, 165))) < 30


@pytest.mark.parametrize(
    ("brightness", "warning"),
    [
        (15, "potential_underexposure"),
        (244, "potential_overexposure"),
        (120, "low_contrast"),
    ],
)
def test_quality_flags_keep_valid_plain_and_dark_textiles(brightness, warning):
    size = (380, 320)
    with Image.new("RGB", size, (brightness,) * 3) as photo:
        data = encoded(photo)
    result = pipeline.prepare_image(data, snapshot(data, size))
    assert {warning, "potential_blur", "low_contrast", "nearly_uniform"} <= set(
        result.quality.warnings
    )
    assert result.quality.mean_luminance == brightness
    assert result.quality.laplacian_variance == 0
    assert result.data


def test_sharp_edges_and_blur_produce_distinct_measurements():
    size = (256, 256)
    with Image.new("RGB", size) as photo:
        painter = ImageDraw.Draw(photo)
        for x in range(0, size[0], 16):
            painter.rectangle((x, 0, x + 7, size[1]), fill="white")
        sharp = encoded(photo)
        with closing(photo.filter(ImageFilter.GaussianBlur(6))) as blurred:
            soft = encoded(blurred)
    sharp_quality = pipeline.prepare_image(sharp, snapshot(sharp, size)).quality
    soft_quality = pipeline.prepare_image(soft, snapshot(soft, size)).quality
    assert "potential_blur" not in sharp_quality.warnings
    assert "potential_blur" in soft_quality.warnings


def test_clip_profile_matches_canonical_bicubic_resize_and_center_crop():
    size = (1500, 301)
    with Image.new("RGB", size, "yellow") as photo:
        ImageDraw.Draw(photo).rectangle((525, 0, 975, 301), fill="blue")
        data = encoded(photo)
        with (
            photo.resize((1116, 224), Image.Resampling.BICUBIC) as reference,
            reference.crop((446, 0, 670, 224)) as expected,
        ):
            expected_bytes = expected.tobytes()
    prepared = pipeline.prepare_image(
        data, snapshot(data, size), profile="laion-vit-b32"
    )
    assert prepared.data == expected_bytes
    assert prepared.size == (224, 224) and len(prepared.data) == 224 * 224 * 3
    assert (
        prepared.format == "rgb8-hwc" and prepared.version == "laion-vit-b32-224-rgb-v1"
    )
    assert pipeline.CLIP_MEAN == (0.48145466, 0.4578275, 0.40821073)
    assert pipeline.CLIP_STD == (0.26862954, 0.26130258, 0.27577711)
    assert "extreme_aspect_ratio" in prepared.quality.warnings


def test_clip_caps_intermediate_resize_without_rejecting_vision_input():
    size = (500, 10)
    with Image.new("RGB", size) as photo:
        data = encoded(photo)
    source = snapshot(data, size)
    assert pipeline.prepare_image(data, source).size == size
    with pytest.raises(ProductError, match="IMAGE_INVALID"):
        pipeline.prepare_image(data, source, profile="laion-vit-b32")


@pytest.mark.parametrize("failed", [False, True])
def test_decoder_is_closed_on_success_and_encoder_failure(monkeypatch, failed):
    size = (320, 320)
    with Image.new("RGB", size) as photo:
        data = encoded(photo)
    decoded = []
    open_image = Image.open

    def capture_open(*args, **kwargs):
        image = open_image(*args, **kwargs)
        decoded.append(image)
        return image

    monkeypatch.setattr(Image, "open", capture_open)
    if failed:
        monkeypatch.setattr(
            pipeline.processing, "encode_bounded_webp", lambda _image: None
        )
        with pytest.raises(ProductError, match="IMAGE_INVALID"):
            pipeline.prepare_image(data, snapshot(data, size))
    else:
        pipeline.prepare_image(data, snapshot(data, size))
    assert len(decoded) == 1
    with pytest.raises(ValueError, match="closed image"):
        decoded[0].getpixel((0, 0))
