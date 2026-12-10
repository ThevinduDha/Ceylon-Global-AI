"""Owner-scoped evidence availability and matching."""

from datetime import datetime, timezone
from typing import get_args

from fastapi import APIRouter, Request
from pydantic import ValidationError

from app.api.routes import products
from app.modules import market_intelligence as market
from app.modules import market_matching as matching
from app.modules.products import service
from app.schemas.market_intelligence import (
    Availability,
    AvailabilityQuery,
    Currency,
    MatchRequest,
    MatchResponse,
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


@router.post(
    "/matches",
    response_model=MatchResponse,
    openapi_extra=products.json_schema(MatchRequest),
)
async def match_products(request: Request, product_id: str):
    identity = canonical_id(product_id)
    products.single_query(request, set())
    try:
        query = await products.json_input(request, MatchRequest)
    except ValidationError as exc:
        for error in exc.errors(
            include_input=False, include_context=False, include_url=False
        ):
            if error["type"] != "literal_error":
                continue
            if code := {
                ("currency",): "UNSUPPORTED_CURRENCY",
                ("offer_basis",): "UNSUPPORTED_OFFER_BASIS",
            }.get(error["loc"]):
                raise service.ProductError(
                    422, code, "Choose a supported comparison scope."
                ) from None
        raise
    async with products.scoped(request) as (connection, business_id):
        snapshot = await matching.product_snapshot(
            connection, business_id, identity, query
        )
    scope = market.Scope.current(query, snapshot.context)
    if snapshot.context.comparison_type is None:
        empty = market.Retrieval(scope, (), {}, False, ())
        return products.response(
            matching.rank(empty, snapshot, query, datetime.now(timezone.utc))
        )
    if query.signal_policy == "require_hybrid":
        matching.require_current_pair(snapshot)
    pool = await request.app.state.get_market_pool()
    evidence = await market.retrieve(pool, scope)
    result = matching.rank(evidence, snapshot, query, datetime.now(timezone.utc))

    async with products.scoped(request) as (connection, business_id):
        current = await matching.product_snapshot(
            connection, business_id, identity, query
        )
    if current != snapshot:
        raise service.conflict(
            "PRODUCT_VERSION_CONFLICT",
            "The product comparison context changed. Refresh it and try again.",
        )
    checked_at = await market.recheck_rights(pool, evidence)
    return products.response(
        result.model_copy(
            update={
                "coverage": result.coverage.model_copy(
                    update={"rights_checked_at": checked_at}
                )
            }
        )
    )
