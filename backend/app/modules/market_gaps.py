"""Evidence-scoped, deterministic gap rules for the market intelligence pilot."""

from collections import Counter
from dataclasses import dataclass, replace
from datetime import datetime
from decimal import ROUND_HALF_EVEN, Context, Decimal, localcontext
from fractions import Fraction
from uuid import UUID

from psycopg_pool import AsyncConnectionPool

from app.core.profile_database import Connection, ProfileDatabaseError
from app.modules import market_intelligence as market
from app.modules import market_matching as matching
from app.modules import market_pricing as pricing
from app.modules.products import service
from app.schemas.market_gaps import (
    AttributeScope,
    FindingCategory,
    GapCoverage,
    GapEvidence,
    GapMetric,
    GapRequest,
    GapResponse,
    GapSignal,
    RuleCode,
)
from app.schemas.market_intelligence import (
    AvailabilityQuery,
    Currency,
    Market,
    MatchField,
    Reason,
)
from app.schemas.market_pricing import PriceObservation, PricingRequest

MIN_LISTINGS = 5
MIN_KNOWN_COVERAGE = Fraction(4, 5)
UNCOMMON_BELOW = Fraction(1, 5)
ASSORTMENT_DIFFERENCE_AT_LEAST = Fraction(1, 5)
MAX_OBSERVATION_REFS = 3
MAX_SOURCE_REFS = 4
NATIVE_CURRENCY: dict[Market, Currency] = {
    "AUS": "AUD",
    "DEU": "EUR",
    "FRA": "EUR",
    "GBR": "GBP",
    "USA": "USD",
}
CATALOGUE_ACTIONS = {
    "colours": "confirm_colours",
    "materials": "confirm_materials",
    "pattern": "confirm_pattern_if_known",
    "production_technique": "confirm_production_technique",
    "selling_price": "supply_comparable_asking_price",
    "production_cost": "review_confirmed_cost_inputs",
}
ASSORTMENT_MARKETS = ("target", "comparison")
FINDING_CATEGORIES: dict[RuleCode, FindingCategory] = {
    "sparse_comparable_coverage": "coverage",
    "attribute_differentiation": "attribute",
    "assortment_difference": "assortment",
    "price_positioning": "price",
    "missing_catalogue_attributes": "catalogue",
}
SCOPE_ACTIONS = {
    "missing_comparison_type": "select_comparable_subtype",
    "unmapped_category": "review_catalogue_category",
}


@dataclass(frozen=True)
class GapProduct:
    price_context: pricing.PricingProduct
    attributes: matching.Attributes

    @property
    def context(self) -> market.ProductContext:
        return self.price_context.context


async def product_snapshot(
    connection: Connection, business_id: UUID, product_id: UUID, request: GapRequest
) -> GapProduct:
    product = await service.owned_product(connection, business_id, product_id)
    context = await market.resolve_product_context(
        connection, business_id, product_id, request, product
    )
    attributes = await matching.catalogue_attributes(
        connection, business_id, context, product
    )
    return GapProduct(
        pricing.PricingProduct(
            context,
            product["currency"],
            product["production_cost"],
            product["selling_price"],
        ),
        attributes,
    )


@dataclass(frozen=True)
class CheckedCohort:
    result: market.Retrieval
    checked_at: datetime

    def evidence(self) -> GapEvidence:
        result = self.result
        scope = result.scope
        return GapEvidence(
            evidence_mode=scope.query.evidence_mode,
            market=scope.query.target_market,
            currency=scope.query.currency,
            offer_basis=scope.query.offer_basis,
            category=scope.product.category,
            comparison_type=scope.product.comparison_type,
            scope="subtype" if scope.product.comparison_type else "category",
            coverage=result.coverage(self.checked_at),
            freshness_counts=dict(Counter(row.freshness for row in result.candidates)),
            sources=result.sources()[:MAX_SOURCE_REFS],
            observation_refs=[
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
                for row in result.candidates[:MAX_OBSERVATION_REFS]
            ],
        )


