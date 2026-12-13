"""Shared HTTP boundary for independently admitted account operations."""

from uuid import UUID

from fastapi import Request
from fastapi.responses import JSONResponse

from app.core.admission import AdmissionError, admit
from app.core.supabase import SupabaseConfigurationError, get_supabase_config

ERRORS = {
    401: ("AUTH_REQUIRED", "Sign in to continue."),
    403: ("FORBIDDEN", "This session cannot access the requested resource."),
    500: ("INTERNAL_ERROR", "Something went wrong."),
    503: ("SERVICE_UNAVAILABLE", "The account service is temporarily unavailable."),
}

_ERROR_RESPONSE_DESCRIPTIONS = {
    413: "Request Entity Too Large",
    422: "Unprocessable Entity",
}


def openapi_error_descriptions(*statuses: int) -> dict[str, dict[str, str]]:
    # Merge through openapi_extra to replace the generated phrases in place.
    # This keeps the response field order in the published schema.
    return {
        str(status): {"description": _ERROR_RESPONSE_DESCRIPTIONS[status]}
        for status in statuses
    }


def reply(content: dict, status: int) -> JSONResponse:
    headers = {"Cache-Control": "private, no-store"}
    if status == 401:
        headers["WWW-Authenticate"] = "Bearer"
    return JSONResponse(content, status_code=status, headers=headers)


def failure(status: int, error: tuple[str, str] | None = None) -> JSONResponse:
    code, message = ERRORS[status] if error is None else error
    return reply({"error": {"code": code, "message": message}}, status)


async def admitted_identity(request: Request) -> UUID:
    headers = request.headers.getlist("authorization")
    if len(headers) != 1 or not headers[0].lower().startswith("bearer "):
        raise AdmissionError(401)
    config = request.app.state.settings
    if not config.local_auth or config.environment != "development":
        raise AdmissionError(503)
    try:
        origin, key = get_supabase_config(config)
        client = request.app.state.auth_http
    except (SupabaseConfigurationError, AttributeError):
        raise AdmissionError(503) from None
    return await admit(headers[0][7:], origin, key, client)
