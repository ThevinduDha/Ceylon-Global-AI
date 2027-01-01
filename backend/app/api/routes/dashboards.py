"""Owner analytics and role-scoped gallery and operations data."""

import json
from contextlib import asynccontextmanager
from decimal import Decimal
from typing import Annotated, Literal
from unicodedata import normalize

from fastapi import APIRouter, Query, Request, Response
from pydantic import ValidationError

from app.api.protected import admitted_identity, failure, reply, require_actor
from app.core.admission import AdmissionError
from app.core.profile_database import (
    BOUNDARY_ERRORS,
    LocalBuyerDatabase,
    LocalOperatorDatabase,
    ProfileDatabaseError,
    profile_transaction,
)
from app.modules import export_assessment, export_readiness, market_intelligence
from app.modules.products import service
from app.schemas.dashboards import (
    ArtisanDashboard,
    GalleryPage,
    Kind,
    OperatorDashboard,
    SavedPage,
)
from app.schemas.market_intelligence import Market, TradeContext
from app.schemas.product import Category, Craft, canonical_id

router = APIRouter()
PAGE_SIZE = 12
MAX_PAGE = 50
Page = Annotated[int, Query(ge=1, le=MAX_PAGE)]


def dashboard_failure(exc):
    if isinstance(exc, AdmissionError):
        return failure(exc.status)
    if isinstance(exc, service.ProductError):
        return failure(exc.status, exc.error)
    return failure(503)


DASHBOARD_ERRORS = (
    AdmissionError,
    service.ProductError,
    ProfileDatabaseError,
    ValidationError,
    AttributeError,
    *BOUNDARY_ERRORS,
)


@router.get("/me/artisan/dashboard", response_model=ArtisanDashboard)
async def artisan_dashboard(
    request: Request, product: str | None = None, market: Market = "DEU"
):
    try:
        owner = await admitted_identity(request)
        try:
            selected = canonical_id(product) if product is not None else None
        except ValueError:
            raise service.invalid() from None
        state = request.app.state
        async with profile_transaction(
            await state.get_profile_pool(), owner, read_only=True
        ) as connection:
            business = await service.business(connection, owner, lock=False)
            catalogue = await service.many(
                connection,
                """
                SELECT category, status, count(*) AS count FROM public.products
                WHERE business_id = %s GROUP BY category, status ORDER BY category, status
            """,
                (business,),
            )
            studio = await service.many(
                connection,
                """
                SELECT state, created_at FROM product_ai.analyses WHERE business_id = %s
                ORDER BY created_at DESC, id DESC LIMIT 10
            """,
                (business,),
            )
        readiness = None
        if selected is not None:
            snapshot = await export_assessment.owner_snapshot(
                state.get_profile_pool,
                owner,
                selected,
                full=True,
                confirmation_provenance=True,
                expected_business=business,
            )
            if (
                snapshot.pilot
                and snapshot.business is not None
                and snapshot.product is not None
            ):
                result = export_readiness.assess_readiness(
                    snapshot.business, snapshot.product, analyses=snapshot.confirmations
                )
                readiness = [
                    {"id": row.id, **row.measure.model_dump()}
                    for row in result.readiness.dimensions
                ]
        trade = None
        try:
            if state.settings.retrieval_db_password.get_secret_value():
                trade = TradeContext(
                    observations=await market_intelligence.trade_context(
                        await state.get_trade_pool(), market
                    )
                )
        except (service.ProductError, ProfileDatabaseError):
            pass
        model = ArtisanDashboard.model_validate(
            {
                "catalogue": catalogue,
                "studio": studio,
                "readiness": readiness,
                "trade": trade,
            }
        )
        return reply(model.model_dump(mode="json"), 200)
    except DASHBOARD_ERRORS as exc:
        return dashboard_failure(exc)


@asynccontextmanager
async def dashboard_scope(
    request: Request, role: Literal["buyer", "operator"], *, write: bool = False
):
    owner = await require_actor(request, role)
    login = LocalBuyerDatabase if role == "buyer" else LocalOperatorDatabase
    pool = await request.app.state.get_dashboard_pool(role)
    async with profile_transaction(
        pool, owner, read_only=not write, login=login.expected_login
    ) as connection:
        allowed = await (
            await connection.execute(
                "SELECT app_access.require_dashboard_actor(%s, %s)", (role, write)
            )
        ).fetchone()
        if allowed != (True,):
            raise AdmissionError(403)
        yield connection, owner


