"""Pure operational readiness scoring from an admitted owner snapshot."""

from collections import defaultdict
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, get_args

from pydantic import ValidationError

from app.schemas.business import Business
from app.schemas.export_readiness import (
    CriterionId,
    CriterionResult,
    CriterionState,
    Dimension,
    DimensionResult,
    Evidence,
    MeasureStatus,
    ReadinessAssessment,
    ReadinessContext,
    ReadinessResult,
    ReadinessVersion,
    Reason,
    ScoreMeasure,
)
from app.schemas.product import ProductDetail
from app.schemas.product_ai import REVIEW_VALUES, Analysis

POLICY_VERSION: ReadinessVersion = "export-readiness-v1"
COVERAGE_THRESHOLD = 70
DIMENSION_WEIGHTS: tuple[tuple[Dimension, int], ...] = (
    ("business", 20),
    ("product", 25),
    ("fulfilment", 20),
    ("finance", 15),
    ("market", 10),
    ("documentation", 10),
)
PILOT_CATEGORIES = frozenset(
    {"textile_fabric", "apparel", "accessory", "home_textile", "other_textile"}
)
PILOT_CRAFTS = frozenset({"batik", "handloom", "other_handmade_textile"})


@dataclass(frozen=True)
class Outcome:
    state: CriterionState
    reason: Reason
    evidence: Evidence = "none"


def _checked(met: bool, evidence: Evidence = "owner_reported") -> Outcome:
    if met:
        return Outcome("met", "DOCUMENTED_INPUT", evidence)
    return Outcome("not_met", "RULE_NOT_MET", evidence)


def _recorded(present: bool) -> Outcome:
    return _checked(True) if present else Outcome("unknown", "MISSING_FIELD")


@dataclass(frozen=True)
class _Inputs:
    business: Business
    product: ProductDetail
    analyses: tuple[Analysis, ...]


def _catalogue_attribute(
    inputs: _Inputs, field: Literal["materials", "production_technique"]
) -> Outcome:
    saved = getattr(inputs.product, field)
    # Compare normalized list values regardless of review record order.
    saved_value = tuple(sorted(saved)) if isinstance(saved, list) else saved
    usable = bool(saved) and (
        "other" not in saved if field == "materials" else saved != "other"
    )
    confirmed = False
    obsolete = False
    for analysis in inputs.analyses:
        entry = (analysis.confirmed_values or {}).get(field)
        if (
            analysis.state != "succeeded"
            or analysis.confirmed_at is None
            or entry is None
        ):
            continue
        if (
            analysis.review_state != "confirmed"
            or analysis.confirmed_revision != inputs.product.revision
        ):
            obsolete = True
            continue
        try:
            value = REVIEW_VALUES[field].validate_python(entry.value, strict=True)
        except ValidationError:
            raise ValueError("Invalid confirmed readiness attribute.") from None
        value = tuple(sorted(value)) if isinstance(value, list) else value
        if saved and value != saved_value:
            return Outcome("conflicting", "SOURCE_CONFLICT")
        confirmed = confirmed or value == saved_value
    if usable:
        return _checked(True, "owner_confirmed" if confirmed else "owner_reported")
    if obsolete and not saved:
        return Outcome("stale", "EVIDENCE_STALE")
    return Outcome("unknown", "PARTIAL_INPUT" if saved else "MISSING_FIELD")


def _availability(inputs: _Inputs) -> Outcome:
    availability = inputs.product.availability
    if availability is None:
        return Outcome("unknown", "MISSING_FIELD")
    return _checked(availability != "unavailable")


def _making_time(inputs: _Inputs) -> Outcome:
    match inputs.product.availability:
        case "in_stock":
            return Outcome(
                "not_applicable", "SCOPE_CONFIRMED_NOT_APPLICABLE", "owner_reported"
            )
        case "made_to_order":
            return _recorded(inputs.product.lead_time_days is not None)
        case _:
            return Outcome("unknown", "PRECONDITION_MISSING")


def _amount(product: ProductDetail, raw: str | None) -> Decimal | None:
    if raw is None or product.currency is None:
        return None
    return Decimal(raw)


