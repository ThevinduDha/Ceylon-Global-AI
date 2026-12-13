from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field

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


class MatchRequest(AvailabilityQuery):
    limit: Annotated[int, Field(ge=1, le=25)] = 10
    signal_policy: Literal["available", "require_hybrid"] = "available"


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


class MarketScopeResult(StrictModel):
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
    missing_product_criteria: list[str]


class MarketResult(MarketScopeResult):
    modalities: Modalities


TradeIndicator = Literal["BM.GSR.MRCH.CD", "BX.GSR.MRCH.CD", "NE.TRD.GNFS.ZS"]


class TradeObservation(StrictModel):
    indicator_code: TradeIndicator
    economy_code: Market
    reporting_year: Annotated[int, Field(ge=2021, le=2025)]
    unit: Literal["current_usd", "percent_of_gdp"]
    observed_value: str | None
    observation_status: Literal["observed", "missing"]
    retrieved_at: datetime
    source_revision: str
    attribution: str


class TradeContext(StrictModel):
    kind: Literal["aggregate_trade"] = "aggregate_trade"
    observations: Annotated[list[TradeObservation], Field(max_length=15)]


class Availability(MarketResult):
    asking_price_cohort: Modality
    price_groups: list[OfferGroup]
    trade_context: TradeContext | None = None


MatchField = Literal["production_technique", "pattern", "colours", "materials"]
Signal = Literal["structured", "text", "visual"]
Score = Annotated[float, Field(ge=0, le=1, allow_inf_nan=False)]


class AttributeComparison(StrictModel):
    field: MatchField
    outcome: Literal[
        "matched",
        "partial_match",
        "different",
        "unknown_artisan",
        "unknown_candidate",
        "incompatible_vocabulary",
    ]
    artisan_values: list[str]
    candidate_values: list[str]
    similarity: Score | None


class MatchExplanation(StrictModel):
    evidence_mode: EvidenceMode
    attributes: list[AttributeComparison]
    comparable_field_count: int
    minimum_comparable_fields: int
    field_weights: dict[MatchField, Score]
    modality_values: dict[Signal, Score]
    effective_weights: dict[Signal, Score]
    excluded_signals: list[Reason]


class AskingOffer(StrictModel):
    amount: Decimal
    currency: Currency
    offer_basis: OfferBasis
    offer_kind: Literal["fixed", "range", "auction", "quote"]
    tax_included: bool | None


class MatchItem(StrictModel):
    rank_in_group: int | None
    listing_id: UUID
    observation_id: UUID
    run_id: UUID
    source: Source
    source_category: str
    mapping_provenance: str
    title: str
    comparison_type: ComparisonType
    evidence_mode: EvidenceMode
    target_market: Market
    observed_at: datetime
    observation_age_days: int
    freshness: Literal["recent", "eligible_with_age"]
    asking_offer: AskingOffer | None
    price_comparable: bool
    price_exclusion: str | None
    ranking_score: Score | None
    explanation: MatchExplanation


class MatchGroup(StrictModel):
    compared_fields: list[MatchField]
    modalities: list[Signal]
    signal_group: Literal[
        "structured_only",
        "structured_text",
        "structured_visual",
        "structured_text_visual",
        "unscored",
    ]
    pricing_status: Literal["quoted", "unpriced"]
    items: list[MatchItem]


class MatchCoverage(Coverage):
    rights_checked_at: datetime | None


class MatchResponse(MarketResult):
    ranking_version: Literal["market-ranking-v1"]
    coverage: MatchCoverage
    groups: list[MatchGroup]
    display_limit: int
    display_truncated: bool