def assortment_scopes(
    scope: market.Scope, request: GapRequest
) -> tuple[market.Scope, market.Scope] | str:
    if request.comparison_market is None:
        return "comparison_market_required"
    if scope.product.category not in market.SOURCE_CATEGORIES:
        return "unmapped_category"
    if (
        request.currency != NATIVE_CURRENCY[request.target_market]
        or request.comparison_currency != NATIVE_CURRENCY[request.comparison_market]
    ):
        return "incompatible_assortment_currency"
    product = replace(
        scope.product, comparison_type=None, comparison_type_origin="unknown"
    )
    values = request.model_dump(include=set(AvailabilityQuery.model_fields))
    target = AvailabilityQuery.model_validate(values | {"comparison_type": None})
    comparison = AvailabilityQuery.model_validate(
        values
        | {
            "comparison_type": None,
            "target_market": request.comparison_market,
            "currency": request.comparison_currency,
        }
    )
    return replace(scope, query=target, product=product), replace(
        scope, query=comparison, product=product
    )


async def read_assortment(
    pool: AsyncConnectionPool[Connection], scopes: tuple[market.Scope, market.Scope]
) -> tuple[market.Retrieval, market.Retrieval] | str:
    try:
        target = await market.retrieve(pool, scopes[0])
        comparison = await market.retrieve(pool, scopes[1])
        return target, comparison
    except (ProfileDatabaseError, service.ProductError) as exc:
        if isinstance(exc, service.ProductError) and exc.status != 503:
            raise
        return "comparison_market_unavailable"


async def verify_cohorts(
    pool: AsyncConnectionPool[Connection] | None,
    primary: market.Retrieval | None,
    comparison: tuple[market.Retrieval, market.Retrieval] | str,
) -> tuple[CheckedCohort | None, tuple[CheckedCohort, CheckedCohort] | str]:
    if pool is None:
        assert primary is None and isinstance(comparison, str)
        return None, comparison
    if not isinstance(comparison, str):
        target, other = comparison
        results = (target, other) if primary is None else (primary, target, other)
        try:
            checked_at = await market.recheck_rights(pool, *results)
        except service.ProductError as exc:
            if exc.status != 503:
                raise
            comparison = "comparison_market_unavailable"
        else:
            return (
                CheckedCohort(primary, checked_at) if primary is not None else None,
                (CheckedCohort(target, checked_at), CheckedCohort(other, checked_at)),
            )
    if primary is None:
        return None, comparison
    return CheckedCohort(
        primary, await market.recheck_rights(pool, primary)
    ), comparison


def proportion(part: int, total: int) -> Fraction | None:
    return Fraction(part, total) if total else None


def display_fraction(value: Fraction | None) -> Decimal | None:
    if value is None:
        return None
    with localcontext(Context(prec=32, rounding=ROUND_HALF_EVEN)):
        return (Decimal(value.numerator) / value.denominator).quantize(
            Decimal("0.000001")
        )


def market_finding(
    rule: RuleCode,
    scope: market.Scope,
    evidence: GapEvidence | None,
    *,
    key: str | None = None,
    reason: str | None = None,
    action: str | None = None,
    explanation: str | None = None,
    inferred: bool = False,
) -> GapSignal:
    mode = scope.query.evidence_mode
    limits = ["scoped_sample_only", "demand_unmeasured"]
    if mode == "synthetic_demo":
        limits.append("synthetic_demonstration_only")
    identity = [
        rule,
        mode,
        scope.query.target_market,
        scope.query.currency,
        scope.product.category,
    ]
    if scope.product.comparison_type:
        identity.append(scope.product.comparison_type)
    if key:
        identity.append(key)
    return GapSignal(
        finding_id=":".join(identity),
        rule_code=rule,
        finding_category=FINDING_CATEGORIES[rule],
        kind="insufficient_evidence"
        if reason
        else "inferred_opportunity"
        if inferred
        else "evidence",
        status="unavailable" if reason else "supported",
        origin="market_evidence",
        evidence_mode=mode,
        product_revision=scope.product.revision,
        category=scope.product.category,
        comparison_type=scope.product.comparison_type,
        market=scope.query.target_market,
        sample_size=evidence.coverage.eligible_listing_count if evidence else None,
        evidence=evidence,
        explanation_code=reason or explanation or rule,
        action_code=action,
        unavailable_reason=reason,
        limitations=limits,
    )


def cohort_reason(cohort: CheckedCohort) -> str | None:
    result = cohort.result
    if not result.complete:
        return "incomplete_coverage"
    if not result.checked_observations:
        return "no_authorized_evidence"
    if not result.candidates:
        return "no_eligible_observations"
    if len(result.candidates) < MIN_LISTINGS:
        return "insufficient_comparables"
    return None


def scope_reason(scope: market.Scope) -> str:
    return (
        "unmapped_category"
        if scope.product.category not in market.SOURCE_CATEGORIES
        else "missing_comparison_type"
    )


