import asyncio
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from io import BytesIO
from uuid import uuid4

import httpx
import pytest
from fastapi import Request
from fastapi.testclient import TestClient
from PIL import Image
from pydantic import SecretStr, ValidationError

from app.api.routes import products
from app.core.admission import AdmissionError
from app.core.config import Settings
from app.core.product_storage import ProductStorage, StorageFailure
from app.main import create_app
from app.modules.products import media, service
from app.modules.products.processing import (
    REQUEST_LIMIT,
    SOURCE_LIMIT,
    NormalizedImage,
    normalize_image,
)
from app.schemas.product import ProductInput, ProductQuery

BASE = {"name": "Artisan batik", "category": "apparel", "craft_type": "batik"}


def source_image(format="PNG", size=(520, 320), *, animated=False, metadata=False):
    with Image.new("RGB", size, "seagreen") as image, BytesIO() as stream:
        options = {}
        if metadata:
            exif = Image.Exif()
            exif[274] = 6
            exif[34853] = {1: "N", 3: "E"}
            options.update(
                exif=exif, xmp=b"synthetic xmp", icc_profile=b"Dropped profile"
            )
        if animated:
            with Image.new("RGB", size, "red") as second:
                image.save(
                    stream,
                    format,
                    save_all=True,
                    append_images=[second],
                    duration=120,
                    **options,
                )
        else:
            image.save(stream, format, **options)
        return stream.getvalue()


def test_product_normalizes_unicode_decimal_and_codes():
    form = ProductInput.model_validate(
        {
            **BASE,
            "name": "  Cafe\u0301 බතික් துணி  ",
            "description": " පළමු\r\nவரி ",
            "materials": ["silk", "cotton"],
            "selling_price": "0",
            "currency": "LKR",
        }
    )
    assert form.name == "Café බතික් துணி"
    assert form.description == "පළමු\nவரி"
    assert form.materials == ["cotton", "silk"]
    assert form.selling_price == "0.00"
    assert form.production_cost is None
    assert dict(zip(service.INPUT, service.values(form), strict=True))[
        "selling_price"
    ].is_zero()


@pytest.mark.parametrize(
    "fields",
    [
        {"name": ""},
        {"name": "line\nline"},
        {"name": "\ud800"},
        {"name": "unsafe\x00"},
        {"category": "unknown"},
        {"owner_id": "client"},
        {"revision": 1},
        {"materials": ["silk", "silk"]},
        {"materials": None},
        {"selling_price": 0, "currency": "LKR"},
        {"selling_price": "1.111", "currency": "LKR"},
        {"selling_price": "0"},
        {"currency": "USD"},
        {"length": "0", "dimension_unit": "cm"},
        {"minimum_order_quantity": True},
        {"lead_time_days": 366},
    ],
)
def test_product_strict_fields(fields):
    with pytest.raises(ValidationError):
        ProductInput.model_validate({**BASE, **fields})


@pytest.mark.parametrize("format", ["JPEG", "PNG", "WEBP"])
def test_normalization_supported_formats(format):
    normalized = normalize_image(source_image(format))
    with Image.open(BytesIO(normalized.data)) as output:
        assert output.format == "WEBP"
        assert output.size == (520, 320)


@pytest.mark.parametrize("format", ["BMP", "GIF", "TIFF"])
def test_unsupported_images_are_rejected_before_decoder_dispatch(format, monkeypatch):
    data = source_image(format)

    def unexpected_open(*args, **kwargs):
        pytest.fail("An unsupported image reached Pillow")

    monkeypatch.setattr(Image, "open", unexpected_open)
    with pytest.raises(service.ProductError) as error:
        normalize_image(data)
    assert error.value.status == 415


def test_normalization_corrects_orientation_and_removes_source_metadata():
    normalized = normalize_image(source_image("WEBP", (2400, 320), metadata=True))
    with Image.open(BytesIO(normalized.data)) as output:
        assert output.size == (256, 1920)
        assert not output.getexif()
        assert not output.info.keys() & {"xmp", "exif", "icc_profile", "comment"}
        assert b"synthetic xmp" not in normalized.data
        assert len(normalized.data) <= 2 * 1024 * 1024


@pytest.mark.parametrize(
    ("case", "status"),
    [
        ("corrupt", 422),
        ("truncated", 422),
        ("unsupported", 415),
        ("animated", 422),
        ("small_edge", 422),
        ("long_edge", 422),
        ("too_many_pixels", 422),
        ("large_file", 413),
    ],
)
def test_invalid_image_content(case, status):
    factories = {
        "corrupt": lambda: b"not an image",
        "truncated": lambda: source_image("JPEG")[:-24],
        "unsupported": lambda: source_image("GIF"),
        "animated": lambda: source_image("WEBP", animated=True),
        "small_edge": lambda: source_image(size=(800, 319)),
        "long_edge": lambda: source_image(size=(8193, 320)),
        "too_many_pixels": lambda: source_image(size=(6000, 4100)),
        "large_file": lambda: b"0" * (SOURCE_LIMIT + 1),
    }
    with pytest.raises(service.ProductError) as error:
        normalize_image(factories[case]())
    assert error.value.status == status


