"""Closed contracts for protected export readiness and preparation actions."""

from typing import Annotated, Literal
from uuid import UUID

from pydantic import (
    AwareDatetime,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)
from pydantic.json_schema import SkipJsonSchema

from app.schemas.export_readiness import (
    CriterionId,
    ReadinessContext,
    ReadinessModel,
    ReadinessResult,
    ReadinessVersion,
)
from app.schemas.export_requirements import (
    Jurisdiction,
    MarketResult,
    RequirementsVersion,
    RuleKey,
)
from app.schemas.product import Revision

ActionVersion = Literal["export-actions-v1"]
ActionKind = Literal[
    "missing_information",
    "operational_gap",
    "documented_requirement_gap",
    "independent_verification",
    "unsupported_market",
]
Priority = Literal["first", "next", "later"]
Destination = Literal[
    "business_settings",
    "product_editor",
    "product_studio",
    "market_intelligence",
    "export_consultant",
]
ActionId = Annotated[
    str,
    StringConstraints(
        pattern=r"^(readiness:[A-Z_]+:(collect|refresh|reconcile|improve)|requirement:[a-z][a-z0-9_]{0,63}:(verify|obtain)|market:verify-externally)$",
    ),
]
# Up to 18 readiness criteria can contribute, including the primary. Each of
# the up to 16 requirement actions keeps an independent evidence boundary.
MAX_RELATED_SOURCES = 18 - 1


class AssessmentRequest(ReadinessModel):
    expected_business_revision: Revision
    expected_product_revision: Revision
    target_jurisdiction: Jurisdiction | SkipJsonSchema[None] = None

    @field_validator("target_jurisdiction", mode="before")
    @classmethod
    def reject_null(cls, value):
        if value is None:
            raise ValueError("Omit the destination if none is selected.")
        return value


class MarketOption(ReadinessModel):
    jurisdiction: Jurisdiction
    advertised_scope: Literal["limited_eu_pilot", "outside_supported_scope"]


class Availability(ReadinessContext):
    readiness_scope: Literal["pilot", "outside_supported_scope"]
    market_options: Annotated[tuple[MarketOption, ...], Field(max_length=10)]


class CriterionSource(ReadinessModel):
    kind: Literal["criterion"]
    id: CriterionId


class RequirementSource(ReadinessModel):
    kind: Literal["requirement"]
    id: RuleKey


class MarketScopeSource(ReadinessModel):
    kind: Literal["market_scope"]
    id: Jurisdiction


ActionSource = Annotated[
    CriterionSource | RequirementSource | MarketScopeSource, Field(discriminator="kind")
]


class Action(ReadinessModel):
    id: ActionId
    kind: ActionKind
    priority: Priority
    source: ActionSource
    related_sources: Annotated[
        tuple[ActionSource, ...], Field(max_length=MAX_RELATED_SOURCES)
    ]
    depends_on: Annotated[tuple[ActionId, ...], Field(max_length=8)]
    message_key: Annotated[
        str,
        StringConstraints(
            pattern=r"^export_readiness\.[a-zA-Z0-9_.]+$", max_length=160
        ),
    ]
    destination: Destination | None

    @model_validator(mode="after")
    def check_references(self) -> "Action":
        keys = tuple((source.kind, source.id) for source in self.related_sources)
        if (
            keys != tuple(sorted(set(keys)))
            or (self.source.kind, self.source.id) in keys
            or any(kind != self.source.kind for kind, _ in keys)
            or (self.source.kind != "criterion" and keys)
            or len(set(self.depends_on)) != len(self.depends_on)
            or self.id in self.depends_on
        ):
            raise ValueError("Invalid action references.")
        return self


class AssessmentPolicies(ReadinessModel):
    readiness: ReadinessVersion
    market: RequirementsVersion
    actions: ActionVersion


class Assessment(ReadinessContext):
    assessed_at: AwareDatetime
    policies: AssessmentPolicies
    readiness: ReadinessResult
    market: MarketResult | None
    actions: Annotated[tuple[Action, ...], Field(max_length=40)]

    @model_validator(mode="after")
    def check_actions(self) -> "Assessment":
        if self.market is not None and self.market.as_of != self.assessed_at:
            raise ValueError("Market and assessment instants differ.")
        criteria = {
            row.id: row.recommendation_message_key
            for row in self.readiness.criteria
            if row.recommendation_message_key
        }
        requirements = (
            {
                row.id: row.action_message_key
                for row in self.market.requirements
                if row.action_message_key
            }
            if self.market is not None
            else {}
        )
        scope = (
            {
                self.market.jurisdiction: f"export_readiness.market_actions.{self.market.status}"
            }
            if self.market and self.market.needs_external_verification
            else {}
        )
        visible = {
            "criterion": criteria,
            "requirement": requirements,
            "market_scope": scope,
        }
        seen: dict[str, int] = {}
        contributors: set[tuple[str, str, ActionKind]] = set()
        for action in self.actions:
            if (
                action.id in seen
                or not set(action.depends_on) <= seen.keys()
                or action.depends_on
                != tuple(sorted(action.depends_on, key=seen.__getitem__))
            ):
                raise ValueError(
                    "Action prerequisites must appear exactly once before dependents."
                )
            for source in (action.source, *action.related_sources):
                contributor = (source.kind, source.id, action.kind)
                if source.id not in visible[source.kind] or contributor in contributors:
                    raise ValueError(
                        "Action sources must be visible, actionable and unique per kind."
                    )
                contributors.add(contributor)
            source = action.source
            if source.kind == "market_scope":
                matches_source = action.id == "market:verify-externally" and (
                    action.kind == "unsupported_market"
                    if self.market and self.market.status == "outside_supported_scope"
                    else action.kind == "independent_verification"
                )
            else:
                prefix = "readiness" if source.kind == "criterion" else "requirement"
                matches_source = action.id.startswith(f"{prefix}:{source.id}:")
            expected_message = visible[source.kind][source.id]
            if action.related_sources:
                if (
                    source.id != "FIN_COST"
                    or tuple(ref.id for ref in action.related_sources) != ("FIN_PRICE",)
                    or action.kind != "missing_information"
                    or criteria["FIN_COST"]
                    != "export_readiness.recommendations.FIN_COST.unknown"
                    or criteria["FIN_PRICE"]
                    != "export_readiness.recommendations.FIN_PRICE.unknown"
                ):
                    raise ValueError("Unknown equivalent action sources.")
                expected_message = "export_readiness.actions.collect_price_and_cost"
            if not matches_source or action.message_key != expected_message:
                raise ValueError("Action ID and message must match the visible source.")
            seen[action.id] = len(seen)
        return self


class AssessmentProblem(ReadinessModel):
    code: Literal[
        "AUTH_REQUIRED",
        "FORBIDDEN",
        "RESOURCE_NOT_FOUND",
        "METHOD_NOT_ALLOWED",
        "PROFILE_REQUIRED",
        "ONBOARDING_REQUIRED",
        "BUSINESS_VERSION_CONFLICT",
        "PRODUCT_VERSION_CONFLICT",
        "PAYLOAD_TOO_LARGE",
        "UNSUPPORTED_MEDIA_TYPE",
        "VALIDATION_ERROR",
        "RATE_LIMITED",
        "SERVICE_UNAVAILABLE",
    ]
    message: Annotated[str, Field(min_length=1, max_length=240)]
    request_id: UUID


class AssessmentError(ReadinessModel):
    error: AssessmentProblem