def values_for(field: MatchField, attributes: matching.Attributes) -> frozenset[str]:
    value = getattr(attributes, field)
    values = frozenset((value,)) if isinstance(value, str) else frozenset(value or ())
    return values if values <= matching.VOCABULARY[field] else frozenset()


def attribute_findings(
    scope: market.Scope,
    product: GapProduct,
    cohort: CheckedCohort | None,
    evidence: GapEvidence | None,
) -> list[GapSignal]:
    if cohort is None:
        return [
            market_finding(
                "attribute_differentiation", scope, None, reason=scope_reason(scope)
            )
        ]
    candidate_attributes = [
        matching.candidate_attributes(row) for row in cohort.result.candidates
    ]
    size = len(candidate_attributes)
    blocked = cohort_reason(cohort)
    findings = []
    for field in matching.VOCABULARY:
        owner = values_for(field, product.attributes)
        if not owner:
            continue
        known = [
            values for row in candidate_attributes if (values := values_for(field, row))
        ]
        coverage = proportion(len(known), size)
        reason = blocked
        if reason is None and (
            len(known) < MIN_LISTINGS or coverage < MIN_KNOWN_COVERAGE
        ):
            reason = "insufficient_known_attribute_coverage"
        comparisons = [("individual_value", [value]) for value in sorted(owner)]
        if len(owner) > 1:
            comparisons.append(("exact_combination", sorted(owner)))
        for comparison, values in comparisons:
            count = (
                sum(values[0] in listing for listing in known)
                if comparison == "individual_value"
                else sum(owner == listing for listing in known)
            )
            frequency = proportion(count, len(known)) if reason is None else None
            uncommon = frequency is not None and frequency < UNCOMMON_BELOW
            observed_uncommon = uncommon and scope.query.evidence_mode == "observed"
            finding = market_finding(
                "attribute_differentiation",
                scope,
                evidence,
                key=f"{field}:{comparison}:{'+'.join(values)}",
                reason=reason,
                explanation="attribute_uncommon_in_sample"
                if uncommon
                else "attribute_frequency_measured",
                action="collect_more_authorized_evidence"
                if reason
                else "investigate_customer_preferences"
                if observed_uncommon
                else None,
                inferred=observed_uncommon,
            )
            finding.attribute = AttributeScope(
                field=field, comparison=comparison, values=values
            )
            finding.known_value_coverage = display_fraction(coverage)
            finding.metrics = [
                GapMetric(code="known_listings", value=len(known), denominator=size),
                GapMetric(
                    code="missing_or_incompatible_listings",
                    value=size - len(known),
                    denominator=size,
                ),
                GapMetric(
                    code="matching_listings",
                    value=count if known else None,
                    denominator=len(known),
                ),
                GapMetric(
                    code="attribute_frequency",
                    value=display_fraction(frequency),
                    denominator=len(known),
                ),
            ]
            finding.limitations.append("buyer_preferences_unmeasured")
            findings.append(finding)
    if findings:
        return findings
    return [
        market_finding(
            "attribute_differentiation",
            scope,
            evidence,
            reason=blocked or "missing_confirmed_attributes",
            action="review_catalogue_attributes",
        )
    ]