def next_page(rows: list, page: int) -> int | None:
    return page + 1 if len(rows) > PAGE_SIZE and page < MAX_PAGE else None


@router.get("/me/buyer/gallery", response_model=GalleryPage)
async def buyer_gallery(
    request: Request,
    kind: Kind = "product",
    page: Page = 1,
    q: Annotated[str, Query(max_length=80)] = "",
    category: Category | None = None,
    craft: Craft | None = None,
    currency: Literal["LKR", "USD"] | None = None,
    minimum: Annotated[Decimal, Query(ge=0, le=999999999.99)] | None = None,
    maximum: Annotated[Decimal, Query(ge=0, le=999999999.99)] | None = None,
    availability: Literal["in_stock", "made_to_order", "enquire"] | None = None,
    sort: Literal["name", "price_asc", "price_desc"] = "name",
):
    try:
        async with dashboard_scope(request, "buyer") as (connection, owner):
            query = normalize("NFC", q).strip()
            if any(not value.isprintable() for value in query):
                raise service.invalid()
            if (
                minimum is not None or maximum is not None or sort != "name"
            ) and currency is None:
                raise service.invalid()
            if minimum is not None and maximum is not None and minimum > maximum:
                raise service.invalid()
            rows = await service.many(
                connection,
                """
                SELECT item.*, meta.craft_type, meta.offer, saved.target IS NOT NULL AS saved
                FROM gallery.current_items item LEFT JOIN gallery.saved_items saved
                  ON saved.buyer_id = %s AND saved.kind = item.kind AND saved.target = item.target
                LEFT JOIN marketplace.gallery_metadata meta ON item.kind = 'product' AND meta.target = item.target
                WHERE item.kind = %s
                  AND (%s::text IS NULL OR meta.craft_type = %s)
                  AND (%s::text IS NULL OR meta.offer ->> 'currency' = %s)
                  AND (%s::numeric IS NULL OR (meta.offer ->> 'price')::numeric >= %s)
                  AND (%s::numeric IS NULL OR (meta.offer ->> 'price')::numeric <= %s)
                  AND (%s::text IS NULL OR coalesce(meta.offer ->> 'availability', 'enquire') = %s)
                  AND (%s::text IS NULL OR item.category = %s OR (item.kind = 'artisan' AND EXISTS (
                      SELECT FROM gallery.current_items product WHERE product.kind = 'product'
                        AND product.slug = item.slug AND product.category = %s)))
                  AND (strpos(lower(item.name), lower(%s)) > 0 OR strpos(lower(item.business_name), lower(%s)) > 0)
                ORDER BY CASE WHEN %s = 'price_asc' THEN (meta.offer ->> 'price')::numeric END ASC NULLS LAST,
                         CASE WHEN %s = 'price_desc' THEN (meta.offer ->> 'price')::numeric END DESC NULLS LAST,
                         lower(item.name), item.target LIMIT %s OFFSET %s
            """,
                (
                    owner,
                    kind,
                    craft,
                    craft,
                    currency,
                    currency,
                    minimum,
                    minimum,
                    maximum,
                    maximum,
                    availability,
                    availability,
                    category,
                    category,
                    category,
                    query,
                    query,
                    sort,
                    sort,
                    PAGE_SIZE + 1,
                    (page - 1) * PAGE_SIZE,
                ),
            )
        # PostgreSQL decodes the JSONB image with its UUID still in JSON form.
        model = GalleryPage.model_validate_json(
            json.dumps({"items": rows[:PAGE_SIZE], "next_page": next_page(rows, page)})
        )
        return reply(model.model_dump(mode="json"), 200)
    except DASHBOARD_ERRORS as exc:
        return dashboard_failure(exc)


