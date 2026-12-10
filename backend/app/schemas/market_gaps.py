"""Language-neutral findings and evidence scopes for market gap analysis."""

from datetime import datetime
from typing import Literal

from pydantic import Field, model_validator

from app.schemas.market_intelligence import (
    AvailabilityQuery,
    ComparisonType,
    Coverage,
    Currency,
    EvidenceMode,
    Market,
    MarketScopeResult,
    MatchField,
    OfferBasis,
    SourceCoverage,
)
from app.schemas.market_pricing import (
    Condition,
    MoneyValue,
    OwnerAskingPrice,
    PriceObservation,
)
from app.schemas.product import Category, Revision, StrictModel

RuleCode = Literal[
    "sparse_comparable_coverage",
    "attribute_differentiation",
    "assortment_difference",
    "price_positioning",
    "missing_catalogue_attributes",
]
GapPolicy = Literal["market-gap-v1"]
FindingCategory = Literal["coverage", "attribute", "assortment", "price", "catalogue"]


class GapRequest(AvailabilityQuery):
    comparison_market: Market | None = None
    comparison_currency: Currency | None = None
    comparison_condition: Condition | None = None
    owner_asking_price: OwnerAskingPrice | None = None

    @model_validator(mode="after")
    def require_distinct_comparison_scope(self) -> "GapRequest":
        if (self.comparison_market is None) != (self.comparison_currency is None):
            raise ValueError("Supply the comparison market and currency together")
        if self.comparison_market == self.target_market:
            raise ValueError("Comparison market must differ from target market")
        return self


class GapCoverage(Coverage):
    rights_checked_at: datetime | None


class GapMetric(StrictModel):
    code: str
    value: int | MoneyValue | None
    denominator: int | None = None


class GapEvidence(StrictModel):
    evidence_mode: EvidenceMode
    market: Market
    currency: Currency
    offer_basis: OfferBasis
    category: Category
    comparison_type: ComparisonType | None
    scope: Literal["category", "subtype"]
    coverage: Coverage
    freshness_counts: dict[Literal["recent", "eligible_with_age"], int]
    sources: list[SourceCoverage]
    observation_refs: list[PriceObservation]


class AttributeScope(StrictModel):
    field: MatchField
    comparison: Literal["individual_value", "exact_combination"]
    values: list[str]


class GapSignal(StrictModel):
    finding_id: str
    rule_code: RuleCode
    rule_version: GapPolicy = "market-gap-v1"
    finding_category: FindingCategory
    kind: Literal["evidence", "inferred_opportunity", "insufficient_evidence"]
    status: Literal["supported", "unavailable", "review"]
    origin: Literal["market_evidence", "catalogue"]
    evidence_mode: EvidenceMode | None
    product_revision: Revision
    category: Category
    comparison_type: ComparisonType | None
    market: Market | None = None
    sample_size: int | None = None
    known_value_coverage: MoneyValue | None = None
    field: str | None = None
    attribute: AttributeScope | None = None
    metrics: list[GapMetric] = Field(default_factory=list)
    evidence: GapEvidence | None = None
    comparison_evidence: GapEvidence | None = None
    explanation_code: str
    action_code: str | None = None
    unavailable_reason: str | None = None
    pricing_version: Literal["market-pricing-v1"] | None = None
    limitations: list[str] = Field(default_factory=list)


class GapResponse(MarketScopeResult):
    gap_version: GapPolicy = "market-gap-v1"
    coverage: GapCoverage
    comparison_market: Market | None
    comparison_currency: Currency | None
    signals: list[GapSignal]