def assortment_findings(
    scope: market.Scope,
    comparison: tuple[CheckedCohort, CheckedCohort] | str,
) -> list[GapSignal]:
    if isinstance(comparison, str):
        return [
            market_finding(
                "assortment_difference",
                scope,
                None,
                reason=comparison,
                action="select_comparison_market"
                if comparison == "comparison_market_required"
                else "review_assortment_scope",
            )
        ]
    target, other = comparison
    category_scope = target.result.scope
    target_evidence, other_evidence = target.evidence(), other.evidence()
    counts = [
        Counter(
            row.comparison_type
            for row in cohort.result.candidates
            if row.comparison_type
        )
        for cohort in comparison
    ]
    known_totals = [sum(count.values()) for count in counts]
    totals = [
        target_evidence.coverage.eligible_listing_count,
        other_evidence.coverage.eligible_listing_count,
    ]
    reason = cohort_reason(target) or cohort_reason(other)
    if reason is None and any(
        known < MIN_LISTINGS or Fraction(known, total) < MIN_KNOWN_COVERAGE
        for known, total in zip(known_totals, totals, strict=True)
    ):
        reason = "insufficient_known_subtype_coverage"
    metrics = [
        metric
        for prefix, known, total in zip(
            ASSORTMENT_MARKETS, known_totals, totals, strict=True
        )
        for metric in (
            GapMetric(code=f"{prefix}_eligible_listings", value=total),
            GapMetric(
                code=f"{prefix}_known_subtype_listings", value=known, denominator=total
            ),
            GapMetric(
                code=f"{prefix}_unknown_subtype_listings",
                value=total - known,
                denominator=total,
            ),
            GapMetric(
                code=f"{prefix}_known_subtype_coverage",
                value=display_fraction(proportion(known, total)),
                denominator=total,
            ),
        )
    ]
    other_market = other_evidence.market
    if reason:
        finding = market_finding(
            "assortment_difference",
            category_scope,
            target_evidence,
            key=other_market,
            reason=reason,
            action="collect_more_authorized_evidence",
        )
        finding.comparison_evidence = other_evidence
        finding.metrics = metrics
        return [finding]
    findings = []
    for subtype, category in sorted(market.SUBTYPES.items()):
        if category != scope.product.category:
            continue
        target_share, other_share = [
            Fraction(count[subtype], total)
            for count, total in zip(counts, known_totals, strict=True)
        ]
        difference = abs(target_share - other_share)
        notable = difference >= ASSORTMENT_DIFFERENCE_AT_LEAST
        finding = market_finding(
            "assortment_difference",
            category_scope,
            target_evidence,
            key=f"{other_market}:{subtype}",
            explanation="assortment_sample_difference"
            if notable
            else "assortment_difference_below_threshold",
            action="review_assortment_sample" if notable else None,
        )
        finding.comparison_type = subtype
        finding.comparison_evidence = other_evidence
        finding.limitations.extend(("sample_shares_only", "market_share_unmeasured"))
        finding.metrics = metrics + [
            GapMetric(
                code="target_subtype_count",
                value=counts[0][subtype],
                denominator=known_totals[0],
            ),
            GapMetric(
                code="comparison_subtype_count",
                value=counts[1][subtype],
                denominator=known_totals[1],
            ),
            GapMetric(
                code="target_subtype_share",
                value=display_fraction(target_share),
                denominator=known_totals[0],
            ),
            GapMetric(
                code="comparison_subtype_share",
                value=display_fraction(other_share),
                denominator=known_totals[1],
            ),
            GapMetric(
                code="absolute_share_difference", value=display_fraction(difference)
            ),
        ]
        findings.append(finding)
    return findings


def price_finding(
    scope: market.Scope,
    product: GapProduct,
    request: GapRequest,
    cohort: CheckedCohort | None,
    evidence: GapEvidence | None,
) -> GapSignal:
    if cohort is None:
        return market_finding(
            "price_positioning", scope, None, reason=scope_reason(scope)
        )
    pricing_request = PricingRequest.model_validate(
        request.model_dump(exclude={"comparison_market", "comparison_currency"})
    )
    sample = pricing.asking_prices(pricing_request, cohort.result)
    costs = pricing.cost_guidance(pricing_request, product.price_context)
    position = pricing.price_position(
        pricing_request, product.price_context, sample, costs
    )
    summary = sample.summary
    if position.reasons:
        reason = position.reasons[0].code
    elif summary.reasons:
        reason = summary.reasons[0].code
    elif position.position is None:
        reason = (
            "missing_price"
            if product.price_context.selling_price is None
            else "owner_asking_price_confirmation_required"
        )
    else:
        reason = None
    finding = market_finding(
        "price_positioning",
        scope,
        evidence,
        reason=reason,
        explanation=position.position,
        action="review_price_compatibility"
        if reason
        else "review_price_position_in_sample",
    )
    finding.pricing_version = pricing.PRICING_VERSION
    finding.sample_size = summary.sample_count
    finding.limitations.extend(summary.limitations)
    finding.limitations = list(dict.fromkeys(finding.limitations))
    finding.metrics = [
        GapMetric(code="priced_comparables", value=summary.sample_count),
        GapMetric(code="q1", value=summary.q1),
        GapMetric(code="median", value=summary.median),
        GapMetric(code="q3", value=summary.q3),
    ]
    if evidence is not None:
        finding.evidence = evidence.model_copy(
            update={
                "observation_refs": summary.provenance[:MAX_OBSERVATION_REFS],
            }
        )
    return finding


