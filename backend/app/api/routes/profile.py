import json
import logging
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ValidationError

from app.api.protected import admitted_identity, failure, reply
from app.core.admission import AdmissionError
from app.core.profile_database import ProfileDatabaseError, profile_transaction
from app.modules.business.service import read_account
from app.schemas.business import Business
from app.schemas.profile import PROFILE_COLUMNS, Profile, normalize_name

router = APIRouter()
logger = logging.getLogger(__name__)
FIELDS = ", ".join(PROFILE_COLUMNS)
SELECT = f"SELECT {FIELDS} FROM public.profiles WHERE id = %s"
INSERT = (
    "INSERT INTO public.profiles (id, full_name) VALUES (%s, %s) "
    f"ON CONFLICT (id) DO NOTHING RETURNING {FIELDS}"
)


class Account(BaseModel):
    id: UUID
    profile: Profile | None
    onboarding_status: Literal["not_started", "complete"]
    business: Business | None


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
    try:
        return normalize_name(value["full_name"])
    except ValueError:
        raise AdmissionError(422) from None


@router.get("/me", response_model=Account)
async def me(request: Request) -> JSONResponse:
    try:
        user_id = await admitted_identity(request)
        pool = await request.app.state.get_profile_pool()
        async with profile_transaction(pool, user_id) as conn:
            profile, business = await read_account(conn, user_id)
        account = Account(
            id=user_id,
            profile=profile,
            onboarding_status="complete" if business is not None else "not_started",
            business=business,
        )
        return reply(account.model_dump(mode="json"), 200)
    except AdmissionError as exc:
        return failure(exc.status)
    except (ProfileDatabaseError, ValidationError, AttributeError):
        return failure(503)
    except Exception:  # noqa: BLE001 - never expose details from unexpected faults
        logger.error("Unexpected account snapshot failure")
        return failure(500)


@router.post(
    "/me/profile",
    response_model=Profile,
    status_code=201,
    responses={200: {"model": Profile}},
)
async def provision(request: Request) -> JSONResponse:
    try:
        user_id = await admitted_identity(request)
        name = await full_name(request)
        pool = await request.app.state.get_profile_pool()
        async with profile_transaction(pool, user_id) as conn:
            row = await (await conn.execute(INSERT, (user_id, name))).fetchone()
            created = row is not None
            if row is None:
                row = await (await conn.execute(SELECT, (user_id,))).fetchone()
            if row is None:
                raise ProfileDatabaseError("Profile write returned no row")
        profile = Profile(**dict(zip(PROFILE_COLUMNS, row, strict=True)))
        return reply(profile.model_dump(mode="json"), 201 if created else 200)
    except AdmissionError as exc:
        if exc.status == 422:
            return failure(422, ("VALIDATION_ERROR", "Enter a valid full name."))
        return failure(exc.status)
    except (ProfileDatabaseError, ValidationError, AttributeError):
        return failure(503)
