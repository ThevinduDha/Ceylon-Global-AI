from datetime import date, datetime
from typing import Literal
from uuid import UUID

from app.schemas.product import Category, Revision, StrictModel

EvidenceMode = Literal["observed", "synthetic_demo"]
Market = Literal["AUS", "DEU", "FRA", "GBR", "USA"]
Currency = Literal["AUD", "EUR", "GBP", "USD", "LKR"]
OfferBasis = Literal["each"]
ComparisonType = Literal[
    "batik_scarf", "batik_clothing", "textile_bag", "cushion_cover", "table_textile"
]
ComparisonTypeOrigin = Literal["owner_selected", "current_confirmation", "unknown"]


class AvailabilityQuery(StrictModel):
    expected_revision: Revision
    evidence_mode: EvidenceMode
    target_market: Market
    currency: Currency
    offer_basis: OfferBasis
    comparison_type: ComparisonType | None = None


class Reason(StrictModel):
    code: str
    field: str | None = None


class Coverage(StrictModel):
    eligible_listing_count: int
    priced_comparable_count: int
    source_count: int
    first_observed_at: datetime | None
    last_observed_at: datetime | None
    observations_as_of: datetime
    reference_date: date
    rights_checked_at: datetime
    window_days: int
    complete: bool
    exclusions: dict[str, int]


class Source(StrictModel):
    source_code: str
    attribution: str
    permission_revision: str


class SourceCoverage(Source):
    observation_count: int


class Modality(StrictModel):
    status: Literal["available", "unavailable"]
    reason: str | None = None


class Modalities(StrictModel):
    structured: Modality
    text: Modality
    visual: Modality


class OfferGroup(StrictModel):
    currency: Currency
    offer_basis: OfferBasis
    priced_comparable_count: int


class Availability(StrictModel):
    product_id: UUID
    product_revision: Revision
    category: Category
    evidence_mode: EvidenceMode
    target_market: Market
    currency: Currency
    offer_basis: OfferBasis
    comparison_type: ComparisonType | None
    comparison_type_origin: ComparisonTypeOrigin
    status: Literal[
        "ok", "partial", "insufficient_evidence", "missing_product_information"
    ]
    reasons: list[Reason]
    limitations: list[str]
    config_version: str
    taxonomy_version: str
    coverage: Coverage
    sources: list[SourceCoverage]
    modalities: Modalities
    asking_price_cohort: Modality
    price_groups: list[OfferGroup]
    missing_product_criteria: list[str]
