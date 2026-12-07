import logging

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from pydantic import ValidationError
from starlette.requests import ClientDisconnect

from app.api.protected import admitted_identity, failure, reply
from app.core.admission import AdmissionError
from app.core.profile_database import ProfileDatabaseError, profile_transaction
from app.modules.business import service
from app.schemas.business import Business, BusinessInput, BusinessReplacement

router = APIRouter()
logger = logging.getLogger(__name__)
VALIDATION = ("VALIDATION_ERROR", "Check the business fields and try again.")
ERROR_RESPONSES = {
    401: {"description": "Authentication required"},
    403: {"description": "Session is ineligible"},
    409: {"description": "Business state conflict"},
    422: {"description": "Invalid business request"},
    500: {"description": "Unexpected failure"},
    503: {"description": "Required service unavailable"},
}


def json_request_schema(schema: dict) -> dict:
    return {
        "requestBody": {
            "required": True,
            "content": {"application/json": {"schema": schema}},
        }
    }


async def read_body(request: Request) -> bytearray:
    if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != (
        "application/json"
    ):
        raise AdmissionError(422)
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > 8 * 1024:
            raise AdmissionError(422)
        body.extend(chunk)
    return body


async def write_business(request: Request, *, replace: bool) -> JSONResponse:
    try:
        user_id = await admitted_identity(request)
        try:
            body = await read_body(request)
            edit = BusinessReplacement.model_validate_json(body) if replace else None
            business = (
                edit.business if edit else BusinessInput.model_validate_json(body)
            )
        except (ValidationError, ClientDisconnect):
            return failure(422, VALIDATION)
        pool = await request.app.state.get_profile_pool()
        async with profile_transaction(pool, user_id) as conn:
            if edit is None:
                saved, created = await service.complete(conn, user_id, business)
            else:
                saved = await service.replace(
                    conn, user_id, business, edit.expected_revision
                )
                created = False
        return reply(saved.model_dump(mode="json"), 201 if created else 200)
    except AdmissionError as exc:
        return failure(exc.status, VALIDATION if exc.status == 422 else None)
    except service.BusinessConflict as exc:
        return failure(409, exc.error)
    except (ProfileDatabaseError, ValidationError, AttributeError):
        return failure(503)
    except Exception:  # noqa: BLE001 - never expose details from unexpected faults
        logger.error("Unexpected business write failure")
        return failure(500)


@router.post(
    "/me/onboarding/complete",
    response_model=Business,
    status_code=201,
    responses={200: {"model": Business}, **ERROR_RESPONSES},
    openapi_extra=json_request_schema(BusinessInput.model_json_schema()),
)
async def complete(request: Request) -> JSONResponse:
    return await write_business(request, replace=False)


replacement_schema = BusinessReplacement.model_json_schema()
replacement_schema.pop("$defs")
replacement_schema["properties"]["business"] = BusinessInput.model_json_schema()


@router.put(
    "/me/business",
    response_model=Business,
    responses=ERROR_RESPONSES,
    openapi_extra=json_request_schema(replacement_schema),
)
async def replace(request: Request) -> JSONResponse:
    return await write_business(request, replace=True)
