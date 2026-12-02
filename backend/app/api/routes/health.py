from typing import Literal

from fastapi import APIRouter, Request
from pydantic import BaseModel

router = APIRouter(tags=["health"])


class HealthResponse(BaseModel):
    status: Literal["ok"]
    service: Literal["ceylon-global-ai-api"]
    version: str


@router.get("/health", summary="Check API liveness")
async def health(request: Request) -> HealthResponse:
    return HealthResponse(
        status="ok",
        service="ceylon-global-ai-api",
        version=request.app.version,
    )
