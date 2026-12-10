"""Owner-scoped evidence availability."""

from typing import get_args

from fastapi import APIRouter, Request

from app.api.routes import products
from app.modules import market_intelligence as market
from app.modules.products import service
from app.schemas.market_intelligence import (
    Availability,
    AvailabilityQuery,
    Currency,
    OfferBasis,
)
from app.schemas.product import canonical_id

router = APIRouter(
    prefix="/me/products/{product_id}/market-intelligence",
    route_class=products.ProtectedProductRoute,
    responses=products.ERRORS,
)

QUERY_SCHEMA = AvailabilityQuery.model_json_schema()
QUERY_PARAMETERS = [
    {
        "name": name,
        "in": "query",
        "required": name in QUERY_SCHEMA["required"],
        "schema": schema["anyOf"][0] if "anyOf" in schema else schema,
    }
    for name, schema in QUERY_SCHEMA["properties"].items()
]


def query_input(request: Request) -> AvailabilityQuery:
    fields = products.single_query(request, set(AvailabilityQuery.model_fields))
    for name, allowed, code in (
        ("currency", get_args(Currency), "UNSUPPORTED_CURRENCY"),
        ("offer_basis", get_args(OfferBasis), "UNSUPPORTED_OFFER_BASIS"),
    ):
        if name in fields and fields[name] not in allowed:
            raise service.ProductError(
                422, code, "Choose a supported comparison scope."
            )
    if "expected_revision" in fields:
        fields["expected_revision"] = products.integer(fields["expected_revision"])
    return AvailabilityQuery.model_validate(fields)


@router.get(
    "/availability",
    response_model=Availability,
    openapi_extra={"parameters": QUERY_PARAMETERS},
)
async def read_availability(request: Request, product_id: str):
    identity = canonical_id(product_id)
    query = query_input(request)
    async with products.scoped(request) as (connection, business_id):
        context = await market.product_context(connection, business_id, identity, query)

    scope = market.Scope.current(query, context)
    pool = await request.app.state.get_market_pool()
    result = await market.retrieve(pool, scope)

    async with products.scoped(request) as (connection, business_id):
        current = await market.product_context(connection, business_id, identity, query)
    if current != context:
        raise service.conflict(
            "PRODUCT_VERSION_CONFLICT",
            "The product comparison context changed. Refresh it and try again.",
        )
    checked_at = await market.recheck_rights(pool, result)
    return products.response(market.availability(result, checked_at))
