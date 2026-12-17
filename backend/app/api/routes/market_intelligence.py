"""Owner-scoped market intelligence operations."""

from datetime import datetime, timezone
from typing import TypeVar, get_args

from fastapi import APIRouter, Request
from pydantic import ValidationError

from app.api.routes import products
from app.core.profile_database import ProfileDatabaseError
from app.modules import market_gaps as gaps
from app.modules import market_intelligence as market
from app.modules import market_matching as matching
from app.modules import market_pricing as pricing
from app.modules.products import service
from app.schemas.market_gaps import GapRequest, GapResponse
from app.schemas.market_intelligence import (
    Availability,
    AvailabilityQuery,
    Currency,
    MatchRequest,
    MatchResponse,
    OfferBasis,
    TradeContext,
)
from app.schemas.market_pricing import PricingRequest, PricingResponse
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
ScopePayload = TypeVar("ScopePayload", bound=AvailabilityQuery)


async def scoped_json(request: Request, model: type[ScopePayload]) -> ScopePayload:
    products.single_query(request, set())
    try:
        return await products.json_input(request, model)
    except ValidationError as exc:
        for error in exc.errors(
            include_input=False, include_context=False, include_url=False
        ):
            if error["type"] != "literal_error":
                continue
            if code := {
                "currency": "UNSUPPORTED_CURRENCY",
                "comparison_currency": "UNSUPPORTED_CURRENCY",
                "offer_basis": "UNSUPPORTED_OFFER_BASIS",
            }.get(error["loc"][-1]):
                raise service.ProductError(
                    422, code, "Choose a supported comparison scope."
                ) from None
        raise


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

    trade_context = None
    if (
        query.evidence_mode == "observed"
        and request.app.state.settings.retrieval_db_password.get_secret_value()
    ):
        try:
            trade_pool = await request.app.state.get_trade_pool()
            trade_context = TradeContext(
                observations=await market.trade_context(trade_pool, query.target_market)
            )
        except (ProfileDatabaseError, service.ProductError):
            pass

    async with products.scoped(request) as (connection, business_id):
        current = await market.product_context(connection, business_id, identity, query)
    if current != context:
        raise service.conflict(
            "PRODUCT_VERSION_CONFLICT",
            "The product comparison context changed. Refresh it and try again.",
        )
    checked_at = await market.recheck_rights(pool, result)
    availability = market.availability(result, checked_at)
    return products.response(
        availability.model_copy(update={"trade_context": trade_context})
    )


@router.post(
    "/matches",
    response_model=MatchResponse,
    openapi_extra=products.json_schema(MatchRequest),
)
async def match_products(request: Request, product_id: str):
    identity = canonical_id(product_id)
    query = await scoped_json(request, MatchRequest)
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


@router.post(
    "/pricing",
    response_model=PricingResponse,
    openapi_extra=products.json_schema(PricingRequest),
)
async def price_product(request: Request, product_id: str):
    identity = canonical_id(product_id)
    query = await scoped_json(request, PricingRequest)
    async with products.scoped(request) as (connection, business_id):
        snapshot = await pricing.product_snapshot(
            connection, business_id, identity, query
        )
    if query.fx_rate_id is not None:
        raise service.ProductError(
            422,
            "CONVERSION_RATE_UNAVAILABLE",
            "An approved conversion rate is unavailable.",
        )

    costs = pricing.cost_guidance(query, snapshot)
    scope = market.Scope.current(query, snapshot.context)
    empty = market.Retrieval(scope, (), {}, False, ())
    if snapshot.context.comparison_type is None:
        return products.response(
            pricing.pricing_response(query, snapshot, empty, costs, None)
        )

    try:
        pool = await request.app.state.get_market_pool()
        evidence = await market.retrieve(pool, scope)
    except (ProfileDatabaseError, service.ProductError) as exc:
        if isinstance(exc, service.ProductError) and exc.status != 503:
            raise
        evidence = None

    async with products.scoped(request) as (connection, business_id):
        current = await pricing.product_snapshot(
            connection, business_id, identity, query
        )
    if current != snapshot:
        raise service.conflict(
            "PRODUCT_VERSION_CONFLICT",
            "The product pricing context changed. Refresh it and try again.",
        )
    checked_at = None
    if evidence is not None:
        try:
            checked_at = await market.recheck_rights(pool, evidence)
        except service.ProductError as exc:
            if exc.status != 503:
                raise
    if checked_at is None:
        if costs.break_even_price is None:
            raise market.unavailable()
        evidence = empty
    return products.response(
        pricing.pricing_response(
            query,
            snapshot,
            evidence,
            costs,
            checked_at,
            unavailable=checked_at is None,
        )
    )


@router.post(
    "/gaps",
    response_model=GapResponse,
    openapi_extra=products.json_schema(GapRequest),
)
async def analyse_gaps(request: Request, product_id: str):
    identity = canonical_id(product_id)
    query = await scoped_json(request, GapRequest)
    async with products.scoped(request) as (connection, business_id):
        snapshot = await gaps.product_snapshot(connection, business_id, identity, query)

    scope = market.Scope.current(query, snapshot.context)
    comparison = gaps.assortment_scopes(scope, query)
    primary = None
    pool = None
    if snapshot.context.comparison_type is not None:
        pool = await request.app.state.get_market_pool()
        primary = await market.retrieve(pool, scope)
    if not isinstance(comparison, str):
        try:
            if pool is None:
                pool = await request.app.state.get_market_pool()
            comparison = await gaps.read_assortment(pool, comparison)
        except ProfileDatabaseError:
            comparison = "comparison_market_unavailable"

    async with products.scoped(request) as (connection, business_id):
        current = await gaps.product_snapshot(connection, business_id, identity, query)
    if current != snapshot:
        raise service.conflict(
            "PRODUCT_VERSION_CONFLICT",
            "The product analysis context changed. Refresh it and try again.",
        )
    checked, checked_comparison = await gaps.verify_cohorts(pool, primary, comparison)
    return products.response(
        gaps.analyse(query, snapshot, scope, checked, checked_comparison)
    )
