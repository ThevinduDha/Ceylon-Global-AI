"""Wire contracts for owner costs and mode-scoped asking-price evidence."""

from datetime import datetime
from decimal import Context, Decimal, localcontext
from typing import Annotated, Literal
from uuid import UUID

from pydantic import (
    AfterValidator,
    Field,
    PlainSerializer,
    StringConstraints,
    model_validator,
)

from app.schemas.evidence import Identifier
from app.schemas.market_intelligence import (
    AvailabilityQuery,
    Coverage,
    Currency,
    EvidenceMode,
    MarketScopeResult,
    OfferBasis,
    Reason,
    Source,
    SourceCoverage,
)
from app.schemas.product import StrictModel


def money_bound(value: str) -> str:
    if Decimal(value) > 999_999_999_999_999:
        raise ValueError("Amount exceeds the evidence money limit")
    return value


def fractional_rate(value: str) -> str:
    if Decimal(value) >= 1:
        raise ValueError("Rate must be less than one")
    return value


MoneyText = Annotated[
    str,
    StringConstraints(pattern=r"^(0|[1-9][0-9]{0,14})([.][0-9]{1,8})?$", max_length=24),
    AfterValidator(money_bound),
]
Rate = Annotated[MoneyText, AfterValidator(fractional_rate)]
MoneyValue = Annotated[
    Decimal, PlainSerializer(lambda amount: format(amount, "f"), return_type=str)
]
Condition = Literal["new"]
TaxBasis = Literal["excluded", "included"]
Component = Literal["production", "packaging", "seller_shipping", "fixed_fees", "other"]
TargetKind = Literal["markup_on_cost", "margin_on_price"]
InputBasis = Literal["explicit_owner_value", "owner_confirmed_catalogue"]


class KnownCost(StrictModel):
    state: Literal["known"]
    amount: MoneyText


class OtherCostState(StrictModel):
    state: Literal["not_applicable", "unknown"]


CostComponent = KnownCost | OtherCostState


class MarkupTarget(StrictModel):
    kind: Literal["markup_on_cost"]
    rate: MoneyText


class MarginTarget(StrictModel):
    kind: Literal["margin_on_price"]
    rate: Rate


CostTarget = MarkupTarget | MarginTarget


class CostInputs(StrictModel):
    currency: Currency
    offer_basis: OfferBasis
    production: CostComponent = OtherCostState(state="unknown")
    packaging: CostComponent = OtherCostState(state="unknown")
    seller_shipping: CostComponent = OtherCostState(state="unknown")
    fixed_fees: CostComponent = OtherCostState(state="unknown")
    other: CostComponent = OtherCostState(state="unknown")
    percentage_fee_rate: Rate | None = None
    target: CostTarget | None = None

    @model_validator(mode="after")
    def check_denominator(self) -> "CostInputs":
        if (
            isinstance(self.target, MarginTarget)
            and self.percentage_fee_rate is not None
        ):
            with localcontext(Context(prec=17)):
                if Decimal(self.percentage_fee_rate) + Decimal(self.target.rate) >= 1:
                    raise ValueError("Fee and margin rates must sum to less than one")
        return self


class OwnerAskingPrice(StrictModel):
    amount: MoneyText
    currency: Currency
    offer_basis: OfferBasis
    tax_basis: TaxBasis
    condition: Condition


class PricingRequest(AvailabilityQuery):
    costs: CostInputs | None = None
    fx_rate_id: Identifier | None = None
    comparison_condition: Condition | None = None
    owner_asking_price: OwnerAskingPrice | None = None


class CostGuidance(StrictModel):
    status: Literal["ok", "partial", "missing_product_information", "not_requested"]
    origin: Literal["owner_cost_inputs"] = "owner_cost_inputs"
    currency: Currency | None = None
    offer_basis: OfferBasis | None = None
    components: dict[Component, CostComponent] = Field(default_factory=dict)
    production_basis: InputBasis | None = None
    cost_total: MoneyValue | None = None
    percentage_fee_rate: MoneyValue | None = None
    break_even_price: MoneyValue | None = None
    target_kind: TargetKind | None = None
    target_rate: MoneyValue | None = None
    target_price: MoneyValue | None = None
    rounding_policy: Literal["ceiling_currency_minor_unit"] = (
        "ceiling_currency_minor_unit"
    )
    assumptions: list[str] = Field(default_factory=list)
    missing_components: list[Component] = Field(default_factory=list)
    reasons: list[Reason] = Field(default_factory=list)


class PriceObservation(StrictModel):
    evidence_mode: EvidenceMode
    listing_id: UUID
    observation_id: UUID
    run_id: UUID
    source: Source
    observed_at: datetime
    observation_age_days: int
    freshness: Literal["recent", "eligible_with_age"]


class AskingPriceSummary(StrictModel):
    status: Literal[
        "ok", "insufficient_evidence", "missing_product_information", "unavailable"
    ]
    evidence_mode: EvidenceMode
    sample_count: int
    complete: bool
    minimum_sample_count: int
    currency: Currency
    offer_basis: OfferBasis
    unit: OfferBasis
    quantile_method: Literal["linear_n_minus_one"] = "linear_n_minus_one"
    price_basis: Literal["item_asking_price"] = "item_asking_price"
    offer_kind: Literal["fixed"] = "fixed"
    tax_basis: Literal["excluded", "unspecified"]
    condition: Literal["new", "unspecified"] | None
    shipping_included: Literal[False] = False
    rounding_policy: Literal["half_even_currency_minor_unit"] = (
        "half_even_currency_minor_unit"
    )
    first_observed_at: datetime | None
    last_observed_at: datetime | None
    freshness_counts: dict[Literal["recent", "eligible_with_age"], int]
    source_count: int
    largest_source_sample_count: int
    sources: list[SourceCoverage]
    provenance: list[PriceObservation]
    minimum: MoneyValue | None
    q1: MoneyValue | None
    median: MoneyValue | None
    q3: MoneyValue | None
    maximum: MoneyValue | None
    reasons: list[Reason]
    limitations: list[str]


class ConfirmedAskingPrice(OwnerAskingPrice):
    origin: Literal["owner_cost_inputs"] = "owner_cost_inputs"
    input_basis: InputBasis


class Positioning(StrictModel):
    status: Literal["ok", "unavailable", "not_requested"]
    evidence_mode: EvidenceMode
    position: Literal["below_q1", "q1_to_q3", "above_q3"] | None = None
    owner_asking_price: ConfirmedAskingPrice | None = None
    cost_floor_vs_q3: Literal["below_q3", "at_q3", "above_q3"] | None = None
    cost_floor_comparison_reason: str | None = None
    reasons: list[Reason] = Field(default_factory=list)


class PricingCoverage(Coverage):
    rights_checked_at: datetime | None


class PricingResponse(MarketScopeResult):
    pricing_version: Literal["market-pricing-v1"]
    coverage: PricingCoverage
    asking_price_summary: AskingPriceSummary
    cost_guidance: CostGuidance
    positioning: Positioning
