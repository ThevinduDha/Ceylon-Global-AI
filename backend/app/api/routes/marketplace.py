"""Sandbox marketplace boundaries using the restricted actor connections."""

import json
from urllib.parse import parse_qsl
from uuid import UUID

from fastapi import APIRouter, Request, Response

from app.api.protected import failure, reply, require_actor
from app.api.routes.dashboards import (
    DASHBOARD_ERRORS,
    dashboard_failure,
    dashboard_scope,
)
from app.core.profile_database import profile_transaction
from app.modules import payhere
from app.schemas.marketplace import (
    Approval,
    BuyerOrders,
    Fulfilment,
    Monitoring,
    Order,
    OrderCreated,
    Orders,
    PublicOffer,
    Purchase,
    SimulationOutcome,
)

router = APIRouter()


def simulation_enabled(request: Request) -> bool:
    config = request.app.state.settings
    return config.payment_simulation_enabled and not config.payhere_sandbox_enabled


async def value(connection, query, args=()):
    row = await (await connection.execute(query, args)).fetchone()
    return row[0] if row else None


def conflict():
    return failure(
        409, ("MARKETPLACE_CONFLICT", "Review the current marketplace offer or order.")
    )


@router.get("/me/artisan/marketplace/offers/{product_id}")
async def own_offer(request: Request, product_id: UUID):
    try:
        owner = await require_actor(request, "artisan")
        async with profile_transaction(
            await request.app.state.get_profile_pool(), owner, read_only=True
        ) as connection:
            result = await value(
                connection, "SELECT marketplace.own_offer(%s)", (product_id,)
            )
        return (
            reply(result, 200)
            if result is not None
            else failure(404, ("RESOURCE_NOT_FOUND", "Resource unavailable."))
        )
    except DASHBOARD_ERRORS as exc:
        return dashboard_failure(exc)


@router.put("/me/artisan/marketplace/offers/{product_id}")
async def approve_offer(request: Request, product_id: UUID, approval: Approval):
    try:
        owner = await require_actor(request, "artisan")
        async with profile_transaction(
            await request.app.state.get_profile_pool(), owner
        ) as connection:
            approved = await value(
                connection,
                "SELECT marketplace.approve(%s,%s,%s,%s)",
                (
                    product_id,
                    approval.revision,
                    approval.enabled,
                    approval.available_quantity,
                ),
            )
        return reply({"approved": approval.enabled}, 200) if approved else conflict()
    except DASHBOARD_ERRORS as exc:
        return dashboard_failure(exc)


@router.get("/marketplace/offers/{asset_id}", response_model=PublicOffer)
async def public_offer(request: Request, asset_id: UUID):
    try:
        pool = await request.app.state.get_publication_pool()
        async with pool.connection() as connection:
            offer = await value(
                connection,
                "SELECT to_jsonb(o) FROM marketplace.public_offers o WHERE asset_id = %s",
                (asset_id,),
            )
        return reply(
            PublicOffer.model_validate({"offer": offer}).model_dump(mode="json"), 200
        )
    except DASHBOARD_ERRORS as exc:
        return dashboard_failure(exc)


@router.post("/me/buyer/marketplace/orders", response_model=OrderCreated)
async def place_order(request: Request, purchase: Purchase):
    try:
        async with dashboard_scope(request, "buyer", write=True) as (connection, _):
            order = await value(
                connection,
                "SELECT marketplace.place_simulated_order(%s,%s,%s,%s,%s,%s)"
                if simulation_enabled(request)
                else "SELECT marketplace.place_order(%s,%s,%s,%s,%s,%s)",
                (
                    purchase.asset_id,
                    purchase.revision,
                    purchase.price,
                    purchase.currency,
                    purchase.quantity,
                    purchase.request_key,
                ),
            )
        if order is None:
            return conflict()
        return reply(
            OrderCreated.model_validate_json(
                json.dumps(
                    {
                        "order": order,
                        "checkout": None
                        if order.get("payment_mode") == "simulation"
                        else payhere.checkout(request.app.state.settings, order),
                    }
                )
            ).model_dump(mode="json"),
            200,
        )
    except DASHBOARD_ERRORS as exc:
        return dashboard_failure(exc)


