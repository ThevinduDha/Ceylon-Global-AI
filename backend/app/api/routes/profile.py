import json
from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ValidationError

from app.core.admission import AdmissionError, admit
from app.core.profile_database import ProfileDatabaseError, profile_transaction
from app.core.supabase import SupabaseConfigurationError, get_supabase_config

router = APIRouter()
FIELDS = "id, full_name, created_at, updated_at"
SELECT = f"SELECT {FIELDS} FROM public.profiles WHERE id = %s"
INSERT = (
    "INSERT INTO public.profiles (id, full_name) VALUES (%s, %s) "
    f"ON CONFLICT (id) DO NOTHING RETURNING {FIELDS}"
)
NAME_SPACE = "\u0009\u000a\u000b\u000c\u000d\u0020\u0085\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000"
ERRORS = {
    401: ("AUTH_REQUIRED", "Sign in to continue."),
    403: ("FORBIDDEN", "This session cannot access the requested resource."),
    422: ("VALIDATION_ERROR", "Enter a valid full name."),
    503: ("SERVICE_UNAVAILABLE", "The account service is temporarily unavailable."),
}


class Profile(BaseModel):
    id: UUID
    full_name: str
    created_at: datetime
    updated_at: datetime


class Account(BaseModel):
    id: UUID
    profile: Profile | None
    onboarding_status: str = "not_started"


def reply(content: dict, status: int) -> JSONResponse:
    headers = {"Cache-Control": "private, no-store"}
    if status == 401:
        headers["WWW-Authenticate"] = "Bearer"
    return JSONResponse(content, status_code=status, headers=headers)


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


async def full_name(request: Request) -> str:
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > 4096:
            raise AdmissionError(422)
        body.extend(chunk)
    try:
        value = json.loads(body)
    except (ValueError, RecursionError):
        raise AdmissionError(422) from None
    if (
        not isinstance(value, dict)
        or set(value) != {"full_name"}
        or not isinstance(value["full_name"], str)
    ):
        raise AdmissionError(422)
    name = value["full_name"].strip(NAME_SPACE)
    if not 1 <= len(name) <= 100 or any(
        c == "\0" or 0xD800 <= ord(c) <= 0xDFFF for c in name
    ):
        raise AdmissionError(422)
    return name


async def account_operation(request: Request, create: bool) -> JSONResponse:
    try:
        user_id = await admitted_identity(request)
        name = await full_name(request) if create else None
        pool = await request.app.state.get_profile_pool()
        created = False
        async with profile_transaction(pool, user_id) as conn:
            row = None
            if name is not None:
                row = await (await conn.execute(INSERT, (user_id, name))).fetchone()
                created = row is not None
            if row is None:
                row = await (await conn.execute(SELECT, (user_id,))).fetchone()
            if create and row is None:
                raise ProfileDatabaseError("Profile write returned no row")
        profile = (
            Profile(**dict(zip(FIELDS.split(", "), row, strict=True))) if row else None
        )
        result = profile if create else Account(id=user_id, profile=profile)
        return reply(result.model_dump(mode="json"), 201 if created else 200)
    except AdmissionError as exc:
        status = exc.status
    except (ProfileDatabaseError, ValidationError, AttributeError):
        status = 503
    code, message = ERRORS[status]
    return reply({"error": {"code": code, "message": message}}, status)


@router.get("/me", response_model=Account)
async def me(request: Request) -> JSONResponse:
    return await account_operation(request, False)


@router.post(
    "/me/profile",
    response_model=Profile,
    status_code=201,
    responses={200: {"model": Profile}},
)
async def provision(request: Request) -> JSONResponse:
    return await account_operation(request, True)
