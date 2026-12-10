"""Read-only per-unit costs and rights-scoped asking-price statistics."""

from collections import Counter
from dataclasses import dataclass
from datetime import datetime
from decimal import (
    ROUND_CEILING,
    ROUND_HALF_EVEN,
    Context,
    Decimal,
    DecimalException,
    localcontext,
)
from typing import get_args
from uuid import UUID

from app.core.profile_database import Connection
from app.modules import market_intelligence as market
from app.modules.products import service
from app.schemas.market_intelligence import Currency, Reason, SourceCoverage
from app.schemas.market_pricing import (
    AskingPriceSummary,
    Component,
    ConfirmedAskingPrice,
    CostGuidance,
    KnownCost,
    Positioning,
    PriceObservation,
    PricingCoverage,
    PricingRequest,
    PricingResponse,
)

PRICING_VERSION = "market-pricing-v1"
ARITHMETIC = Context(prec=64, rounding=ROUND_HALF_EVEN)
CENT = Decimal("0.01")
MINOR_UNIT: dict[Currency, Decimal] = {
    "AUD": CENT,
    "EUR": CENT,
    "GBP": CENT,
    "LKR": CENT,
    "USD": CENT,
}
COMPONENTS = get_args(Component)
MAX_PROVENANCE = 5
PROBABILITIES = (Decimal("0.25"), Decimal("0.50"), Decimal("0.75"))


@dataclass(frozen=True)
class PricingProduct:
    context: market.ProductContext
    currency: Currency | None
    production_cost: Decimal | None
    selling_price: Decimal | None


async def product_snapshot(
    connection: Connection, business_id: UUID, product_id: UUID, request: PricingRequest
) -> PricingProduct:
    product = await service.owned_product(connection, business_id, product_id)
    context = await market.resolve_product_context(
        connection, business_id, product_id, request, product
    )
    return PricingProduct(
        context,
        product["currency"],
        product["production_cost"],
        product["selling_price"],
    )


def minimum_price(
    numerator: Decimal, denominator: Decimal, minor_unit: Decimal
) -> Decimal:
    if denominator <= 0:
        raise service.invalid()
    rounded = (numerator / denominator).quantize(minor_unit, rounding=ROUND_CEILING)
    if rounded * denominator < numerator:
        raise service.invalid()
    return rounded


def cost_guidance(request: PricingRequest, product: PricingProduct) -> CostGuidance:
    costs = request.costs
    if costs is None:
        return CostGuidance(status="not_requested")
    components = {name: getattr(costs, name) for name in COMPONENTS}
    missing = [
        name for name, component in components.items() if component.state == "unknown"
    ]
    reasons = [Reason(code="missing_cost_component", field=name) for name in missing]
    fee = (
        Decimal(costs.percentage_fee_rate)
        if costs.percentage_fee_rate is not None
        else None
    )
    if fee is None:
        reasons.append(
            Reason(code="missing_percentage_fee_rate", field="percentage_fee_rate")
        )
    target = costs.target
    rate = Decimal(target.rate) if target is not None else None
    production_basis = None
    total = floor = target_price = None
    status = "missing_product_information"
    try:
        with localcontext(ARITHMETIC):
            amounts = {
                name: Decimal(cost.amount)
                for name, cost in components.items()
                if isinstance(cost, KnownCost)
            }
            if "production" in amounts:
                production_basis = "explicit_owner_value"
                if (
                    costs.currency == product.currency
                    and amounts["production"] == product.production_cost
                ):
                    amounts["production"] = product.production_cost
                    production_basis = "owner_confirmed_catalogue"
            if not missing:
                total = sum(amounts.values(), Decimal(0))
            if total is not None and fee is not None:
                denominator = 1 - fee
                minor_unit = MINOR_UNIT[costs.currency]
                floor = minimum_price(total, denominator, minor_unit)
                status = "ok"
                if target is not None:
                    if total.is_zero():
                        reasons.append(
                            Reason(
                                code="undefined_markup_at_zero_cost"
                                if target.kind == "markup_on_cost"
                                else "undefined_margin_at_zero_price",
                                field="target",
                            )
                        )
                        status = "partial"
                    elif target.kind == "markup_on_cost":
                        target_price = minimum_price(
                            total * (1 + rate), denominator, minor_unit
                        )
                    else:
                        target_price = minimum_price(
                            total, denominator - rate, minor_unit
                        )
    except DecimalException:
        raise service.invalid() from None
    return CostGuidance(
        status=status,
        currency=costs.currency,
        offer_basis=costs.offer_basis,
        components=components,
        production_basis=production_basis,
        cost_total=total,
        percentage_fee_rate=fee,
        break_even_price=floor,
        target_kind=target.kind if target else None,
        target_rate=rate,
        target_price=target_price,
        assumptions=[
            "confirmed_costs_per_sellable_item",
            "proportional_fee_on_pre_tax_item_price",
            "fixed_charges_allocated_per_item",
            "cost_scope_limited_to_declared_components",
        ],
        missing_components=missing,
        reasons=reasons,
    )


