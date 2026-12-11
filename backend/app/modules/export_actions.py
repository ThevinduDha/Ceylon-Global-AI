"""Versioned preparation actions derived solely from visible assessment rows."""

from dataclasses import dataclass

from app.schemas.export_assessment import (
    Action,
    ActionKind,
    ActionVersion,
    CriterionSource,
    MarketScopeSource,
    Priority,
    RequirementSource,
)
from app.schemas.export_readiness import CriterionId, CriterionResult, ReadinessResult
from app.schemas.export_requirements import MarketResult

POLICY_VERSION: ActionVersion = "export-actions-v1"
PRIORITIES = {"first": 0, "next": 1, "later": 2}
PREREQUISITES: dict[CriterionId, tuple[CriterionId, ...]] = {
    "FUL_MAKE_TIME": ("FUL_OFFER",),
    "FIN_COST_COVER": ("FIN_PRICE", "FIN_COST"),
}
FINANCE_INPUTS = ("FIN_COST", "FIN_PRICE")


@dataclass(frozen=True)
class Candidate:
    action: Action
    weight: int = 0


def _criterion(row: CriterionResult) -> Candidate | None:
    message = row.recommendation_message_key
    if message is None:
        return None
    if row.id == "FIN_COST_COVER" and "PRECONDITION_MISSING" in row.reasons:
        # The separate amount actions can fill the prerequisites. A comparison
        # requires actual positive amounts.
        return None
    kind: ActionKind = "missing_information"
    priority: Priority = "next"
    match row.state:
        case "conflicting":
            operation, priority = "reconcile", "first"
        case "stale":
            operation = "refresh"
        case "not_met":
            operation, kind = "improve", "operational_gap"
        case _:
            operation = "collect"
    if row.id in ("DOC_PACK_PLAN", "DOC_INVENTORY"):
        destination = None
        priority = "later"
    elif row.dimension in ("business", "market"):
        destination = "business_settings"
    else:
        destination = "product_editor"
    return Candidate(
        Action(
            id=f"readiness:{row.id}:{operation}",
            kind=kind,
            priority=priority,
            source=CriterionSource(kind="criterion", id=row.id),
            related_sources=(),
            depends_on=(),
            message_key=message,
            destination=destination,
        ),
        row.weight,
    )


def _combine_finance(
    candidates: dict[CriterionId, Candidate], rows: dict[CriterionId, CriterionResult]
) -> None:
    # These rows share the same manual pricing form, evidence classification
    # and collection outcome when both amounts are absent.
    if not all(
        key in candidates
        and rows[key].state == "unknown"
        and rows[key].evidence == "none"
        and rows[key].reasons == ("MISSING_FIELD",)
        for key in FINANCE_INPUTS
    ):
        return
    primary, related = sorted(
        (candidates.pop(key) for key in FINANCE_INPUTS),
        key=lambda item: (-item.weight, item.action.source.id),
    )
    combined = Action.model_validate(
        primary.action.model_dump()
        | {
            "related_sources": (related.action.source,),
            "message_key": "export_readiness.actions.collect_price_and_cost",
        }
    )
    # Index by both sources when resolving downstream prerequisites.
    for key in FINANCE_INPUTS:
        candidates[key] = Candidate(combined, primary.weight)


def _market(market: MarketResult | None) -> tuple[Candidate, ...]:
    if market is None:
        return ()
    if market.status in ("withheld", "outside_supported_scope"):
        return (
            Candidate(
                Action(
                    id="market:verify-externally",
                    kind="independent_verification"
                    if market.status == "withheld"
                    else "unsupported_market",
                    priority="later",
                    source=MarketScopeSource(
                        kind="market_scope", id=market.jurisdiction
                    ),
                    related_sources=(),
                    depends_on=(),
                    destination=None,
                    message_key=f"export_readiness.market_actions.{market.status}",
                )
            ),
        )
    candidates = []
    for row in market.requirements:
        message = row.action_message_key
        if message is None:
            continue
        documented_gap = row.state == "documented_not_satisfied"
        candidates.append(
            Candidate(
                Action(
                    id=f"requirement:{row.id}:{'obtain' if documented_gap else 'verify'}",
                    kind="documented_requirement_gap"
                    if documented_gap
                    else "independent_verification",
                    priority="first",
                    source=RequirementSource(kind="requirement", id=row.id),
                    related_sources=(),
                    depends_on=(),
                    message_key=message,
                    destination=None,
                )
            )
        )
    return tuple(candidates)


def _ordered(
    candidates: dict[str, Candidate], prerequisites: dict[str, frozenset[str]]
) -> tuple[Action, ...]:
    def order(candidate: Candidate):
        action = candidate.action
        return (
            PRIORITIES[action.priority],
            -candidate.weight,
            action.source.id,
            action.id,
        )

    pending = sorted(candidates.values(), key=order)
    positions: dict[str, int] = {}
    output = []
    while pending:
        for index, candidate in enumerate(pending):
            action = candidate.action
            required = prerequisites.get(action.id, frozenset())
            if required <= positions.keys():
                output.append(
                    Action.model_validate(
                        action.model_dump()
                        | {
                            "depends_on": tuple(
                                sorted(required, key=positions.__getitem__)
                            ),
                        }
                    )
                )
                positions[action.id] = len(positions)
                pending.pop(index)
                break
        else:
            raise ValueError("Invalid action dependency policy.")
    return tuple(output)


def plan_actions(
    readiness: ReadinessResult, market: MarketResult | None
) -> tuple[Action, ...]:
    rows = {row.id: row for row in readiness.criteria}
    by_source = {
        key: action for key, row in rows.items() if (action := _criterion(row))
    }
    _combine_finance(by_source, rows)
    candidates = {
        candidate.action.id: candidate
        for candidate in (*by_source.values(), *_market(market))
    }
    prerequisites: dict[str, frozenset[str]] = {}
    for key, sources in PREREQUISITES.items():
        if key in by_source:
            prerequisites[by_source[key].action.id] = frozenset(
                by_source[source].action.id for source in sources if source in by_source
            )
    return _ordered(candidates, prerequisites)
