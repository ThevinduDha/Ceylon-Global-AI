"""Private embedding refresh and metadata status for a confirmed product."""

import asyncio

from fastapi import APIRouter, Request
from pydantic import ValidationError
from starlette.concurrency import run_in_threadpool

from app.api.routes import products
from app.core.product_storage import StorageFailure
from app.modules.products import embeddings, service
from app.modules.products.analysis import AnalysisProcessingError, stale
from app.modules.products.local_vision import WORKER_TIMEOUT
from app.modules.products.preprocessing import prepare_image
from app.schemas.product import canonical_id
from app.schemas.product_embeddings import (
    EmbeddingRefresh,
    EmbeddingSet,
    EmbeddingStatus,
)

router = APIRouter(
    prefix="/me/products/{product_id}/ai-embeddings",
    route_class=products.ProtectedProductRoute,
    responses=products.ERRORS,
)


@router.get("", response_model=EmbeddingStatus)
async def read_embeddings(request: Request, product_id: str):
    identity = canonical_id(product_id)
    async with products.scoped(request, lock=True) as (connection, business_id):
        status = await embeddings.status(connection, business_id, identity)
    return products.response(status)


@router.post(
    "",
    status_code=201,
    response_model=EmbeddingSet,
    responses={200: {"model": EmbeddingSet}},
    openapi_extra=products.json_schema(EmbeddingRefresh),
)
async def refresh_embeddings(request: Request, product_id: str):
    identity = canonical_id(product_id)
    payload = await products.json_input(request, EmbeddingRefresh)
    analysis_id = canonical_id(payload.analysis_id)
    async with products.scoped(request) as (connection, business_id):
        source = await embeddings.source_for(
            connection, business_id, identity, analysis_id, payload.expected_revision
        )
        previous = await embeddings.existing(connection, source)
    if previous is not None:
        return products.response(previous)

    encoder = getattr(request.app.state, "product_embedding_encoder", None)
    if encoder is None:
        raise embeddings.unavailable()
    slot = request.app.state.product_embedding_slot
    if slot.locked():
        raise service.conflict(
            "REQUEST_IN_PROGRESS", "A product embedding refresh is already running."
        )
    async with slot:
        try:
            raw = await asyncio.wait_for(
                products.storage(request).download(
                    source.object_key, source.snapshot.byte_size
                ),
                timeout=5,
            )
        except (StorageFailure, TimeoutError):
            raise service.ProductError(
                503, "IMAGE_UNAVAILABLE", "The selected image is unavailable."
            ) from None
        image = await run_in_threadpool(
            prepare_image, raw, source.snapshot, profile="laion-vit-b32"
        )
        del raw
        if image.prepared_sha256 != source.visual_hash:
            raise stale("The image preparation changed since the confirmed analysis.")
        try:
            vectors = await asyncio.wait_for(
                encoder.embed(image, source.text), timeout=WORKER_TIMEOUT + 1
            )
        except AnalysisProcessingError as exc:
            if exc.code == "PROVIDER_RATE_LIMITED":
                raise service.conflict(
                    "REQUEST_IN_PROGRESS", "The local encoder is already running."
                ) from None
            raise embeddings.unavailable() from None
        except (TimeoutError, ValidationError):
            raise embeddings.unavailable() from None

        async with products.scoped(request, lock=True) as (connection, business_id):
            current = await embeddings.source_for(
                connection,
                business_id,
                identity,
                analysis_id,
                payload.expected_revision,
            )
            if (
                current != source
                or getattr(request.app.state, "product_embedding_encoder", None)
                is not encoder
            ):
                raise stale("The embedding source changed during the refresh.")
            previous = await embeddings.existing(connection, current)
            if previous is not None:
                return products.response(previous)
            try:
                result = await embeddings.persist(connection, current, vectors)
            except ValidationError:
                raise embeddings.unavailable() from None
    return products.response(result, 201)