def linear_quantile(values: list[Decimal], p: Decimal) -> Decimal:
    """Interpolate over already sorted prices using the zero-based n minus one index."""
    with localcontext(ARITHMETIC):
        h = (len(values) - 1) * p
        lower = int(h)
        upper = min(lower + 1, len(values) - 1)
        return values[lower] + (h - lower) * (values[upper] - values[lower])


@dataclass(frozen=True)
class Distribution:
    q1: Decimal
    median: Decimal
    q3: Decimal


@dataclass(frozen=True)
class PriceSample:
    summary: AskingPriceSummary
    unrounded: Distribution | None


def asking_prices(
    request: PricingRequest, evidence: market.Retrieval, *, unavailable: bool = False
) -> PriceSample:
    demo = request.evidence_mode == "synthetic_demo"
    selected = evidence.scope.product.comparison_type
    eligible = evidence.price_comparables()
    if unavailable:
        rows, reason, status = (), "market_reader_unavailable", "unavailable"
    elif selected is None:
        code = (
            "missing_comparison_type"
            if evidence.scope.product.category in market.SOURCE_CATEGORIES
            else "unmapped_category"
        )
        rows, reason, status = (), code, "missing_product_information"
    elif not eligible:
        rows, status = (), "insufficient_evidence"
        if not evidence.complete:
            reason = "incomplete_coverage"
        else:
            reason = (
                "no_authorized_evidence"
                if not evidence.checked_observations
                else "insufficient_comparables"
            )
    elif not demo and request.comparison_condition is None:
        rows, reason, status = (
            (),
            "missing_comparison_condition",
            "missing_product_information",
        )
    else:
        rows = tuple(
            row
            for row in eligible
            if not demo or (row.tax_included is None and row.listing_condition is None)
        )
        if not evidence.complete:
            reason = "incomplete_coverage"
        elif len(rows) < market.MIN_PRICE_COHORT:
            reason = "insufficient_comparables"
        else:
            reason = None
        status = "insufficient_evidence" if reason else "ok"
    if len({row.listing_id for row in rows}) != len(rows) or any(
        row.asking_price is None
        or row.currency != request.currency
        or row.offer_basis != request.offer_basis
        or row.evidence_mode != request.evidence_mode
        or row.target_market != request.target_market
        or row.comparison_type != selected
        or row.catalogue_category != evidence.scope.product.category
        for row in rows
    ):
        raise market.unavailable()

    distribution = None
    display = dict.fromkeys(("minimum", "q1", "median", "q3", "maximum"))
    if status == "ok":
        prices = sorted(row.asking_price for row in rows)
        try:
            with localcontext(ARITHMETIC):
                distribution = Distribution(
                    *(linear_quantile(prices, p) for p in PROBABILITIES)
                )
                display = {
                    key: amount.quantize(
                        MINOR_UNIT[request.currency], rounding=ROUND_HALF_EVEN
                    )
                    for key, amount in zip(
                        display,
                        (
                            prices[0],
                            distribution.q1,
                            distribution.median,
                            distribution.q3,
                            prices[-1],
                        ),
                        strict=True,
                    )
                }
        except DecimalException:
            raise market.unavailable() from None

    counts = Counter(row.source.source_code for row in rows)
    sources = {row.source.source_code: row.source for row in rows}
    dates = [row.observed_at for row in rows]
    limitations = [
        "asking_prices_only",
        "buyer_shipping_excluded",
        "source_coverage_limited",
    ]
    if demo:
        limitations.extend(
            ("synthetic_demonstration_only", "unspecified_demo_condition_and_tax")
        )
        if selected is not None and not unavailable and len(rows) != len(eligible):
            limitations.append("incompatible_demo_condition_or_tax_excluded")
    return PriceSample(
        AskingPriceSummary(
            status=status,
            evidence_mode=request.evidence_mode,
            sample_count=len(rows),
            complete=evidence.complete,
            minimum_sample_count=market.MIN_PRICE_COHORT,
            currency=request.currency,
            offer_basis=request.offer_basis,
            unit=request.offer_basis,
            tax_basis="unspecified" if demo else "excluded",
            condition="unspecified" if demo else request.comparison_condition,
            first_observed_at=min(dates, default=None),
            last_observed_at=max(dates, default=None),
            freshness_counts=dict(Counter(row.freshness for row in rows)),
            source_count=len(counts),
            largest_source_sample_count=max(counts.values(), default=0),
            sources=[
                SourceCoverage(
                    **sources[code].model_dump(), observation_count=counts[code]
                )
                for code in sorted(sources)
            ],
            provenance=[
                PriceObservation(
                    evidence_mode=row.evidence_mode,
                    listing_id=row.listing_id,
                    observation_id=row.observation_id,
                    run_id=row.run_id,
                    source=row.source,
                    observed_at=row.observed_at,
                    observation_age_days=row.observation_age_days,
                    freshness=row.freshness,
                )
                for row in rows[:MAX_PROVENANCE]
            ],
            reasons=[Reason(code=reason)] if reason else [],
            limitations=limitations,
            **display,
        ),
        distribution,
    )