@router.post(
    "/me/buyer/marketplace/orders/{reference}/simulation", response_model=Order
)
async def simulate_payment(
    request: Request, reference: UUID, result: SimulationOutcome
):
    try:
        async with dashboard_scope(request, "buyer", write=True) as (connection, _):
            if not simulation_enabled(request):
                return failure(503)
            order = await value(
                connection,
                "SELECT marketplace.simulate_payment(%s,%s)",
                (reference, result.outcome),
            )
        return (
            reply(
                Order.model_validate_json(json.dumps(order)).model_dump(mode="json"),
                200,
            )
            if order
            else conflict()
        )
    except DASHBOARD_ERRORS as exc:
        return dashboard_failure(exc)


@router.get("/me/buyer/marketplace/orders", response_model=BuyerOrders)
async def buyer_orders(request: Request):
    try:
        async with dashboard_scope(request, "buyer") as (connection, _):
            orders = await value(
                connection,
                "SELECT coalesce(jsonb_agg(o), '[]'::jsonb) FROM marketplace.orders_for('buyer') o",
            )
        return reply(
            BuyerOrders.model_validate_json(
                json.dumps(
                    {
                        "orders": orders,
                        "provider_enabled": payhere.enabled(request.app.state.settings),
                        "simulation_enabled": simulation_enabled(request),
                    }
                )
            ).model_dump(mode="json"),
            200,
        )
    except DASHBOARD_ERRORS as exc:
        return dashboard_failure(exc)


@router.get("/me/artisan/marketplace/orders", response_model=Orders)
async def artisan_orders(request: Request):
    try:
        owner = await require_actor(request, "artisan")
        async with profile_transaction(
            await request.app.state.get_profile_pool(), owner, read_only=True
        ) as connection:
            orders = await value(
                connection,
                "SELECT coalesce(jsonb_agg(o), '[]'::jsonb) FROM marketplace.orders_for('artisan') o",
            )
        return reply(
            Orders.model_validate_json(json.dumps({"orders": orders})).model_dump(
                mode="json"
            ),
            200,
        )
    except DASHBOARD_ERRORS as exc:
        return dashboard_failure(exc)


@router.patch("/me/artisan/marketplace/orders/{reference}")
async def fulfil_order(request: Request, reference: UUID, update: Fulfilment):
    try:
        owner = await require_actor(request, "artisan")
        async with profile_transaction(
            await request.app.state.get_profile_pool(), owner
        ) as connection:
            changed = await value(
                connection,
                "SELECT marketplace.fulfil(%s,%s)",
                (reference, update.status),
            )
        return reply({"updated": True}, 200) if changed else conflict()
    except DASHBOARD_ERRORS as exc:
        return dashboard_failure(exc)


@router.get("/me/operator/marketplace", response_model=Monitoring)
async def monitor(request: Request):
    try:
        async with dashboard_scope(request, "operator") as (connection, _):
            result = await value(connection, "SELECT marketplace.monitor()")
        return reply(
            Monitoring.model_validate_json(
                json.dumps(
                    {
                        **result,
                        "provider_enabled": payhere.enabled(request.app.state.settings),
                        "simulation_enabled": simulation_enabled(request),
                    }
                )
            ).model_dump(mode="json"),
            200,
        )
    except DASHBOARD_ERRORS as exc:
        return dashboard_failure(exc)


@router.post("/marketplace/payhere/notify")
async def notification(request: Request):
    config = request.app.state.settings
    if not payhere.enabled(config):
        return failure(503)
    if (
        request.headers.get("content-type", "").split(";")[0]
        != "application/x-www-form-urlencoded"
    ):
        return failure(422, ("INVALID_NOTIFICATION", "Invalid notification."))
    raw = bytearray()
    async for part in request.stream():
        raw.extend(part)
        if len(raw) > 8192:
            return failure(422, ("INVALID_NOTIFICATION", "Invalid notification."))
    try:
        pairs = parse_qsl(raw.decode("utf-8"), strict_parsing=True, max_num_fields=40)
        fields = dict(pairs)
        verified = (
            payhere.verify_notification(config, fields)
            if len(pairs) == len(fields)
            else None
        )
    except (ValueError, UnicodeError):
        verified = None
    if verified is None:
        return failure(403)
    try:
        pool = await request.app.state.get_payment_pool()
        async with pool.connection() as connection:
            applied = await value(
                connection, "SELECT marketplace.notify(%s,%s,%s,%s,%s)", verified
            )
        return Response(status_code=204) if applied else conflict()
    except DASHBOARD_ERRORS as exc:
        return dashboard_failure(exc)
