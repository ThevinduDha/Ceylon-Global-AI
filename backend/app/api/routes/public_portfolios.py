"""Anonymous delivery limited to valid current portfolio editions."""

import logging
import re

from fastapi import APIRouter, Request
from fastapi.routing import APIRoute
from starlette.responses import JSONResponse, Response

from app.api.routes.products import storage
from app.core.product_storage import StorageFailure, StorageObjectMissing
from app.core.profile_database import BOUNDARY_ERRORS, ProfileDatabaseError
from app.modules.portfolio_publication import public_edition, public_missing
from app.modules.products.service import ProductError
from app.schemas.portfolio import PublicPortfolio
from app.schemas.product import canonical_id

logger = logging.getLogger(__name__)
HEADERS = {
    "Cache-Control": "no-store",
    "X-Robots-Tag": "noindex, nofollow",
    "X-Content-Type-Options": "nosniff",
}
UNAVAILABLE = {
    "error": {
        "code": "SERVICE_UNAVAILABLE",
        "message": "The showcase service is unavailable.",
    }
}


class PublicPortfolioRoute(APIRoute):
    def get_route_handler(self):
        route = super().get_route_handler()

        async def deliver(request: Request):
            try:
                if request.query_params or not re.fullmatch(
                    r"artisan-[0-9a-f]{16}", request.path_params["slug"]
                ):
                    raise public_missing()
                return await route(request)
            except (ProductError, StorageObjectMissing, ValueError):
                code, message = public_missing().error
                return JSONResponse(
                    {"error": {"code": code, "message": message}}, 404, headers=HEADERS
                )
            except (ProfileDatabaseError, StorageFailure, *BOUNDARY_ERRORS):
                return JSONResponse(UNAVAILABLE, 503, headers=HEADERS)
            except Exception:  # noqa: BLE001 - do not disclose query or Storage details
                logger.error("Unexpected public portfolio delivery failure")
                return JSONResponse(UNAVAILABLE, 503, headers=HEADERS)

        return deliver


router = APIRouter(prefix="/public/portfolios", route_class=PublicPortfolioRoute)


async def load_edition(request: Request, slug: str):
    pool = await request.app.state.get_publication_pool()
    async with pool.connection(timeout=3) as connection:
        return await public_edition(connection, slug)


@router.get("/{slug}", response_model=PublicPortfolio)
async def read_public_portfolio(request: Request, slug: str):
    edition, _ = await load_edition(request, slug)
    return JSONResponse(edition.model_dump(mode="json"), headers=HEADERS)


@router.get(
    "/{slug}/images/{asset_id}",
    response_class=Response,
    responses={
        200: {
            "content": {
                "image/webp": {"schema": {"type": "string", "format": "binary"}}
            }
        }
    },
)
async def read_public_image(request: Request, slug: str, asset_id: str):
    asset = canonical_id(asset_id, version=4)
    _, assets = await load_edition(request, slug)
    if asset not in assets:
        raise public_missing()
    data = await storage(request).download(*assets[asset])
    return Response(data, media_type="image/webp", headers=HEADERS)