@router.get("/me/buyer/saved", response_model=SavedPage)
async def buyer_saved(request: Request, page: Page = 1):
    try:
        async with dashboard_scope(request, "buyer") as (connection, owner):
            rows = await service.many(
                connection,
                """
                SELECT saved.kind, saved.target,
                       CASE WHEN item.target IS NOT NULL THEN to_jsonb(item) || jsonb_build_object('saved', true, 'craft_type', meta.craft_type, 'offer', meta.offer) END AS item
                FROM gallery.saved_items saved LEFT JOIN gallery.current_items item
                  ON item.kind = saved.kind AND item.target = saved.target
                LEFT JOIN marketplace.gallery_metadata meta ON item.kind = 'product' AND meta.target = item.target
                WHERE saved.buyer_id = %s
                ORDER BY saved.saved_at DESC, saved.kind, saved.target LIMIT %s OFFSET %s
            """,
                (owner, PAGE_SIZE + 1, (page - 1) * PAGE_SIZE),
            )
        model = SavedPage.model_validate_json(
            json.dumps({"items": rows[:PAGE_SIZE], "next_page": next_page(rows, page)})
        )
        return reply(model.model_dump(mode="json"), 200)
    except DASHBOARD_ERRORS as exc:
        return dashboard_failure(exc)


@router.put("/me/buyer/saved/{kind}/{target}", status_code=204)
@router.delete("/me/buyer/saved/{kind}/{target}", status_code=204)
async def change_saved(request: Request, kind: Kind, target: str):
    try:
        async with dashboard_scope(request, "buyer", write=True) as (connection, owner):
            try:
                valid = (
                    (
                        len(target) == 24
                        and target.startswith("artisan-")
                        and all(char in "0123456789abcdef" for char in target[8:])
                    )
                    if kind == "artisan"
                    else bool(canonical_id(target, version=4))
                )
            except ValueError:
                valid = False
            if not valid:
                raise service.missing()
            if request.method == "PUT":
                saved = await service.one(
                    connection,
                    """
                    WITH eligible AS MATERIALIZED (
                        SELECT kind, target FROM gallery.current_items WHERE kind = %s AND target = %s
                    ), inserted AS (
                        INSERT INTO gallery.saved_items (buyer_id, kind, target)
                        SELECT %s, kind, target FROM eligible ON CONFLICT DO NOTHING
                    ) SELECT EXISTS (SELECT FROM eligible) AS eligible
                """,
                    (kind, target, owner),
                )
                if not saved or not saved["eligible"]:
                    raise service.missing()
            else:
                await connection.execute(
                    "DELETE FROM gallery.saved_items WHERE buyer_id = %s AND kind = %s AND target = %s",
                    (owner, kind, target),
                )
        return Response(status_code=204, headers={"Cache-Control": "private, no-store"})
    except DASHBOARD_ERRORS as exc:
        return dashboard_failure(exc)


@router.get("/me/operator/dashboard", response_model=OperatorDashboard)
async def operator_dashboard(request: Request):
    try:
        async with dashboard_scope(request, "operator") as (connection, _):
            data = await service.one(
                connection,
                """
                SELECT statement_timestamp() AS as_of,
                  ARRAY(SELECT to_jsonb(s) FROM operations.sources s ORDER BY code LIMIT 100) AS sources,
                  ARRAY(SELECT to_jsonb(r) FROM operations.ingestion r ORDER BY started_at DESC, source LIMIT 20) AS ingestion,
                  ARRAY(SELECT to_jsonb(q) FROM operations.quality q ORDER BY synthetic, outcome) AS quality,
                  ARRAY(SELECT to_jsonb(m) FROM operations.market m ORDER BY synthetic) AS market,
                  ARRAY(SELECT to_jsonb(k) FROM operations.knowledge k ORDER BY jurisdiction, language LIMIT 100) AS knowledge,
                  (SELECT to_jsonb(t) FROM operations.trade t) AS trade
                WHERE app_access.require_dashboard_actor('operator', false)
            """,
                (),
            )
            if data is None:
                raise AdmissionError(403)
        config = request.app.state.settings
        model = OperatorDashboard.model_validate(
            {
                **data,
                "vision": "gemini"
                if config.gemini_product_enabled
                else config.local_vision_runtime
                if config.local_vision_enabled
                else "disabled",
                "consultant": "disabled"
                if config.export_response_provider == "disabled"
                else "gemini"
                if config.gemini_consultant_enabled
                else "local-qwen"
                if config.local_consultant_article1_enabled
                else "deterministic",
                "portfolio": "gemini"
                if config.gemini_portfolio_enabled
                else "local-qwen"
                if config.local_portfolio_description_enabled
                else "disabled",
            }
        )
        return reply(model.model_dump(mode="json"), 200)
    except DASHBOARD_ERRORS as exc:
        return dashboard_failure(exc)
