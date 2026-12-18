"""Private catalogue and product image HTTP boundary."""

import logging
import re
from contextlib import asynccontextmanager
from time import monotonic
from uuid import UUID

from fastapi import APIRouter, Request
from fastapi.routing import APIRoute
from pydantic import BaseModel, ValidationError
from python_multipart import MultipartParser
from python_multipart.exceptions import MultipartParseError
from python_multipart.multipart import parse_options_header
from starlette.requests import ClientDisconnect
from starlette.responses import Response, StreamingResponse

from app.api.protected import admitted_identity, failure, reply
from app.core.admission import AdmissionError
from app.core.product_storage import (
    ProductStorage,
    StorageFailure,
    StorageObjectMissing,
)
from app.core.profile_database import ProfileDatabaseError, profile_transaction
from app.modules.products import media, service
from app.modules.products.processing import (
    REQUEST_LIMIT,
    SOURCE_LIMIT,
    too_large,
    unsupported,
)
from app.schemas.product import (
    ImageMutation,
    ImageOrder,
    ProductDetail,
    ProductInput,
    ProductMutation,
    ProductPage,
    ProductQuery,
    ReplaceProduct,
    StatusChange,
    canonical_id,
    canonical_text,
)

logger = logging.getLogger(__name__)
ERRORS = {
    status: {"description": description}
    for status, description in (
        (401, "Authentication required"),
        (403, "Session ineligible"),
        (404, "Resource unavailable"),
        (409, "Account, revision or request conflict"),
        (413, "Request too large"),
        (415, "Unsupported content"),
        (422, "Invalid input"),
        (429, "Upload capacity exhausted"),
        (500, "Unexpected failure"),
        (503, "Required service unavailable"),
    )
}


class ProtectedProductRoute(APIRoute):
    def get_route_handler(self):
        route = super().get_route_handler()

        async def protected(request: Request):
            try:
                admission_started = monotonic()
                request.state.product_owner = await admitted_identity(request)
                request.state.product_admission_seconds = (
                    monotonic() - admission_started
                )
                return await route(request)
            except service.ProductError as exc:
                response = failure(exc.status, exc.error)
                if exc.error[0] in {"RATE_LIMITED", "REQUEST_IN_PROGRESS"}:
                    response.headers["Retry-After"] = "2"
                return response
            except AdmissionError as exc:
                return failure(exc.status)
            except StorageObjectMissing:
                exc = service.missing()
                return failure(exc.status, exc.error)
            except (ProfileDatabaseError, StorageFailure):
                return failure(503)
            except (ValidationError, ClientDisconnect, ValueError, RecursionError):
                exc = service.invalid()
                return failure(exc.status, exc.error)
            except Exception:  # noqa: BLE001 - keep internal details out of responses and logs
                logger.error("Unexpected product operation failure")
                return failure(500)

        return protected


router = APIRouter(
    prefix="/me/products", route_class=ProtectedProductRoute, responses=ERRORS
)


@asynccontextmanager
async def scoped(request: Request, *, lock: bool = False):
    owner = request.state.product_owner
    trace = getattr(request.state, "vision_trace", None)
    pool = await request.app.state.get_profile_pool()
    async with profile_transaction(pool, owner) as connection:
        if trace:
            trace("db_acquired_and_bound")
        business = await service.business(connection, owner, lock=lock)
        if trace:
            trace("business_ownership")
        yield connection, business


def response(model: BaseModel, status: int = 200):
    return reply(model.model_dump(mode="json"), status)


def content_type(request: Request):
    values = request.headers.getlist("content-type")
    encoding = request.headers.getlist("content-encoding")
    if len(values) != 1 or encoding not in ([], ["identity"]):
        raise unsupported()
    return parse_options_header(values[0])


async def bounded_chunks(request: Request, maximum: int):
    count = 0
    async for chunk in request.stream():
        count += len(chunk)
        if count > maximum:
            raise too_large()
        if chunk:
            yield chunk


