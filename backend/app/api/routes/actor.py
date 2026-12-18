"""Local actor admission and trusted registration coordination."""

import hashlib
import hmac
import json
import secrets
from typing import Literal

import httpx
from fastapi import APIRouter, Request
from pydantic import BaseModel, Field, SecretStr
from starlette.requests import ClientDisconnect
from starlette.responses import Response

from app.api.protected import (
    Actor,
    actor_role,
    failure,
    reply,
    require_actor,
    session_identity,
)
from app.core.admission import AdmissionError
from app.core.profile_database import BOUNDARY_ERRORS, ProfileDatabaseError
from app.core.supabase import SupabaseConfigurationError, get_supabase_config

router = APIRouter()
EnrolRole = Literal["artisan", "buyer"]


class ActorAccount(BaseModel):
    role: Actor
    account_state: Literal["active"] = "active"
    destination: Literal["/dashboard", "/buyer/dashboard", "/operator/dashboard"]


class WorkspaceAccess(BaseModel):
    access: Literal["granted"] = "granted"


class Registration(BaseModel, extra="forbid"):
    email: str = Field(max_length=254, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
    password: SecretStr = Field(min_length=12, max_length=72)
    full_name: str = Field(min_length=1, max_length=100)
    continuation: str | None = Field(default=None, pattern="^[0-9a-f]{64}$")


class Completion(BaseModel, extra="forbid"):
    continuation: str = Field(pattern="^[0-9a-f]{64}$")
    expected_role: Actor | None = None


class Pending(BaseModel):
    continuation: str | None


async def input_body(request: Request, schema: type[Registration] | type[Completion]):
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > 4096:
            raise ValueError()
        data.extend(chunk)
    return schema.model_validate(json.loads(data))


def coordinator_key(request: Request) -> bytes:
    config = request.app.state.settings
    if not config.actors_enabled:
        raise AdmissionError(503)
    key = config.actor_enrolment_key.get_secret_value().encode()
    if len(key) < 32:
        raise AdmissionError(503)
    values = request.headers.getlist("x-ceylon-enrolment")
    if len(values) != 1 or not hmac.compare_digest(key, values[0].encode()):
        raise AdmissionError(403)
    return key


@router.get("/me/actor", response_model=ActorAccount)
async def me_actor(request: Request):
    try:
        role = await actor_role(request, await session_identity(request))
        destination = "/dashboard" if role == "artisan" else f"/{role}/dashboard"
        return reply(
            {"role": role, "destination": destination, "account_state": "active"}, 200
        )
    except AdmissionError as exc:
        return failure(exc.status)
    except (ProfileDatabaseError, AttributeError):
        return failure(503)


async def workspace_access(request: Request, role: Actor):
    try:
        await require_actor(request, role)
        return reply({"access": "granted"}, 200)
    except AdmissionError as exc:
        return failure(exc.status)
    except (ProfileDatabaseError, AttributeError):
        return failure(503)


@router.get("/me/artisan/workspace", response_model=WorkspaceAccess)
async def artisan_workspace(request: Request):
    return await workspace_access(request, "artisan")


@router.get("/me/buyer/workspace", response_model=WorkspaceAccess)
async def buyer_workspace(request: Request):
    return await workspace_access(request, "buyer")


@router.get("/me/operator/workspace", response_model=WorkspaceAccess)
async def operator_workspace(request: Request):
    return await workspace_access(request, "operator")


async def reserve(request, key, email, role, continuation, password_signup=False):
    marker = hmac.new(key, b"signup:" + continuation.encode(), "sha256").hexdigest()
    pool = await request.app.state.get_actor_pool(enrolment=True)
    async with pool.connection(timeout=3) as connection:
        statement = (
            "SELECT app_access.reserve_password_enrolment(%s, %s, %s, %s)"
            if password_signup
            else "SELECT app_access.reserve_enrolment(%s, %s, %s, %s)"
        )
        row = await (
            await connection.execute(
                statement,
                (
                    email,
                    role,
                    hashlib.sha256(continuation.encode()).digest(),
                    hashlib.sha256(marker.encode()).digest(),
                ),
            )
        ).fetchone()
    if password_signup and row in (("open",), ("bound",), ("consumed",)):
        return marker, row[0]
    return (marker, "open") if row == (True,) else (None, None)


async def begin(request: Request, role: EnrolRole, *, password_signup: bool = False):
    try:
        key = coordinator_key(request)
        if (
            password_signup
            != request.app.state.settings.staging_password_signup_enabled
        ):
            return failure(503)
        registration = await input_body(request, Registration)
        password = registration.password.get_secret_value()
        if len(password.encode()) > 72:
            raise ValueError()
        origin, publishable = get_supabase_config(request.app.state.settings)
        email = registration.email.lower()
        continuation = registration.continuation or secrets.token_hex(32)
        marker, state = await reserve(
            request, key, email, role, continuation, password_signup
        )
        if marker is None and registration.continuation and not password_signup:
            alternative = secrets.token_hex(32)
            marker, state = await reserve(
                request, key, email, role, alternative, password_signup
            )
            if marker is not None:
                continuation = alternative
        if password_signup and marker is None:
            return failure(
                409,
                (
                    "REGISTRATION_CONFLICT",
                    "Unable to register this account. Sign in or try again later.",
                ),
            )
        if marker is not None and state == "open":
            # The database trigger, not any provider response, binds the identity.
            try:
                provider = await request.app.state.auth_http.post(
                    origin + "/auth/v1/signup",
                    headers={"apikey": publishable},
                    json={
                        "email": email,
                        "password": password,
                        "data": {
                            "full_name": registration.full_name,
                            "_cgai_enrolment": marker,
                        },
                    },
                )
                if password_signup:
                    if provider.status_code == 429:
                        return failure(429, ("RATE_LIMITED", "Try again later."))
                    try:
                        data = provider.json()
                    except ValueError:
                        return failure(503)
                    if not isinstance(data, dict):
                        return failure(503)
                    if provider.status_code in (400, 422) and data.get(
                        "error_code"
                    ) in ("user_already_exists", "email_exists"):
                        return failure(
                            409,
                            (
                                "REGISTRATION_CONFLICT",
                                "Unable to register this account. Sign in or try again later.",
                            ),
                        )
                    if provider.status_code in (400, 422):
                        return failure(
                            422,
                            ("VALIDATION_ERROR", "Enter valid registration details."),
                        )
                    if provider.status_code not in (200, 201):
                        return failure(503)
                    # The provider must have auto-confirmation enabled for this verified staging mode.
                    # Never return its signup session or imply that mailbox ownership was proven.
                    token = data.get("access_token")
                    user = data.get("user")
                    if (
                        not isinstance(token, str)
                        or not token
                        or not isinstance(user, dict)
                        or not user.get("email_confirmed_at")
                    ):
                        return failure(503)
                    try:
                        await request.app.state.auth_http.post(
                            origin + "/auth/v1/logout?scope=local",
                            headers={
                                "apikey": publishable,
                                "Authorization": "Bearer " + token,
                            },
                        )
                    except httpx.HTTPError:
                        # The signup token is never returned or stored by the coordinator.
                        pass
            except httpx.HTTPError:
                # The insert may already have committed. Keep the continuation for verification.
                if password_signup:
                    return failure(503)
        return reply({"continuation": continuation}, 202)
    except AdmissionError as exc:
        return failure(exc.status)
    except (ValueError, ClientDisconnect, RecursionError):
        return failure(422, ("VALIDATION_ERROR", "Enter valid registration details."))
    except (
        ProfileDatabaseError,
        SupabaseConfigurationError,
        httpx.HTTPError,
        *BOUNDARY_ERRORS,
    ):
        return failure(503)


@router.post("/auth/enrol/artisan", status_code=202, response_model=Pending)
async def enrol_artisan(request: Request):
    return await begin(request, "artisan")


@router.post("/auth/enrol/buyer", status_code=202, response_model=Pending)
async def enrol_buyer(request: Request):
    return await begin(request, "buyer")


@router.post("/auth/enrol/artisan/password", status_code=202, response_model=Pending)
async def enrol_artisan_password(request: Request):
    return await begin(request, "artisan", password_signup=True)


@router.post("/auth/enrol/buyer/password", status_code=202, response_model=Pending)
async def enrol_buyer_password(request: Request):
    return await begin(request, "buyer", password_signup=True)


async def finish(request: Request, *, password_signup: bool = False):
    try:
        coordinator_key(request)
        if (
            password_signup
            != request.app.state.settings.staging_password_signup_enabled
        ):
            return failure(503)
        # OTP enrollment requires a signup proof; the staging alternative requires a fresh password session.
        subject = await session_identity(request, signup_proof=not password_signup)
        completion = await input_body(request, Completion)
        if password_signup and completion.expected_role not in ("artisan", "buyer"):
            return failure(403)
        params = (
            hashlib.sha256(completion.continuation.encode()).digest(),
            subject,
            completion.expected_role,
        )
        statement = "SELECT app_access.finalize_enrolment(%s, %s, %s)"
        if password_signup:
            statement = "SELECT app_access.finalize_enrolment(%s, %s, %s, %s)"
            params = (*params, "password_unverified")
        pool = await request.app.state.get_actor_pool(enrolment=True)
        async with pool.connection(timeout=3) as connection:
            row = await (
                await connection.execute(
                    statement,
                    params,
                )
            ).fetchone()
        if row != (True,):
            return failure(403)
        return Response(status_code=204, headers={"Cache-Control": "private, no-store"})
    except AdmissionError as exc:
        return failure(exc.status)
    except (ValueError, ClientDisconnect, RecursionError):
        return failure(422, ("VALIDATION_ERROR", "Enter valid registration details."))
    except (ProfileDatabaseError, *BOUNDARY_ERRORS):
        return failure(503)


@router.post("/auth/enrol/complete", status_code=204)
async def finish_enrolment(request: Request):
    return await finish(request)


@router.post("/auth/enrol/complete-password", status_code=204)
async def finish_password_enrolment(request: Request):
    return await finish(request, password_signup=True)
