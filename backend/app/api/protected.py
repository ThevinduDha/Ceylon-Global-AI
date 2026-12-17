"""Shared HTTP boundary for independently admitted account operations."""

from typing import Literal, get_args
from uuid import UUID

from fastapi import Request
from fastapi.responses import JSONResponse

from app.core.admission import AdmissionError, admit
from app.core.profile_database import LocalActorLookupDatabase, profile_transaction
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


Actor = Literal["artisan", "buyer", "operator"]


async def session_identity(request: Request, *, signup_proof: bool = False) -> UUID:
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
    if signup_proof:
        return await admit(headers[0][7:], origin, key, client, method="otp")
    return await admit(headers[0][7:], origin, key, client)


async def actor_role(request: Request, subject: UUID) -> Actor:
    if not request.app.state.settings.local_actor_access:
        raise AdmissionError(503)
    pool = await request.app.state.get_actor_pool()
    async with profile_transaction(
        pool, subject, read_only=True, login=LocalActorLookupDatabase.expected_login
    ) as connection:
        row = await (
            await connection.execute(
                "SELECT role, status FROM app_access.actor_accounts WHERE auth_user_id = %s",
                (subject,),
            )
        ).fetchone()
    if row is None or row[0] not in get_args(Actor) or row[1] != "active":
        raise AdmissionError(403)
    return row[0]


async def admitted_identity(request: Request) -> UUID:
    if request.app.state.settings.local_actor_access:
        return await require_actor(request, "artisan")
    return await session_identity(request)


async def require_actor(request: Request, expected: Actor) -> UUID:
    subject = await session_identity(request)
    if await actor_role(request, subject) != expected:
        raise AdmissionError(403)
    return subject