async def json_input(request: Request, model: type[BaseModel]):
    if content_type(request)[0] != b"application/json":
        raise unsupported()
    body = bytearray()
    async for chunk in bounded_chunks(request, 32 * 1024):
        body.extend(chunk)
    return model.model_validate_json(body)


def idempotency_key(request: Request) -> UUID:
    keys = request.headers.getlist("idempotency-key")
    if len(keys) != 1:
        raise service.invalid()
    return canonical_id(keys[0], version=4)


def single_query(request: Request, fields: set[str]):
    data = {}
    for name, value in request.query_params.multi_items():
        if name not in fields or name in data:
            raise service.invalid()
        data[name] = value
    return data


def integer(value: str) -> int:
    if not re.fullmatch("[0-9]{1,10}", value):
        raise service.invalid()
    return int(value)


def json_schema(model: type[BaseModel]):
    schema = model.model_json_schema()
    # Handlers read bounded streams after admission. Inline local Pydantic
    # definitions so the manually described request schemas resolve in OpenAPI.
    definitions = schema.pop("$defs", {})

    def inline(value):
        if isinstance(value, list):
            return [inline(item) for item in value]
        if isinstance(value, dict):
            if ref := value.get("$ref"):
                return inline(definitions[ref.split("/")[-1]])
            return {key: inline(item) for key, item in value.items()}
        return value

    return {
        "requestBody": {
            "required": True,
            "content": {"application/json": {"schema": inline(schema)}},
        }
    }


IDEMPOTENCY = {
    "name": "Idempotency-Key",
    "in": "header",
    "required": True,
    "schema": {"type": "string", "format": "uuid"},
}
UPLOAD_SCHEMA = {
    "parameters": [IDEMPOTENCY],
    "requestBody": {
        "required": True,
        "content": {
            "multipart/form-data": {
                "schema": {
                    "type": "object",
                    "required": ["file", "expected_revision"],
                    "additionalProperties": False,
                    "properties": {
                        "file": {"type": "string", "format": "binary"},
                        "expected_revision": {
                            "type": "integer",
                            "minimum": 1,
                            "maximum": 2_147_483_647,
                        },
                        "alt_text": {"type": "string", "maxLength": 160},
                    },
                }
            }
        },
    },
}


class UploadParts:
    def __init__(self):
        self.parts: dict[bytes, bytearray] = {}
        self.headers: dict[bytes, bytes] = {}
        self.header_name = bytearray()
        self.header_value = bytearray()
        self.name = b""
        self.ended = False

    def on_part_begin(self):
        self.headers.clear()
        self.name = b""

    def _header(self, destination: bytearray, data: bytes, start: int, end: int):
        if len(destination) + end - start > 2048:
            raise service.invalid()
        destination.extend(data[start:end])

    def on_header_field(self, data, start, end):
        self._header(self.header_name, data, start, end)

    def on_header_value(self, data, start, end):
        self._header(self.header_value, data, start, end)

    def on_header_end(self):
        name = bytes(self.header_name).lower()
        if (
            name not in {b"content-disposition", b"content-type"}
            or name in self.headers
        ):
            raise service.invalid()
        self.headers[name] = bytes(self.header_value)
        self.header_name.clear()
        self.header_value.clear()

    def on_headers_finished(self):
        form, options = parse_options_header(
            self.headers.get(b"content-disposition", b"")
        )
        name = options.get(b"name", b"")
        if (
            form != b"form-data"
            or name not in {b"file", b"expected_revision", b"alt_text"}
            or name in self.parts
            or (b"filename" in options) != (name == b"file")
        ):
            raise service.invalid()
        self.name = name
        self.parts[name] = bytearray()

    def on_part_data(self, data, start, end):
        part = self.parts[self.name]
        limit = SOURCE_LIMIT if self.name == b"file" else 2048
        if len(part) + end - start > limit:
            raise too_large()
        part.extend(data[start:end])

    def on_end(self):
        self.ended = True


