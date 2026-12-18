"""Authenticated, owner-scoped access to saved Consultant responses."""

from fastapi import APIRouter, Request
from starlette.responses import Response

from app.api.protected import admitted_identity
from app.api.routes.products import (
    ProtectedProductRoute,
    bounded_chunks,
    response,
    single_query,
)
from app.core.admission import AdmissionError
from app.core.profile_database import profile_transaction
from app.modules import consultation_history as history
from app.modules.products import service
from app.schemas.consultation_history import HistoryDetail, HistoryPage
from app.schemas.product import canonical_id

router = APIRouter(
    prefix="/me/export-consultant/history", route_class=ProtectedProductRoute
)


@router.get("", response_model=HistoryPage)
async def list_consultations(request: Request):
    query = single_query(request, {"before"})
    before = canonical_id(query["before"]) if "before" in query else None
    owner = request.state.product_owner
    pool = await request.app.state.get_profile_pool()
    async with profile_transaction(pool, owner, read_only=True) as connection:
        return response(await history.page(connection, owner, before))


@router.get("/{consultation_id}", response_model=HistoryDetail)
async def get_consultation(request: Request, consultation_id: str):
    single_query(request, set())
    identifier = canonical_id(consultation_id)
    owner = request.state.product_owner
    state = request.app.state
    pool = await state.get_profile_pool()
    async with profile_transaction(pool, owner, read_only=True) as connection:
        row = await history.read(connection, owner, identifier)
    if row is None:
        raise service.missing()
    detail = await history.present(
        row,
        assessment=state.export_assessment,
        article1_enabled=state.settings.local_consultant_article1_history_enabled,
    )
    if detail.item.status == "answered":
        if await admitted_identity(request) != owner:
            raise AdmissionError(401)
        async with profile_transaction(pool, owner, read_only=True) as connection:
            if await history.read(connection, owner, identifier) != row:
                raise service.missing()
    return response(detail)


@router.delete("/{consultation_id}", status_code=204)
async def delete_consultation(request: Request, consultation_id: str):
    single_query(request, set())
    origins = request.headers.getlist("origin")
    if origins and (
        len(origins) != 1
        or origins[0] not in request.app.state.settings.allowed_request_origins
    ):
        raise AdmissionError(403)
    async for _ in bounded_chunks(request, 1):
        raise service.invalid()
    owner = request.state.product_owner
    identifier = canonical_id(consultation_id)
    pool = await request.app.state.get_profile_pool()
    async with profile_transaction(pool, owner) as connection:
        if not await history.delete(connection, owner, identifier):
            raise service.missing()
    return Response(status_code=204, headers={"Cache-Control": "private, no-store"})