def comparison_reason(
    sample: PriceSample, currency: Currency, offer_basis: str
) -> str | None:
    summary = sample.summary
    if summary.currency != currency:
        return "incompatible_currency"
    if summary.offer_basis != offer_basis:
        return "incompatible_offer_basis"
    if sample.unrounded is None:
        return summary.reasons[0].code
    if summary.tax_basis == "unspecified":
        return "unknown_tax_basis"
    if summary.condition != "new":
        return "unknown_condition"
    return None


def price_position(
    request: PricingRequest,
    product: PricingProduct,
    sample: PriceSample,
    costs: CostGuidance,
) -> Positioning:
    proposal = request.owner_asking_price
    result = Positioning(status="not_requested", evidence_mode=request.evidence_mode)
    unrounded = sample.unrounded
    if costs.break_even_price is not None:
        reason = comparison_reason(sample, costs.currency, costs.offer_basis)
        result.cost_floor_comparison_reason = reason
        if reason is None:
            result.status = "ok"
            floor = costs.break_even_price
            result.cost_floor_vs_q3 = (
                "above_q3"
                if floor > unrounded.q3
                else "at_q3"
                if floor == unrounded.q3
                else "below_q3"
            )
    if proposal is None:
        return result
    amount = Decimal(proposal.amount)
    catalogue = (
        product.selling_price
        if proposal.currency == product.currency and amount == product.selling_price
        else None
    )
    result.owner_asking_price = ConfirmedAskingPrice(
        **proposal.model_dump(exclude={"amount"}),
        amount=proposal.amount if catalogue is None else format(catalogue, "f"),
        input_basis="explicit_owner_value"
        if catalogue is None
        else "owner_confirmed_catalogue",
    )
    reason = comparison_reason(sample, proposal.currency, proposal.offer_basis)
    if reason is None and proposal.tax_basis != sample.summary.tax_basis:
        reason = "incompatible_tax_basis"
    if reason is None and proposal.condition != sample.summary.condition:
        reason = "incompatible_condition"
    if reason:
        result.status = "unavailable"
        result.reasons = [Reason(code=reason)]
    else:
        result.status = "ok"
        result.position = (
            "below_q1"
            if amount < unrounded.q1
            else "above_q3"
            if amount > unrounded.q3
            else "q1_to_q3"
        )
    return result


def pricing_response(
    request: PricingRequest,
    product: PricingProduct,
    evidence: market.Retrieval,
    costs: CostGuidance,
    checked_at: datetime | None,
    *,
    unavailable: bool = False,
) -> PricingResponse:
    if evidence.scope.product != product.context or evidence.scope.query != request:
        raise market.unavailable()
    sample = asking_prices(request, evidence, unavailable=unavailable)
    summary = sample.summary
    positioning = price_position(request, product, sample, costs)
    scope = product.context
    status = "ok"
    if (
        summary.status != "ok"
        or costs.status not in {"not_requested", "ok"}
        or positioning.status == "unavailable"
    ):
        if summary.status == "ok" or costs.break_even_price is not None:
            status = "partial"
        elif summary.status == "missing_product_information":
            status = "missing_product_information"
        else:
            status = "insufficient_evidence"
    missing = [*costs.missing_components]
    if summary.status == "missing_product_information":
        missing.append(
            {
                "unmapped_category": "category",
                "missing_comparison_type": "comparison_type",
                "missing_comparison_condition": "comparison_condition",
            }[summary.reasons[0].code]
        )
    if any(reason.code == "missing_percentage_fee_rate" for reason in costs.reasons):
        missing.append("percentage_fee_rate")
    coverage = evidence.coverage(checked_at or evidence.scope.cutoff)
    coverage_data = coverage.model_dump(exclude={"rights_checked_at"})
    return PricingResponse(
        product_id=scope.product_id,
        product_revision=scope.revision,
        category=scope.category,
        evidence_mode=request.evidence_mode,
        target_market=request.target_market,
        currency=request.currency,
        offer_basis=request.offer_basis,
        comparison_type=scope.comparison_type,
        comparison_type_origin=scope.comparison_type_origin,
        status=status,
        reasons=[*summary.reasons, *costs.reasons, *positioning.reasons],
        limitations=[*summary.limitations, "possible_cross_source_duplicates"],
        config_version=market.CONFIG_VERSION,
        taxonomy_version=market.TAXONOMY_VERSION,
        coverage=PricingCoverage(**coverage_data, rights_checked_at=checked_at),
        sources=evidence.sources(),
        missing_product_criteria=missing,
        pricing_version=PRICING_VERSION,
        asking_price_summary=summary,
        cost_guidance=costs,
        positioning=positioning,
    )
