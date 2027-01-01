from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.profile import normalize_name

DISTRICT_PROVINCES = {
    district: province
    for province, districts in {
        "western": ("colombo", "gampaha", "kalutara"),
        "central": ("kandy", "matale", "nuwara_eliya"),
        "southern": ("galle", "matara", "hambantota"),
        "northern": ("jaffna", "kilinochchi", "mannar", "vavuniya", "mullaitivu"),
        "eastern": ("batticaloa", "ampara", "trincomalee"),
        "north_western": ("kurunegala", "puttalam"),
        "north_central": ("anuradhapura", "polonnaruwa"),
        "uva": ("badulla", "moneragala"),
        "sabaragamuwa": ("ratnapura", "kegalle"),
    }.items()
    for district in districts
}

BusinessType = Literal["individual_maker", "artisan_group", "small_business"]
BusinessStage = Literal["starting", "selling", "growing"]
Craft = Literal[
    "batik",
    "handmade_textiles",
    "wood_carving",
    "pottery_clay",
    "brass_metalwork",
    "lacework",
    "mask_making",
    "basketry_weaving",
    "gem_jewellery",
    "spices",
    "tea",
    "herbal_ayurvedic",
    "reed_rattan_bamboo",
    "other_craft",
]
SalesChannel = Literal[
    "direct_in_person",
    "markets_fairs",
    "retail_wholesale",
    "social_messaging",
    "online_store_marketplace",
]
MarketExperience = Literal["none", "local_only", "international_only", "both"]
Objective = Literal[
    "build_portfolio",
    "grow_local_sales",
    "find_export_markets",
    "understand_export_requirements",
    "improve_pricing",
    "improve_product_offer",
]


class BusinessInput(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    name: str = Field(
        description="1–100 Unicode code points after trimming approved edge whitespace."
    )
    business_type: BusinessType
    district_code: str = Field(json_schema_extra={"enum": list(DISTRICT_PROVINCES)})
    business_stage: BusinessStage
    primary_craft: Craft
    primary_crafts: list[Craft] | None = Field(
        default=None, min_length=1, max_length=14
    )
    other_craft_detail: str | None = Field(default=None, max_length=100)
    sales_channels: list[SalesChannel] = Field(default_factory=list, max_length=5)
    market_experience: MarketExperience | None = None
    objectives: list[Objective] = Field(default_factory=list, max_length=3)

    @model_validator(mode="after")
    def selected_crafts(self):
        selected = (
            self.primary_crafts
            if self.primary_crafts is not None
            else [self.primary_craft]
        )
        if len(selected) != len(set(selected)):
            raise ValueError("Choose each primary craft only once.")
        self.primary_crafts = sorted(selected)
        self.primary_craft = self.primary_crafts[0]
        if self.other_craft_detail is not None:
            self.other_craft_detail = normalize_name(self.other_craft_detail)
            if "other_craft" not in self.primary_crafts:
                raise ValueError("Other craft details require selecting Other.")
        return self

    @field_validator("name")
    @classmethod
    def canonical_name(cls, value: str) -> str:
        return normalize_name(value)

    @field_validator("district_code")
    @classmethod
    def known_district(cls, value: str) -> str:
        if value not in DISTRICT_PROVINCES:
            raise ValueError("Choose a supported district.")
        return value

    @field_validator("sales_channels", "objectives")
    @classmethod
    def canonical_choices(cls, value: list[str]) -> list[str]:
        if len(set(value)) != len(value):
            raise ValueError("Choose each option only once.")
        return sorted(value)


class BusinessReplacement(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    business: BusinessInput
    expected_revision: int = Field(ge=1, le=2_147_483_647)


class Business(BusinessInput):
    id: UUID
    province_code: str = Field(
        json_schema_extra={"enum": list(dict.fromkeys(DISTRICT_PROVINCES.values()))}
    )
    sales_channels: list[SalesChannel] = Field(max_length=5)
    market_experience: MarketExperience | None
    objectives: list[Objective] = Field(max_length=3)
    onboarding_completed_at: datetime
    created_at: datetime
    updated_at: datetime
    revision: int = Field(ge=1, le=2_147_483_647)