def _money(product: ProductDetail, raw: str | None) -> Outcome:
    amount = _amount(product, raw)
    return (
        _checked(amount > 0)
        if amount is not None
        else Outcome("unknown", "MISSING_FIELD")
    )


def _covers_cost(inputs: _Inputs) -> Outcome:
    product = inputs.product
    price = _amount(product, product.selling_price)
    cost = _amount(product, product.production_cost)
    if price is None or cost is None or price <= 0 or cost <= 0:
        return Outcome("unknown", "PRECONDITION_MISSING")
    return _checked(price >= cost)


def _market_intent(inputs: _Inputs) -> Outcome:
    objectives = inputs.business.objectives
    if not objectives:
        return Outcome("unknown", "MISSING_FIELD")
    return _checked(
        bool(
            {"find_export_markets", "understand_export_requirements"}.intersection(
                objectives
            )
        )
    )


def _measurements(inputs: _Inputs) -> Outcome:
    product = inputs.product
    # ProductDetail already validates positivity, ranges and unit pairing.
    values = (product.length, product.width, product.weight)
    if all(value is not None for value in values):
        return _checked(True)
    return Outcome("unknown", "PARTIAL_INPUT" if any(values) else "MISSING_FIELD")


def _uncollected(_: _Inputs) -> Outcome:
    return Outcome("unknown", "FIELD_NOT_COLLECTED")


@dataclass(frozen=True)
class _Criterion:
    id: CriterionId
    dimension: Dimension
    weight: int
    evaluate: Callable[[_Inputs], Outcome]

    def assess(self, inputs: _Inputs) -> CriterionResult:
        outcome = self.evaluate(inputs)
        return CriterionResult(
            id=self.id,
            dimension=self.dimension,
            weight=self.weight,
            state=outcome.state,
            evidence=outcome.evidence,
            reasons=(outcome.reason,),
            message_key=f"export_readiness.criteria.{self.id}.{outcome.state}",
        )


_CRITERIA = (
    _Criterion(
        "BUS_PROFILE", "business", 8, lambda _: _checked(True, "system_verified")
    ),
    _Criterion(
        "BUS_CHANNEL",
        "business",
        6,
        lambda s: _recorded(bool(s.business.sales_channels)),
    ),
    _Criterion(
        "BUS_STAGE",
        "business",
        6,
        lambda s: _checked(s.business.business_stage in ("selling", "growing")),
    ),
    _Criterion(
        "PRD_ACTIVE",
        "product",
        8,
        lambda s: _checked(s.product.status == "active", "system_verified"),
    ),
    _Criterion(
        "PRD_DESCRIPTION",
        "product",
        5,
        lambda s: _recorded(s.product.description is not None),
    ),
    _Criterion(
        "PRD_MATERIAL", "product", 8, lambda s: _catalogue_attribute(s, "materials")
    ),
    _Criterion(
        "PRD_TECHNIQUE",
        "product",
        4,
        lambda s: _catalogue_attribute(s, "production_technique"),
    ),
    _Criterion("FUL_OFFER", "fulfilment", 8, _availability),
    _Criterion(
        "FUL_MOQ",
        "fulfilment",
        5,
        lambda s: _recorded(s.product.minimum_order_quantity is not None),
    ),
    _Criterion("FUL_MAKE_TIME", "fulfilment", 7, _making_time),
    _Criterion(
        "FIN_PRICE", "finance", 6, lambda s: _money(s.product, s.product.selling_price)
    ),
    _Criterion(
        "FIN_COST", "finance", 6, lambda s: _money(s.product, s.product.production_cost)
    ),
    _Criterion("FIN_COST_COVER", "finance", 3, _covers_cost),
    _Criterion(
        "MKT_EXPERIENCE",
        "market",
        4,
        lambda s: _recorded(s.business.market_experience is not None),
    ),
    _Criterion("MKT_INTENT", "market", 6, _market_intent),
    _Criterion("DOC_ITEM_MEASURES", "documentation", 4, _measurements),
    _Criterion("DOC_PACK_PLAN", "documentation", 3, _uncollected),
    _Criterion("DOC_INVENTORY", "documentation", 3, _uncollected),
)