async def read_upload(request: Request, target: UUID | None) -> media.Upload:
    mime, params = content_type(request)
    if mime != b"multipart/form-data":
        raise unsupported()
    boundary = params.get(b"boundary", b"")
    if not re.fullmatch(
        rb"[0-9A-Za-z'()+_,./:=?-][0-9A-Za-z'()+_,./:=? -]{0,69}", boundary
    ) or boundary.endswith(b" "):
        raise service.invalid()
    key = idempotency_key(request)
    parts = UploadParts()
    parser = MultipartParser(
        boundary,
        {
            name: getattr(parts, name)
            for name in (
                "on_part_begin",
                "on_header_field",
                "on_header_value",
                "on_header_end",
                "on_headers_finished",
                "on_part_data",
                "on_end",
            )
        },
    )
    try:
        async for chunk in bounded_chunks(request, REQUEST_LIMIT):
            parser.write(chunk)
        parser.finalize()
    except MultipartParseError:
        raise service.invalid() from None
    if not parts.ended or not {b"file", b"expected_revision"} <= parts.parts.keys():
        raise service.invalid()
    revision = integer(parts.parts[b"expected_revision"].decode("ascii"))
    if not 1 <= revision <= 2_147_483_647:
        raise service.invalid()
    alt = canonical_text(parts.parts.get(b"alt_text", b"").decode("utf-8"), 160)
    return media.Upload(bytes(parts.parts[b"file"]), revision, alt, key, target)


def storage(request: Request) -> ProductStorage:
    settings = request.app.state.settings
    if settings.staging_enabled:
        return ProductStorage(
            request.app.state.auth_http,
            settings.staging_storage_secret,
            settings.supabase_url,
        )
    return ProductStorage(
        request.app.state.auth_http, settings.local_product_storage_secret
    )


@router.get(
    "",
    response_model=ProductPage,
    openapi_extra={
        "parameters": [
            {"name": field, "in": "query", "required": False, "schema": schema}
            for field, schema in ProductQuery.model_json_schema()["properties"].items()
        ]
    },
)
async def list_products(request: Request):
    async with scoped(request) as (connection, business_id):
        data = single_query(request, set(ProductQuery.model_fields))
        if "limit" in data:
            data["limit"] = integer(data["limit"])
        return response(
            await service.listing(
                connection, business_id, ProductQuery.model_validate(data)
            )
        )


@router.post(
    "",
    response_model=ProductDetail,
    status_code=201,
    responses={200: {"model": ProductDetail}},
    openapi_extra={**json_schema(ProductInput), "parameters": [IDEMPOTENCY]},
)
async def create_product(request: Request):
    product = await json_input(request, ProductInput)
    key = idempotency_key(request)
    async with scoped(request, lock=True) as (connection, business_id):
        row, created = await service.create(connection, business_id, product, key)
    return response(row, 201 if created else 200)


@router.get("/{product_id}", response_model=ProductDetail)
async def get_product(request: Request, product_id: str):
    async with scoped(request) as (connection, business_id):
        return response(
            await service.read_detail(connection, business_id, canonical_id(product_id))
        )


@router.put(
    "/{product_id}",
    response_model=ProductDetail,
    openapi_extra=json_schema(ReplaceProduct),
)
async def replace_product(request: Request, product_id: str):
    update = await json_input(request, ReplaceProduct)
    async with scoped(request, lock=True) as (connection, business_id):
        row = await service.owned_product(
            connection, business_id, canonical_id(product_id)
        )
        return response(
            await service.replace(
                connection, business_id, row, update.product, update.expected_revision
            )
        )


