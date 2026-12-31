"""HTTP boundary for owner-scoped product analysis and confirmation."""

import asyncio
import logging
from time import monotonic

from fastapi import APIRouter, Request
from pydantic import ValidationError
from starlette.concurrency import run_in_threadpool

from app.api.protected import reply
from app.api.routes import products
from app.core.product_storage import StorageFailure
from app.modules.products import analysis, service
from app.modules.products.preprocessing import ImageSnapshot, prepare_image
from app.schemas.product import canonical_id
from app.schemas.product_ai import (
    Analysis,
    AnalysisConfiguration,
    AnalysisRecovery,
    AnalysisRequest,
    ConfirmedAnalysis,
    ConfirmRequest,
    ReviewRequest,
)

router = APIRouter(
    prefix="/me/products/{product_id}/ai-analyses",
    route_class=products.ProtectedProductRoute,
    responses=products.ERRORS,
)
configuration_router = APIRouter(route_class=products.ProtectedProductRoute)


@configuration_router.get(
    "/me/ai/product-configuration", response_model=AnalysisConfiguration
)
async def analysis_configuration(request: Request):
    products.single_query(request, set())
    adapter = adapter_for(request)
    return products.response(
        AnalysisConfiguration(
            enabled=adapter is not None,
            notice_version=adapter.notice_version if adapter else None,
            external=adapter.external if adapter else False,
        )
    )


TIMING = logging.getLogger("app.vision.timing")


def adapter_for(request: Request) -> analysis.Analyzer | None:
    return getattr(request.app.state, "product_analyzer", None)


def result_response(result: Analysis, status: int):
    response = products.response(result, status)
    if status in (201, 202):
        response.headers["Location"] = (
            f"/me/products/{result.product_id}/ai-analyses/{result.id}"
        )
    if status == 202:
        response.headers["Retry-After"] = "2"
    return response


def processing_failure(result: Analysis):
    assert result.failure is not None
    code = result.failure.code
    status, _, message = analysis.FAILURES[code]
    response = reply(
        {"error": {"code": code, "message": message, "analysis_id": str(result.id)}},
        status,
    )
    if status == 429:
        response.headers["Retry-After"] = "2"
    return response