def catalogue_findings(product: GapProduct, request: GapRequest) -> list[GapSignal]:
    missing = [
        field
        for field in matching.VOCABULARY
        if not values_for(field, product.attributes)
    ]
    if (
        product.price_context.selling_price is None
        and request.owner_asking_price is None
    ):
        missing.append("selling_price")
    if product.price_context.production_cost is None:
        missing.append("production_cost")
    return [
        GapSignal(
            finding_id=f"missing_catalogue_attributes:{field}",
            rule_code="missing_catalogue_attributes",
            finding_category="catalogue",
            kind="insufficient_evidence",
            status="review",
            origin="catalogue",
            evidence_mode=None,
            product_revision=product.context.revision,
            category=product.context.category,
            comparison_type=None,
            explanation_code=(
                "optional_cost_input_missing"
                if field == "production_cost"
                else "optional_price_input_missing"
                if field == "selling_price"
                else "optional_attribute_comparison_input_missing"
            ),
            field=field,
            action_code=CATALOGUE_ACTIONS[field],
            limitations=["optional_catalogue_input"],
        )
        for field in missing
    ]


def analyse(
    request: GapRequest,
    product: GapProduct,
    scope: market.Scope,
    primary: CheckedCohort | None,
    comparison: tuple[CheckedCohort, CheckedCohort] | str,
) -> GapResponse:
    evidence = primary.evidence() if primary else None
    reason = cohort_reason(primary) if primary else scope_reason(scope)
    coverage = market_finding(
        "sparse_comparable_coverage",
        scope,
        evidence,
        reason=reason,
        explanation="coverage_threshold_met",
        action=SCOPE_ACTIONS.get(reason, "collect_more_authorized_evidence")
        if reason
        else None,
    )
    if evidence:
        coverage.metrics = [
            GapMetric(
                code="eligible_listings", value=evidence.coverage.eligible_listing_count
            ),
            GapMetric(
                code="priced_comparables",
                value=evidence.coverage.priced_comparable_count,
            ),
            GapMetric(code="authorized_sources", value=evidence.coverage.source_count),
        ]
    signals = [
        coverage,
        *catalogue_findings(product, request),
        *attribute_findings(scope, product, primary, evidence),
        *assortment_findings(scope, comparison),
        price_finding(scope, product, request, primary, evidence),
    ]
    priority = {"unavailable": 0, "review": 1, "supported": 2}
    signals.sort(
        key=lambda signal: (
            3
            if signal.unavailable_reason == "comparison_market_required"
            else priority[signal.status],
            signal.rule_code,
            signal.finding_id,
        )
    )
    some_unavailable = any(
        signal.unavailable_reason not in {None, "comparison_market_required"}
        for signal in signals
    )
    some_available = any(signal.status != "unavailable" for signal in signals)
    if some_available:
        status = "partial" if some_unavailable else "ok"
    else:
        status = (
            "missing_product_information"
            if primary is None
            else "insufficient_evidence"
        )
    count_scope = (
        primary.result if primary else market.Retrieval(scope, (), {}, False, ())
    )
    counts = count_scope.coverage(primary.checked_at if primary else scope.cutoff)
    return GapResponse(
        product_id=product.context.product_id,
        product_revision=product.context.revision,
        category=product.context.category,
        evidence_mode=request.evidence_mode,
        target_market=request.target_market,
        currency=request.currency,
        offer_basis=request.offer_basis,
        comparison_type=product.context.comparison_type,
        comparison_type_origin=product.context.comparison_type_origin,
        comparison_market=request.comparison_market,
        comparison_currency=request.comparison_currency,
        status=status,
        reasons=[
            Reason(code=code)
            for code in sorted(
                {
                    signal.unavailable_reason
                    for signal in signals
                    if signal.unavailable_reason
                    and signal.unavailable_reason != "comparison_market_required"
                }
            )
        ],
        limitations=coverage.limitations,
        config_version=market.CONFIG_VERSION,
        taxonomy_version=market.TAXONOMY_VERSION,
        coverage=GapCoverage(
            **counts.model_dump(exclude={"rights_checked_at"}),
            rights_checked_at=primary.checked_at if primary else None,
        ),
        sources=count_scope.sources()[:MAX_SOURCE_REFS],
        missing_product_criteria=sorted(
            {
                *(
                    signal.field
                    for signal in signals
                    if signal.field and signal.origin == "catalogue"
                ),
                *(
                    []
                    if primary
                    else [
                        "category"
                        if reason == "unmapped_category"
                        else "comparison_type"
                    ]
                ),
            }
        ),
        signals=signals,
    )
