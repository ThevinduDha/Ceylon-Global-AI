from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, Field

from app.schemas.export_readiness import Dimension, MeasureStatus
from app.schemas.market_intelligence import TradeContext
from app.schemas.marketplace import Offer
from app.schemas.portfolio import PublicImage, Slug
from app.schemas.product import Category, Craft, Status

Kind = Literal["artisan", "product"]
Nonnegative = Annotated[int, Field(ge=0)]


class CatalogueCount(BaseModel):
    category: Category
    status: Status
    count: Nonnegative


class StudioActivity(BaseModel):
    state: Literal["running", "succeeded", "failed"]
    created_at: datetime


class ReadinessDimension(BaseModel):
    id: Dimension
    status: MeasureStatus
    score_bp: int | None
    coverage_bp: int | None


class ArtisanDashboard(BaseModel):
    catalogue: list[CatalogueCount]
    studio: list[StudioActivity]
    readiness: list[ReadinessDimension] | None
    trade: TradeContext | None


class GalleryItem(BaseModel):
    kind: Kind
    target: str = Field(max_length=36)
    slug: Slug
    name: str = Field(min_length=1, max_length=120)
    business_name: str = Field(min_length=1, max_length=100)
    category: Category | None
    image: PublicImage
    has_contact: bool
    saved: bool
    craft_type: Craft | None = Field(
        default=None, exclude_if=lambda value: value is None
    )
    offer: Offer | None = Field(default=None, exclude_if=lambda value: value is None)


class SavedItem(BaseModel):
    kind: Kind
    target: str = Field(max_length=36)
    item: GalleryItem | None


class GalleryPage(BaseModel):
    items: list[GalleryItem]
    next_page: int | None


class SavedPage(BaseModel):
    items: list[SavedItem]
    next_page: int | None


class Source(BaseModel):
    code: str
    name: str
    kind: Literal["marketplace", "trade", "knowledge", "synthetic"]
    permission: Literal["verified", "pending", "restricted"]
    eligible: bool
    last_completed: datetime | None


class Ingestion(BaseModel):
    source: str
    kind: Literal["inspection", "market", "trade", "knowledge", "validation"]
    status: Literal["running", "succeeded", "partial", "failed"]
    synthetic: bool
    started_at: datetime
    accepted: Nonnegative
    rejected: Nonnegative
    quarantined: Nonnegative


class Quality(BaseModel):
    outcome: Literal["accepted", "rejected", "quarantined", "warning"]
    synthetic: bool
    count: Nonnegative


class MarketEvidence(BaseModel):
    synthetic: bool
    observations: Nonnegative
    complete: Nonnegative


class Knowledge(BaseModel):
    jurisdiction: str
    language: str
    documents: Nonnegative
    chunks: Nonnegative


class TradeEvidence(BaseModel):
    rows: Nonnegative
    available: Nonnegative
    last_retrieved: datetime | None


class OperatorDashboard(BaseModel):
    as_of: datetime
    sources: list[Source]
    ingestion: list[Ingestion]
    quality: list[Quality]
    market: list[MarketEvidence]
    knowledge: list[Knowledge]
    trade: TradeEvidence
    vision: Literal["disabled", "cpu-v5", "legacy-cu126", "gemini"]
    consultant: Literal["disabled", "deterministic", "local-qwen", "gemini"]
    portfolio: Literal["disabled", "local-qwen", "gemini"] = "disabled"
    api: Literal["responding"] = "responding"
