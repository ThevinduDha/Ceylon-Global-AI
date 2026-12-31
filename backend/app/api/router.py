from fastapi import APIRouter

from app.api.routes.actor import router as actor_router
from app.api.routes.business import router as business_router
from app.api.routes.consultation_history import router as consultation_history_router
from app.api.routes.dashboards import router as dashboard_router
from app.api.routes.export_assessment import router as export_assessment_router
from app.api.routes.export_consultant import router as export_consultant_router
from app.api.routes.health import router as health_router
from app.api.routes.market_intelligence import router as market_router
from app.api.routes.marketplace import router as marketplace_router
from app.api.routes.portfolio import router as portfolio_router
from app.api.routes.product_ai import (
    configuration_router as analysis_configuration_router,
)
from app.api.routes.product_ai import router as product_ai_router
from app.api.routes.product_embeddings import router as product_embeddings_router
from app.api.routes.products import router as products_router
from app.api.routes.profile import router as profile_router
from app.api.routes.public_portfolios import directory_router
from app.api.routes.public_portfolios import router as public_portfolios_router

api_router = APIRouter()
api_router.include_router(actor_router)
api_router.include_router(dashboard_router)
api_router.include_router(marketplace_router)
api_router.include_router(health_router)
api_router.include_router(profile_router)
api_router.include_router(business_router)
api_router.include_router(products_router)
api_router.include_router(product_ai_router)
api_router.include_router(analysis_configuration_router)
api_router.include_router(product_embeddings_router)
api_router.include_router(market_router)
api_router.include_router(portfolio_router)
api_router.include_router(public_portfolios_router)
api_router.include_router(directory_router)
api_router.include_router(export_consultant_router)
api_router.include_router(consultation_history_router)
api_router.include_router(export_assessment_router)