def test_cursor_requires_bound_filter_and_valid_encoding():
    row = {"id": uuid4(), "updated_at": datetime.now(timezone.utc)}
    query = ProductQuery(q="Batik")
    token = service._encode_cursor(query, row, "updated_at")
    assert service._read_cursor(query.model_copy(update={"cursor": token})) == (
        row["updated_at"],
        row["id"],
    )
    for updates in (
        {"q": "other", "cursor": token},
        {"cursor": "unexpected!"},
        {"cursor": "W10"},
    ):
        with pytest.raises(service.ProductError):
            service._read_cursor(query.model_copy(update=updates))


@pytest.mark.parametrize("length", [None, b"10"])
def test_stream_uses_actual_bytes_even_with_missing_or_false_length(length):
    async def consume():
        sent = False

        async def receive():
            nonlocal sent
            assert not sent
            sent = True
            return {"type": "http.request", "body": b"0" * (REQUEST_LIMIT + 1)}

        headers = [] if length is None else [(b"content-length", length)]
        request = Request({"type": "http", "headers": headers}, receive)
        return [
            chunk async for chunk in products.bounded_chunks(request, REQUEST_LIMIT)
        ]

    with pytest.raises(service.ProductError) as error:
        asyncio.run(consume())
    assert error.value.status == 413


def test_openapi_has_all_private_product_operations_and_media_content():
    schema = create_app(Settings(_env_file=None)).openapi()
    methods = {
        "/me/products": {"get", "post"},
        "/me/products/{product_id}": {"get", "put"},
        "/me/products/{product_id}/status": {"put"},
        "/me/products/{product_id}/images": {"post", "put"},
        "/me/products/{product_id}/images/{image_id}": {"get", "put", "delete"},
        "/me/products/{product_id}/ai-analyses": {"get", "post"},
        "/me/products/{product_id}/ai-analyses/{analysis_id}": {"get"},
        "/me/products/{product_id}/ai-analyses/{analysis_id}/review": {"put"},
        "/me/products/{product_id}/ai-analyses/{analysis_id}/confirm": {"post"},
        "/me/products/{product_id}/ai-embeddings": {"get", "post"},
        "/me/products/{product_id}/market-intelligence/availability": {"get"},
        "/me/products/{product_id}/market-intelligence/matches": {"post"},
        "/me/products/{product_id}/market-intelligence/pricing": {"post"},
        "/me/products/{product_id}/market-intelligence/gaps": {"post"},
        "/me/products/{product_id}/export-readiness/availability": {"get"},
        "/me/products/{product_id}/export-readiness/assessment": {"post"},
    }
    assert {
        path: set(ops)
        for path, ops in schema["paths"].items()
        if path.startswith("/me/products")
    } == methods
    images = schema["paths"]["/me/products/{product_id}/images/{image_id}"]
    assert "image/webp" in images["get"]["responses"]["200"]["content"]
    assert "multipart/form-data" in images["put"]["requestBody"]["content"]
    assert set(schema["paths"]["/me/portfolio"]) == {"get", "post", "put"}
    assert set(schema["paths"]["/me/portfolio/preview"]) == {"get"}
    assert set(schema["paths"]["/me/portfolio/publish"]) == {"post"}
    assert set(schema["paths"]["/me/portfolio/unpublish"]) == {"post"}
    public = schema["paths"]["/public/portfolios/{slug}/images/{asset_id}"]
    assert "image/webp" in public["get"]["responses"]["200"]["content"]


@pytest.mark.parametrize("status", [401, 403, 503])
def test_admission_precedes_body_and_database(monkeypatch, status):
    async def deny(_):
        raise AdmissionError(status)

    monkeypatch.setattr(products, "admitted_identity", deny)
    with TestClient(create_app(Settings(_env_file=None))) as client:
        response = client.post("/me/products", content=b"unvalidated private input")
    assert response.status_code == status
    assert response.headers["cache-control"] == "private, no-store"
    assert "unvalidated" not in response.text


def test_storage_only_accepts_canonical_fixed_bucket_paths():
    calls = []
    # No real provider credential is used in the isolated transport test.
    secret = SecretStr("sb_secret_" + "synthetic" * 3)

    def transport(request):
        calls.append(request)
        return httpx.Response(200)

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(transport)) as http:
            adapter = ProductStorage(http, secret)
            with pytest.raises(StorageFailure):
                await adapter.upload("../any-bucket/unsafe.webp", b"bytes")
            key = "/".join(str(uuid4()) for _ in range(3)) + ".webp"
            await adapter.upload(key, b"bytes")
            await adapter.remove(key)

    asyncio.run(run())
    assert len(calls) == 2
    assert all(
        req.url.host == "127.0.0.1" and "/product-images" in req.url.path
        for req in calls
    )
    assert calls[0].headers["x-upsert"] == "false"


