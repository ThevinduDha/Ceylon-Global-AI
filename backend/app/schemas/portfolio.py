from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import Field, field_validator, model_validator

from app.schemas.product import (
    Category,
    Craft,
    Revision,
    StrictModel,
    canonical_id,
    canonical_text,
)


class PortfolioItem(StrictModel):
    product_id: UUID
    image_id: UUID | None

    @field_validator("product_id", "image_id", mode="before")
    @classmethod
    def validate_id(cls, value):
        return canonical_id(value) if isinstance(value, str) else value


class PortfolioInput(StrictModel):
    title: str | None
    introduction: str | None
    cover_image_id: UUID | None
    items: list[PortfolioItem] = Field(max_length=12)

    @field_validator("cover_image_id", mode="before")
    @classmethod
    def validate_id(cls, value):
        return canonical_id(value) if isinstance(value, str) else value

    @field_validator("title", "introduction")
    @classmethod
    def normalize_copy(cls, value, info):
        multiline = info.field_name == "introduction"
        return canonical_text(value, 1500 if multiline else 120, multiline=multiline)

    @model_validator(mode="after")
    def validate_selection(self):
        if len({item.product_id for item in self.items}) != len(self.items):
            raise ValueError("Select each product at most once.")
        if self.cover_image_id is not None and self.cover_image_id not in {
            item.image_id for item in self.items
        }:
            raise ValueError("The cover must be a selected image.")
        return self


class PortfolioUpdate(StrictModel):
    portfolio: PortfolioInput
    expected_revision: Revision


class Portfolio(PortfolioInput):
    id: UUID
    revision: Revision
    created_at: datetime
    updated_at: datetime
    publication: None = None


class PreviewImage(StrictModel):
    product_id: UUID
    image_id: UUID
    width: int
    height: int
    alt_text: str | None


class PreviewItem(StrictModel):
    name: str
    description: str | None
    category: Category
    craft_type: Craft
    image: PreviewImage | None


class PreviewCandidate(StrictModel):
    title: str | None
    introduction: str | None
    business_name: str
    cover_image: PreviewImage | None
    items: list[PreviewItem]


class PreviewIssue(StrictModel):
    code: Literal[
        "TITLE_REQUIRED",
        "INTRODUCTION_REQUIRED",
        "PRODUCT_REQUIRED",
        "ITEM_IMAGE_REQUIRED",
        "COVER_REQUIRED",
    ]
    product_id: UUID | None = None


class PortfolioPreview(StrictModel):
    revision: Revision
    candidate: PreviewCandidate
    issues: list[PreviewIssue]
    approval_token: None = None
    expires_at: None = None
