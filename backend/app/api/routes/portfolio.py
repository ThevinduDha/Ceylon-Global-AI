"""Owner portfolio operations using the existing protected boundary."""

from datetime import datetime, timezone

from fastapi import APIRouter, Request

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
from app.modules import portfolio, portfolio_publication
from app.modules.products.service import invalid
from app.schemas.portfolio import (
    Portfolio,
    PortfolioPreview,
    PortfolioPublish,
    PortfolioRevision,
    PortfolioUpdate,
)

router = APIRouter(
    prefix="/me/portfolio", route_class=ProtectedProductRoute, responses=ERRORS
)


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