@router.put(
    "/{product_id}/status",
    response_model=ProductMutation,
    openapi_extra=json_schema(StatusChange),
)
async def change_status(request: Request, product_id: str):
    update = await json_input(request, StatusChange)
    async with scoped(request, lock=True) as (connection, business_id):
        row = await service.owned_product(
            connection, business_id, canonical_id(product_id)
        )
        unpublished = (
            update.status == "archived"
            and row["status"] != "archived"
            and await service.edition_uses_source(connection, business_id, row["id"])
        )
        return response(
            ProductMutation(
                product=await service.change_status(
                    connection,
                    business_id,
                    row,
                    update.status,
                    update.expected_revision,
                ),
                portfolio_unpublished=unpublished,
            )
        )


async def upload(request: Request, product_id: str, image_id: str | None = None):
    product = canonical_id(product_id)
    target = canonical_id(image_id) if image_id is not None else None
    slots = request.app.state.product_image_slots
    if slots.locked():
        raise service.ProductError(429, "RATE_LIMITED", "Try the upload again shortly.")
    async with slots:
        async with scoped(request) as (connection, business_id):
            await service.owned_product(connection, business_id, product)
        data = await read_upload(request, target)
        result, created = await media.upload_image(
            lambda: scoped(request, lock=True),
            storage(request),
            product,
            data,
            request.app.state.product_decode_slots,
        )
    return response(result, 201 if created and target is None else 200)


@router.post(
    "/{product_id}/images",
    response_model=ImageMutation,
    status_code=201,
    responses={200: {"model": ImageMutation}},
    openapi_extra=UPLOAD_SCHEMA,
)
async def append_image(request: Request, product_id: str):
    return await upload(request, product_id)


@router.put(
    "/{product_id}/images/{image_id}",
    response_model=ImageMutation,
    openapi_extra=UPLOAD_SCHEMA,
)
async def replace_image(request: Request, product_id: str, image_id: str):
    return await upload(request, product_id, image_id)


@router.put(
    "/{product_id}/images",
    response_model=ProductMutation,
    openapi_extra=json_schema(ImageOrder),
)
async def reorder_images(request: Request, product_id: str):
    order = await json_input(request, ImageOrder)
    async with scoped(request, lock=True) as (connection, business_id):
        row = await service.owned_product(
            connection, business_id, canonical_id(product_id)
        )
        return response(
            ProductMutation(
                product=await service.reorder(connection, business_id, row, order)
            )
        )


@router.delete(
    "/{product_id}/images/{image_id}",
    response_model=ProductMutation,
    openapi_extra={
        "parameters": [
            {
                "name": "expected_revision",
                "in": "query",
                "required": True,
                "schema": {"type": "integer", "minimum": 1, "maximum": 2_147_483_647},
            }
        ],
    },
)
async def delete_image(request: Request, product_id: str, image_id: str):
    params = single_query(request, {"expected_revision"})
    expected = integer(params.get("expected_revision", ""))
    if not 1 <= expected <= 2_147_483_647:
        raise service.invalid()
    async for _ in bounded_chunks(request, 32 * 1024):
        raise service.invalid()
    async with scoped(request, lock=True) as (connection, business_id):
        row = await service.owned_product(
            connection, business_id, canonical_id(product_id)
        )
        product, unpublished = await media.remove(
            connection, business_id, row, canonical_id(image_id), expected
        )
        return response(
            ProductMutation(product=product, portfolio_unpublished=unpublished)
        )


@router.get(
    "/{product_id}/images/{image_id}",
    response_class=Response,
    responses={
        200: {
            "description": "Authorized WebP",
            "content": {
                "image/webp": {"schema": {"type": "string", "format": "binary"}}
            },
        },
    },
)
async def get_image(request: Request, product_id: str, image_id: str):
    async with scoped(request) as (connection, business_id):
        image = await media.lookup_ready(
            connection, business_id, canonical_id(product_id), canonical_id(image_id)
        )
    data = await storage(request).download(image["object_key"], image["byte_size"])
    return StreamingResponse(
        iter((data,)),
        media_type="image/webp",
        headers={
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
            "Content-Length": str(len(data)),
        },
    )