@pytest.mark.parametrize("definitive", [True, False])
def test_failed_upload_retires_only_definitive_reservation(monkeypatch, definitive):
    events = []

    @asynccontextmanager
    async def scope():
        events.append("begin")
        yield None, None
        events.append("commit")

    async def product(*args):
        return {}

    async def preflight(*args):
        return None

    async def reservation(*args):
        events.append("reserved")
        return {"id": "image", "object_key": "reserved-path"}

    async def retire(*args):
        events.append("retired-pending")

    class Storage:
        async def upload(self, key, data):
            assert events[-1] == "commit"
            events.append("upload-failed")
            raise StorageFailure(definitive=definitive)

    monkeypatch.setattr(service, "owned_product", product)
    monkeypatch.setattr(media, "preflight", preflight)
    monkeypatch.setattr(media, "reserve", reservation)
    monkeypatch.setattr(media, "retire", retire)
    monkeypatch.setattr(
        media, "normalize_image", lambda _: NormalizedImage(b"webp", 320, 320)
    )
    with pytest.raises(StorageFailure):
        asyncio.run(
            media.upload_image(
                scope,
                Storage(),
                uuid4(),
                media.Upload(b"source", 1, None, uuid4(), None),
                asyncio.Semaphore(1),
            )
        )
    assert ("retired-pending" in events) == definitive


def test_finalization_failure_leaves_object_and_reservation_for_reconciliation(
    monkeypatch,
):
    object_written = asyncio.Event()

    @asynccontextmanager
    async def scope():
        yield None, None

    async def product(*args):
        return {}

    async def preflight(*args):
        return None

    async def reservation(*args):
        return {"id": "image", "object_key": "reserved-path"}

    async def finalize(*args):
        assert object_written.is_set()
        raise RuntimeError("Injected database finalization failure")

    async def retire(*args):
        pytest.fail("An uncertain finalization must not retire or delete the candidate")

    class Storage:
        async def upload(self, key, data):
            object_written.set()

    monkeypatch.setattr(service, "owned_product", product)
    monkeypatch.setattr(media, "preflight", preflight)
    monkeypatch.setattr(media, "reserve", reservation)
    monkeypatch.setattr(media, "finalize", finalize)
    monkeypatch.setattr(media, "retire", retire)
    monkeypatch.setattr(
        media, "normalize_image", lambda _: NormalizedImage(b"webp", 320, 320)
    )
    with pytest.raises(RuntimeError, match="Injected database finalization failure"):
        asyncio.run(
            media.upload_image(
                scope,
                Storage(),
                uuid4(),
                media.Upload(b"source", 1, None, uuid4(), None),
                asyncio.Semaphore(1),
            )
        )


def test_concurrent_retry_checks_pending_before_decoding_again(monkeypatch):
    async def run():
        lock = asyncio.Lock()
        wrote = asyncio.Event()
        continue_upload = asyncio.Event()
        reserved = False
        decoded = []

        @asynccontextmanager
        async def scope():
            async with lock:
                yield None, None

        async def product(*args):
            return {}

        async def preflight(*args):
            assert lock.locked()
            if reserved:
                raise media.pending()

        async def reserve(*args):
            nonlocal reserved
            assert lock.locked()
            reserved = True
            return {"id": "image", "object_key": "reserved-path"}

        async def finalize(*args):
            assert lock.locked()
            return "finalized"

        def normalize(data):
            decoded.append(data)
            return NormalizedImage(b"webp", 320, 320)

        class Storage:
            async def upload(self, key, data):
                assert not lock.locked()
                wrote.set()
                await continue_upload.wait()

        monkeypatch.setattr(service, "owned_product", product)
        monkeypatch.setattr(media, "preflight", preflight)
        monkeypatch.setattr(media, "reserve", reserve)
        monkeypatch.setattr(media, "finalize", finalize)
        monkeypatch.setattr(media, "normalize_image", normalize)
        args = (
            scope,
            Storage(),
            uuid4(),
            media.Upload(b"source", 1, None, uuid4(), None),
            asyncio.Semaphore(1),
        )
        first = asyncio.create_task(media.upload_image(*args))
        await asyncio.wait_for(wrote.wait(), timeout=2)
        try:
            with pytest.raises(service.ProductError) as error:
                await media.upload_image(*args)
            assert error.value.error[0] == "REQUEST_IN_PROGRESS"
        finally:
            continue_upload.set()
            assert await first == ("finalized", True)
        assert decoded == [b"source"]

    asyncio.run(run())
