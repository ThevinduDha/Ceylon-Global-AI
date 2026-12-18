"""Owner portfolio operations using the existing protected boundary."""

import asyncio
from datetime import datetime, timezone
from time import perf_counter

from fastapi import APIRouter, Request

from app.api.protected import admitted_identity
from app.api.routes.export_consultant import CancelledResponse, wait_for_disconnect
from app.api.routes.products import (
    ERRORS,
    ProtectedProductRoute,
    bounded_chunks,
    json_input,
    json_schema,
    response,
    scoped,
    single_query,
)
from app.core.admission import AdmissionError
from app.modules import portfolio, portfolio_description, portfolio_publication
from app.modules.export_generation import GenerationRejected
from app.modules.products.service import ProductError, conflict, invalid, missing, one
from app.schemas.portfolio import (
    Portfolio,
    PortfolioDescriptionDraft,
    PortfolioDescriptionRequest,
    PortfolioDiscovery,
    PortfolioPreview,
    PortfolioPublish,
    PortfolioRevision,
    PortfolioUpdate,
)

router = APIRouter(
    prefix="/me/portfolio", route_class=ProtectedProductRoute, responses=ERRORS
)


async def _draft_identity(request: Request):
    async with scoped(request) as (connection, business_id):
        row = await one(
            connection,
            "SELECT id, revision FROM public.portfolios WHERE business_id = %s",
            (business_id,),
        )
        if row is None:
            raise missing()
        return row


def _draft_unavailable() -> ProductError:
    return ProductError(
        503, "PORTFOLIO_GENERATION_UNAVAILABLE", "Portfolio drafting is unavailable."
    )


@router.post(
    "/description",
    response_model=PortfolioDescriptionDraft,
    openapi_extra=json_schema(PortfolioDescriptionRequest),
)
async def generate_description(request: Request):
    single_query(request, set())
    origins = request.headers.getlist("origin")
    if origins and (
        len(origins) != 1
        or origins[0] not in request.app.state.settings.allowed_request_origins
    ):
        raise AdmissionError(403)
    facts = await json_input(request, PortfolioDescriptionRequest)
    state = request.app.state
    owner = request.state.product_owner
    worker = state.portfolio_local_draft
    if worker is None:
        raise _draft_unavailable()
    budget = 30 - request.state.product_admission_seconds
    deadline = perf_counter() + budget
    async with state.portfolio_draft_quota.enter(owner):
        try:
            async with asyncio.timeout(max(0, budget)):
                initial = await _draft_identity(request)
                task = asyncio.create_task(
                    portfolio_description.generate(worker, facts, deadline - 2)
                )
                disconnected = asyncio.create_task(wait_for_disconnect(request))
                try:
                    done, _ = await asyncio.wait(
                        (task, disconnected), return_when=asyncio.FIRST_COMPLETED
                    )
                    if disconnected in done:
                        disconnected.result()
                        return CancelledResponse()
                    draft = task.result()
                finally:
                    for pending in (task, disconnected):
                        if not pending.done():
                            pending.cancel()
                    await asyncio.gather(task, disconnected, return_exceptions=True)
                if await admitted_identity(request) != owner:
                    raise AdmissionError(401)
                if await _draft_identity(request) != initial:
                    raise conflict(
                        "PORTFOLIO_VERSION_CONFLICT",
                        "Review the latest portfolio draft.",
                    )
                return response(draft)
        except (GenerationRejected, TimeoutError):
            raise _draft_unavailable() from None


@router.get("", response_model=Portfolio)
async def read_portfolio(request: Request):
    single_query(request, set())
    async with scoped(request) as (connection, business_id):
        return response(await portfolio.read(connection, business_id))


@router.post(
    "", response_model=Portfolio, status_code=201, responses={200: {"model": Portfolio}}
)
async def initialize_portfolio(request: Request):
    single_query(request, set())
    async for _ in bounded_chunks(request, 1):
        raise invalid()
    async with scoped(request, lock=True) as (connection, business_id):
        draft, created = await portfolio.initialize(connection, business_id)
    return response(draft, 201 if created else 200)


@router.put("", response_model=Portfolio, openapi_extra=json_schema(PortfolioUpdate))
async def update_portfolio(request: Request):
    single_query(request, set())
    change = await json_input(request, PortfolioUpdate)
    async with scoped(request, lock=True) as (connection, business_id):
        return response(await portfolio.update(connection, business_id, change))


@router.get(
    "/preview", response_model=PortfolioPreview, response_model_exclude_none=False
)
async def preview_portfolio(request: Request):
    single_query(request, set())
    async with scoped(request) as (connection, business_id):
        rows = await portfolio.load_rows(connection, business_id)
        return response(
            portfolio_publication.approve_preview(
                portfolio.project(rows),
                request.app.state.settings.publication_signing_key,
                request.state.product_owner,
                rows[0]["id"],
                now=datetime.now(timezone.utc),
            )
        )


@router.post(
    "/publish", response_model=Portfolio, openapi_extra=json_schema(PortfolioPublish)
)
async def publish_portfolio(request: Request):
    single_query(request, set())
    change = await json_input(request, PortfolioPublish)
    async with scoped(request, lock=True) as (connection, business_id):
        updated = await portfolio_publication.publish(
            connection,
            business_id,
            request.state.product_owner,
            change,
            request.app.state.settings.publication_signing_key,
        )
    return response(updated)


@router.post(
    "/unpublish", response_model=Portfolio, openapi_extra=json_schema(PortfolioRevision)
)
async def unpublish_portfolio(request: Request):
    single_query(request, set())
    change = await json_input(request, PortfolioRevision)
    async with scoped(request, lock=True) as (connection, business_id):
        updated = await portfolio_publication.unpublish(
            connection, business_id, change.expected_revision
        )
    return response(updated)


@router.post(
    "/discovery",
    response_model=Portfolio,
    openapi_extra=json_schema(PortfolioDiscovery),
)
async def set_portfolio_discovery(request: Request):
    single_query(request, set())
    change = await json_input(request, PortfolioDiscovery)
    async with scoped(request, lock=True) as (connection, business_id):
        updated = await portfolio_publication.change_discovery(
            connection, business_id, change
        )
    return response(updated)
