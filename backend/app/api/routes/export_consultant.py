"""Protected Export Consultant HTTP integration."""

import asyncio
import json
import logging
from threading import Event
from time import perf_counter
from uuid import UUID, uuid4

from fastapi import APIRouter, Request
from fastapi.exception_handlers import http_exception_handler
from starlette.exceptions import HTTPException
from starlette.requests import ClientDisconnect
from starlette.responses import Response

from app.api.protected import (
    ERRORS,
    admitted_identity,
    openapi_error_descriptions,
    reply,
)
from app.api.routes import products
from app.core.admission import AdmissionError
from app.core.profile_database import ProfileDatabaseError
from app.modules import consultation_history
from app.modules.export_consultant import consult
from app.modules.export_evidence import END_TO_END_SECONDS
from app.modules.export_response import ProviderFailure
from app.modules.products import service
from app.schemas.export_consultant import (
    ConsultantError,
    ConsultantProblem,
    ConsultantQuery,
)
from app.schemas.export_response import Article1Response, PredefinedResponse

QUERY_PATH = "/me/export-consultant/query"
BODY_LIMIT = 16 * 1024
KNOWN_PROBLEMS = {
    413: ("PAYLOAD_TOO_LARGE", "The request exceeds the allowed size."),
    415: ("UNSUPPORTED_MEDIA_TYPE", "Send an uncompressed UTF-8 JSON object."),
}
logger = logging.getLogger(__name__)
router = APIRouter()


def problem(request_id: UUID, status: int, error: tuple[str, str]):
    return reply(
        ConsultantError(
            error=ConsultantProblem(
                code=error[0], message=error[1], request_id=request_id
            )
        ).model_dump(mode="json"),
        status,
    )


async def method_error(request: Request, error: HTTPException):
    if request.url.path != QUERY_PATH or error.status_code != 405:
        return await http_exception_handler(request, error)
    response = problem(
        uuid4(), 405, ("METHOD_NOT_ALLOWED", "Use POST for this operation.")
    )
    response.headers["Allow"] = "POST"
    return response


class CancelledResponse(Response):
    async def __call__(self, scope, receive, send):
        # The disconnect has already been received. Emit no ASGI response events.
        return


def unique_keys(pairs):
    fields = dict(pairs)
    if len(fields) != len(pairs):
        raise ValueError("Duplicate JSON keys")
    return fields


def invalid_constant(_):
    raise ValueError("Invalid JSON constant")


async def request_query(request: Request) -> ConsultantQuery:
    products.single_query(request, set())
    mime, options = products.content_type(request)
    if mime != b"application/json" or (
        b"charset" in options and options[b"charset"].lower() != b"utf-8"
    ):
        raise service.ProductError(415, *KNOWN_PROBLEMS[415])
    length = request.headers.getlist("content-length")
    if length:
        if len(length) != 1 or not length[0].isascii() or not length[0].isdecimal():
            raise service.invalid()
        digits = length[0].lstrip("0") or "0"
        if len(digits) > 5 or int(digits) > BODY_LIMIT:
            raise service.ProductError(413, *KNOWN_PROBLEMS[413])
    body = bytearray()
    async for chunk in products.bounded_chunks(request, BODY_LIMIT):
        body.extend(chunk)
    fields = json.loads(
        body.decode("utf-8"),
        object_pairs_hook=unique_keys,
        parse_constant=invalid_constant,
    )
    return ConsultantQuery.model_validate(fields)


async def wait_for_disconnect(request: Request):
    while (await request.receive())["type"] != "http.disconnect":
        pass


async def admitted_query(
    request: Request, request_id: UUID, deadline: float, cancelled: Event
):
    owner = await admitted_identity(request)
    origins = request.headers.getlist("origin")
    if origins and (
        len(origins) != 1
        or origins[0] not in request.app.state.settings.allowed_request_origins
    ):
        raise AdmissionError(403)
    async with request.app.state.export_quota.enter(owner):
        try:
            query = await request_query(request)
        except (ValueError, RecursionError):
            raise service.invalid() from None
        state = request.app.state
        worker = asyncio.create_task(
            consult(
                query,
                owner,
                request_id,
                deadline,
                cancelled,
                get_pool=state.get_profile_pool,
                assessment=state.export_assessment,
                provider=state.export_response_provider,
                local_draft=state.export_local_draft,
                recheck_identity=lambda: admitted_identity(request),
            )
        )
        disconnect = asyncio.create_task(wait_for_disconnect(request))
        try:
            done, _ = await asyncio.wait(
                (worker, disconnect), return_when=asyncio.FIRST_COMPLETED
            )
            if disconnect in done:
                disconnect.result()
                return CancelledResponse()
            result = worker.result()
            if isinstance(result, ProviderFailure):
                if result.kind == "cancelled":
                    return CancelledResponse()
                envelope = result.envelope(request_id)
                return reply(envelope.model_dump(mode="json"), result.http_status)
            response = reply(result.model_dump(mode="json"), 200)
            if query.history_save_id is not None:
                outcome = "unavailable"
                budget = min(5, deadline - perf_counter() - 0.1)
                if budget > 0:
                    try:
                        async with asyncio.timeout(budget):
                            outcome = await consultation_history.save(
                                state.get_profile_pool,
                                owner,
                                UUID(query.history_save_id),
                                result,
                                assessment=state.export_assessment,
                                article1_enabled=state.settings.local_consultant_article1_history_enabled,
                                deadline=perf_counter() + budget,
                            )
                    except TimeoutError:
                        pass
                response.headers["X-Consultation-History"] = outcome
            return response
        finally:
            cancelled.set()
            for task in (worker, disconnect):
                if not task.done():
                    task.cancel()
            await asyncio.gather(worker, disconnect, return_exceptions=True)


@router.post(
    QUERY_PATH,
    response_model=PredefinedResponse | Article1Response,
    responses={
        status: {"model": ConsultantError}
        for status in (401, 403, 404, 405, 409, 413, 415, 422, 429, 503)
    },
    openapi_extra={
        **products.json_schema(ConsultantQuery),
        "responses": openapi_error_descriptions(413, 422),
    },
)
async def query_export_consultant(request: Request):
    request_id = uuid4()
    deadline = perf_counter() + END_TO_END_SECONDS
    cancelled = Event()
    try:
        response = await asyncio.wait_for(
            admitted_query(request, request_id, deadline, cancelled),
            timeout=max(0, deadline - perf_counter()),
        )
        return response
    except ClientDisconnect:
        return CancelledResponse()
    except AdmissionError as exc:
        return problem(request_id, exc.status, ERRORS[exc.status])
    except service.ProductError as exc:
        return problem(
            request_id, exc.status, KNOWN_PROBLEMS.get(exc.status, exc.error)
        )
    except (ProfileDatabaseError, asyncio.TimeoutError):
        return problem(request_id, 503, ERRORS[503])
    except Exception:  # noqa: BLE001 - keep request and exception contents private
        logger.error("Unexpected export consultant failure")
        return problem(request_id, 503, ERRORS[503])
    finally:
        cancelled.set()
