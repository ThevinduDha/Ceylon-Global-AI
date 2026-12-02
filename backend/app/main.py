from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.core.config import Settings


def create_app(settings: Settings | None = None) -> FastAPI:
    config = settings if settings is not None else Settings()
    api = FastAPI(
        title=config.app_name,
        description="Backend API for the Ceylon Global AI platform",
        version=config.app_version,
        debug=config.debug,
    )
    api.state.settings = config

    api.add_middleware(
        CORSMiddleware,
        allow_origins=config.cors_allowed_origins,
        allow_methods=["GET"],
    )
    api.include_router(api_router)
    return api


app = create_app()
