"""Protected HTTP boundaries for export readiness availability and assessment."""

import asyncio
import json
import logging
import re
from uuid import UUID, uuid4

from fastapi import APIRouter, Request
from starlette.exceptions import HTTPException
from starlette.requests import ClientDisconnect

from app.api.protected import (
    ERRORS,
    admitted_identity,
    openapi_error_descriptions,
    reply,
)
from app.api.routes import products
from app.api.routes.export_consultant import (
    CancelledResponse,
    invalid_constant,
    unique_keys,
    wait_for_disconnect,
)
from app.api.routes.export_consultant import (
    method_error as consultant_method_error,
)
from app.core.admission import AdmissionError
from app.core.profile_database import ProfileDatabaseError
from app.modules import export_assessment
from app.modules.products import service
from app.schemas.export_assessment import (
    Assessment,
    AssessmentError,
    AssessmentProblem,
    AssessmentRequest,
    Availability,
)
from app.schemas.product import canonical_id

PREFIX = "/me/products/{product_id}/export-readiness"
METHOD_PATH = re.compile(
    r"/me/products/[^/]+/export-readiness/(availability|assessment)"
)
BODY_LIMIT = 4 * 1024
END_TO_END_SECONDS = 12
PROBLEMS = {
    405: ("METHOD_NOT_ALLOWED", "This method is not supported for this operation."),
    413: ("PAYLOAD_TOO_LARGE", "The request exceeds the allowed size."),
    415: ("UNSUPPORTED_MEDIA_TYPE", "Send an uncompressed UTF-8 JSON object."),
}
AVAILABILITY_ERRORS = (401, 403, 404, 405, 409, 422, 503)
ASSESSMENT_ERRORS = (*AVAILABILITY_ERRORS, 413, 415, 429)
logger = logging.getLogger(__name__)
router = APIRouter()


def problem(request_id: UUID, status: int, error: tuple[str, str]):
    return reply(
        AssessmentError(
            error=AssessmentProblem(
                code=error[0], message=error[1], request_id=request_id
            )
        ).model_dump(mode="json"),
        status,
    )


async def method_error(request: Request, error: HTTPException):
    match = METHOD_PATH.fullmatch(request.url.path)
    if error.status_code != 405 or match is None:
        return await consultant_method_error(request, error)
    response = problem(uuid4(), 405, PROBLEMS[405])
    response.headers["Allow"] = "GET" if match[1] == "availability" else "POST"
    return response


async def _input(request: Request) -> AssessmentRequest:
    mime, options = products.content_type(request)
    if mime != b"application/json" or (
        b"charset" in options and options[b"charset"].lower() != b"utf-8"
    ):
        raise service.ProductError(415, *PROBLEMS[415])
    length = request.headers.getlist("content-length")
    if length:
        if len(length) != 1 or not length[0].isascii() or not length[0].isdecimal():
            raise service.invalid()
        digits = length[0].lstrip("0") or "0"
        if len(digits) > 4 or int(digits) > BODY_LIMIT:
            raise service.ProductError(413, *PROBLEMS[413])
    body = bytearray()
    async for chunk in products.bounded_chunks(request, BODY_LIMIT):
        body.extend(chunk)
    return AssessmentRequest.model_validate(
        json.loads(
            body.decode("utf-8"),
            object_pairs_hook=unique_keys,
            parse_constant=invalid_constant,
        )
    )


async def _respond(request: Request, product_id: str, *, compute: bool):
    owner = await admitted_identity(request)
    if compute:
        origins = request.headers.getlist("origin")
        if (
            len(origins) != 1
            or origins[0] not in request.app.state.settings.allowed_request_origins
        ):
            raise AdmissionError(403)
    try:
        selected = canonical_id(product_id)
        products.single_query(request, set())
    except ValueError:
        raise service.invalid() from None
    state = request.app.state
    if not compute:

        async def available():
            snapshot = await export_assessment.owner_snapshot(
                state.get_profile_pool, owner, selected
            )
            return export_assessment.availability(snapshot)

        response = await _while_connected(request, available())
        return (
            reply(response.model_dump(mode="json"), 200)
            if response is not None
            else CancelledResponse()
        )
    async with state.readiness_quota.enter(owner):
        try:
            payload = await _input(request)
        except (ValueError, RecursionError):
            raise service.invalid() from None
        response = await _while_connected(
            request,
            export_assessment.assess(
                payload,
                owner,
                selected,
                get_pool=state.get_profile_pool,
                recheck_identity=lambda: admitted_identity(request),
                rule_runtime=state.export_rule_runtime,
            ),
        )
        return (
            reply(response.model_dump(mode="json"), 200)
            if response is not None
            else CancelledResponse()
        )


async def _while_connected(request: Request, operation):
    worker = asyncio.create_task(operation)
    disconnect = asyncio.create_task(wait_for_disconnect(request))
    try:
        done, _ = await asyncio.wait(
            (worker, disconnect), return_when=asyncio.FIRST_COMPLETED
        )
        if disconnect in done:
            disconnect.result()
            return None
        return worker.result()
    finally:
        for task in (worker, disconnect):
            if not task.done():
                task.cancel()
        await asyncio.gather(worker, disconnect, return_exceptions=True)


async def _handle(request: Request, product_id: str, *, compute: bool):
    request_id = uuid4()
    try:
        return await asyncio.wait_for(
            _respond(request, product_id, compute=compute), timeout=END_TO_END_SECONDS
        )
    except ClientDisconnect:
        return CancelledResponse()
    except AdmissionError as exc:
        return problem(request_id, exc.status, ERRORS[exc.status])
    except service.ProductError as exc:
        return problem(request_id, exc.status, PROBLEMS.get(exc.status, exc.error))
    except (ProfileDatabaseError, asyncio.TimeoutError):
        return problem(request_id, 503, ERRORS[503])
    except Exception:  # noqa: BLE001 - avoid logging private request or exception details
        logger.error("Unexpected export assessment failure")
        return problem(request_id, 503, ERRORS[503])


@router.get(
    f"{PREFIX}/availability",
    response_model=Availability,
    responses={status: {"model": AssessmentError} for status in AVAILABILITY_ERRORS},
    openapi_extra={"responses": openapi_error_descriptions(422)},
)
async def readiness_availability(request: Request, product_id: str):
    return await _handle(request, product_id, compute=False)


@router.post(
    f"{PREFIX}/assessment",
    response_model=Assessment,
    responses={status: {"model": AssessmentError} for status in ASSESSMENT_ERRORS},
    openapi_extra={
        **products.json_schema(AssessmentRequest),
        "responses": openapi_error_descriptions(413, 422),
    },
)
async def readiness_assessment(request: Request, product_id: str):
    return await _handle(request, product_id, compute=True)