def _validate_policy(criteria: tuple[_Criterion, ...]) -> None:
    if tuple(criterion.id for criterion in criteria) != get_args(CriterionId):
        raise ValueError("Readiness criteria must match canonical policy order.")
    totals: dict[Dimension, int] = defaultdict(int)
    for criterion in criteria:
        if type(criterion.weight) is not int or not 1 <= criterion.weight <= 100:
            raise ValueError("Criterion weights must be positive integers up to 100.")
        totals[criterion.dimension] += criterion.weight
    if dict(totals) != dict(DIMENSION_WEIGHTS) or sum(totals.values()) != 100:
        raise ValueError("Readiness weights must match the dimension policy.")


_validate_policy(_CRITERIA)


def _basis_points(numerator: int, denominator: int) -> int:
    # Integer half-up rounding. The eligibility threshold uses the exact ratio.
    return (2 * 10_000 * numerator + denominator) // (2 * denominator)


def _measure_weights(applicable: int, met: int, resolved: int) -> ScoreMeasure:
    if any(type(weight) is not int for weight in (applicable, met, resolved)) or not (
        0 <= met <= resolved <= applicable <= 100
    ):
        raise ValueError("Invalid readiness weight totals.")
    coverage = None
    score = None
    status: MeasureStatus = "not_applicable"
    if applicable:
        coverage = _basis_points(resolved, applicable)
        if 100 * resolved < COVERAGE_THRESHOLD * applicable:
            status = "withheld"
        else:
            status = "scored" if resolved == applicable else "provisional"
            score = _basis_points(met, applicable)
    return ScoreMeasure(
        status=status,
        applicable_weight=applicable,
        met_weight=met,
        resolved_weight=resolved,
        score_bp=score,
        coverage_bp=coverage,
    )


def _measure(criteria: Iterable[CriterionResult]) -> ScoreMeasure:
    applicable = met = resolved = 0
    for row in criteria:
        if row.applicability != "not_applicable":
            applicable += row.weight
        if row.state in ("met", "not_met"):
            resolved += row.weight
        if row.state == "met":
            met += row.weight
    return _measure_weights(applicable, met, resolved)


def assess_readiness(
    business: Business,
    product: ProductDetail,
    *,
    analyses: tuple[Analysis, ...] = (),
) -> ReadinessAssessment:
    """Score records already loaded under the same admitted owner boundary.

    Analyses must come through Product Studio's owner-scoped presentation path.
    Only its confirmed catalogue attributes are compared. Suggestions are ignored.
    """
    # Revalidate nested values and copies using the existing authoritative schemas.
    business = Business.model_validate(business.model_dump(warnings=False))
    product = ProductDetail.model_validate(product.model_dump(warnings=False))
    context = ReadinessContext(
        product_id=product.id,
        business_revision=business.revision,
        product_revision=product.revision,
    )
    if (
        product.status == "archived"
        or product.category not in PILOT_CATEGORIES
        or product.craft_type not in PILOT_CRAFTS
    ):
        readiness = ReadinessResult(
            status="outside_supported_scope",
            measure=None,
            dimensions=(),
            criteria=(),
        )
    else:
        if any(analysis.product_id != product.id for analysis in analyses):
            raise ValueError("Readiness analysis must belong to the selected product.")
        inputs = _Inputs(business, product, analyses)
        criteria = tuple(criterion.assess(inputs) for criterion in _CRITERIA)
        measure = _measure(criteria)
        dimensions = tuple(
            DimensionResult(
                id=dimension,
                measure=_measure(row for row in criteria if row.dimension == dimension),
            )
            for dimension, _ in DIMENSION_WEIGHTS
        )
        readiness = ReadinessResult(
            status=measure.status,
            measure=measure,
            dimensions=dimensions,
            criteria=criteria,
        )
    return ReadinessAssessment(
        **context.model_dump(), policy_version=POLICY_VERSION, readiness=readiness
    )