@router.post(
    "",
    status_code=201,
    response_model=Analysis,
    responses={
        200: {"model": Analysis},
        202: {"model": Analysis},
        502: {"description": "Invalid analysis output"},
        504: {"description": "Analysis timed out"},
    },
    openapi_extra={
        **products.json_schema(AnalysisRequest),
        "parameters": [products.IDEMPOTENCY],
    },
)
async def request_analysis(request: Request, product_id: str):
    started = monotonic()

    def trace(stage):
        TIMING.debug(
            "vision request %s %d ms", stage, round((monotonic() - started) * 1000)
        )

    if TIMING.isEnabledFor(logging.DEBUG):
        request.state.vision_trace = trace
        TIMING.debug(
            "vision request authentication %d ms",
            round(getattr(request.state, "product_admission_seconds", 0) * 1000),
        )
    product_uuid = canonical_id(product_id)
    payload = await products.json_input(request, AnalysisRequest)
    canonical_id(payload.image_id)
    key = products.idempotency_key(request)
    adapter = adapter_for(request)
    trace("request_admitted")
    async with products.scoped(request, lock=True) as (connection, business_id):
        product, prior, photo = await analysis.prepare(
            connection, business_id, product_uuid, payload, key, adapter
        )
        trace("product_image_ownership")
        if prior is not None:
            result = await analysis.present(
                connection, business_id, product, prior, adapter
            )
            return result_response(result, 202 if result.state == "running" else 200)

    slot = request.app.state.product_analysis_slot
    if slot.locked():
        raise service.ProductError(
            429, "RATE_LIMITED", "Photo analysis is busy. Try again shortly."
        )
    assert adapter is not None and photo is not None
    async with slot:
        try:
            data = await asyncio.wait_for(
                products.storage(request).download(
                    photo["object_key"], photo["byte_size"]
                ),
                timeout=5,
            )
            trace("storage_retrieved")
        except (StorageFailure, asyncio.TimeoutError):
            raise service.ProductError(
                503, "IMAGE_UNAVAILABLE", "The selected image is unavailable."
            ) from None
        snapshot = ImageSnapshot(
            business_id=business_id,
            product_id=product_uuid,
            product_revision=product["revision"],
            image_id=photo["id"],
            width=photo["width"],
            height=photo["height"],
            byte_size=photo["byte_size"],
            expected_sha256=None,
        )
        prepared = await run_in_threadpool(
            adapter.prepare_input or prepare_image, data, snapshot
        )
        trace("image_prepared")
        del data

        async with products.scoped(request, lock=True) as (connection, business_id):
            product, prior, latest_photo = await analysis.prepare(
                connection, business_id, product_uuid, payload, key, adapter
            )
            if prior is not None:
                result = await analysis.present(
                    connection, business_id, product, prior, adapter
                )
                return result_response(
                    result, 202 if result.state == "running" else 200
                )
            if (
                business_id != snapshot.business_id
                or product["revision"] != snapshot.product_revision
                or latest_photo != photo
                or adapter_for(request) is not adapter
            ):
                raise analysis.stale("Refresh the product and start a new analysis.")
            row = await analysis.claim(
                connection,
                business_id,
                product,
                photo,
                payload,
                key,
                adapter,
                prepared,
            )
        trace("attempt_committed")

        output = None
        failure = None
        try:
            timeout = max(0, min(25, 35 - (monotonic() - started)))
            raw = await asyncio.wait_for(
                adapter.analyze(prepared, payload.locale), timeout=timeout
            )
            output = analysis.AnalysisOutput.model_validate(raw)
            trace("output_validated")
        except ValidationError:
            failure = "MODEL_OUTPUT_INVALID"
        except asyncio.TimeoutError:
            failure = "ANALYSIS_TIMEOUT"
        except analysis.AnalysisProcessingError as error:
            failure = error.code
        except Exception:  # noqa: BLE001 - isolate untrusted adapter errors
            failure = "PROVIDER_UNAVAILABLE"
        finally:
            del prepared
        trace("inference_settled")

        async with products.scoped(request, lock=True) as (connection, business_id):
            if adapter_for(request) is not adapter:
                failure = "ANALYSIS_STALE"
            result = await analysis.finish(
                connection,
                business_id,
                product_uuid,
                row["id"],
                adapter,
                output,
                failure,
                round((monotonic() - started) * 1000),
            )
        trace("result_committed")
    if result.failure is not None:
        return processing_failure(result)
    return result_response(result, 201)


@router.get("", response_model=AnalysisRecovery)
async def recover_analysis(request: Request, product_id: str):
    product_uuid = canonical_id(product_id)
    async with products.scoped(request, lock=True) as (connection, business_id):
        result = await analysis.recover(
            connection, business_id, product_uuid, adapter_for(request)
        )
    return products.response(AnalysisRecovery(latest_analysis=result))


@router.get("/{analysis_id}", response_model=Analysis)
async def read_analysis(request: Request, product_id: str, analysis_id: str):
    product_uuid, analysis_uuid = canonical_id(product_id), canonical_id(analysis_id)
    async with products.scoped(request, lock=True) as (connection, business_id):
        result = await analysis.read(
            connection, business_id, product_uuid, analysis_uuid, adapter_for(request)
        )
    return products.response(result)


@router.put(
    "/{analysis_id}/review",
    response_model=Analysis,
    openapi_extra=products.json_schema(ReviewRequest),
)
async def review_analysis(request: Request, product_id: str, analysis_id: str):
    product_uuid, analysis_uuid = canonical_id(product_id), canonical_id(analysis_id)
    payload = await products.json_input(request, ReviewRequest)
    async with products.scoped(request, lock=True) as (connection, business_id):
        result = await analysis.review(
            connection,
            business_id,
            product_uuid,
            analysis_uuid,
            payload,
            adapter_for(request),
        )
    return products.response(result)


@router.post(
    "/{analysis_id}/confirm",
    response_model=ConfirmedAnalysis,
    openapi_extra={
        **products.json_schema(ConfirmRequest),
        "parameters": [products.IDEMPOTENCY],
    },
)
async def confirm_analysis(request: Request, product_id: str, analysis_id: str):
    product_uuid, analysis_uuid = canonical_id(product_id), canonical_id(analysis_id)
    payload = await products.json_input(request, ConfirmRequest)
    key = products.idempotency_key(request)
    async with products.scoped(request, lock=True) as (connection, business_id):
        result = await analysis.confirm(
            connection,
            business_id,
            product_uuid,
            analysis_uuid,
            payload,
            key,
            adapter_for(request),
        )
    return products.response(result)
