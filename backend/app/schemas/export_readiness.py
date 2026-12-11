"""Typed readiness results for the approved operational scoring policy."""

from typing import Annotated, Literal
from uuid import UUID

from pydantic import ConfigDict, Field, field_validator, model_validator

from app.schemas.product import Revision, StrictModel

ReadinessVersion = Literal["export-readiness-v1"]
Dimension = Literal[
    "business", "product", "fulfilment", "finance", "market", "documentation"
]
CriterionId = Literal[
    "BUS_PROFILE",
    "BUS_CHANNEL",
    "BUS_STAGE",
    "PRD_ACTIVE",
    "PRD_DESCRIPTION",
    "PRD_MATERIAL",
    "PRD_TECHNIQUE",
    "FUL_OFFER",
    "FUL_MOQ",
    "FUL_MAKE_TIME",
    "FIN_PRICE",
    "FIN_COST",
    "FIN_COST_COVER",
    "MKT_EXPERIENCE",
    "MKT_INTENT",
    "DOC_ITEM_MEASURES",
    "DOC_PACK_PLAN",
    "DOC_INVENTORY",
]
CriterionState = Literal[
    "met", "not_met", "unknown", "not_applicable", "stale", "conflicting"
]
Applicability = Literal["applicable", "unknown", "not_applicable"]
Evidence = Literal[
    "system_verified",
    "owner_reported",
    "owner_confirmed",
    "independently_verified",
    "none",
]
Reason = Literal[
    "MISSING_FIELD",
    "PARTIAL_INPUT",
    "UNCONFIRMED_INPUT",
    "EVIDENCE_STALE",
    "SOURCE_CONFLICT",
    "PRECONDITION_MISSING",
    "FIELD_NOT_COLLECTED",
    "SCOPE_CONFIRMED_NOT_APPLICABLE",
    "RULE_NOT_MET",
    "DOCUMENTED_INPUT",
]
MeasureStatus = Literal["scored", "provisional", "withheld", "not_applicable"]
ReadinessStatus = Literal[MeasureStatus, "outside_supported_scope"]
Weight = Annotated[int, Field(ge=0, le=100)]
PositiveWeight = Annotated[int, Field(ge=1, le=100)]
BasisPoints = Annotated[int, Field(ge=0, le=10_000)]


class ReadinessModel(StrictModel):
    model_config = ConfigDict(frozen=True)


class ReadinessContext(ReadinessModel):
    product_id: UUID
    business_revision: Revision
    product_revision: Revision

    @field_validator("product_id")
    @classmethod
    def nonzero_product(cls, value: UUID) -> UUID:
        if not value.int:
            raise ValueError("Product identifier must be nonzero.")
        return value


class ScoreMeasure(ReadinessModel):
    status: MeasureStatus
    applicable_weight: Weight
    met_weight: Weight
    resolved_weight: Weight
    score_bp: BasisPoints | None
    coverage_bp: BasisPoints | None

    @model_validator(mode="after")
    def check_measure_shape(self) -> "ScoreMeasure":
        if not self.met_weight <= self.resolved_weight <= self.applicable_weight:
            raise ValueError("Score weights are inconsistent.")
        if (self.applicable_weight == 0) != (self.status == "not_applicable") or (
            (self.coverage_bp is None) != (self.applicable_weight == 0)
        ):
            raise ValueError("Coverage is inconsistent with applicable weight.")
        if (self.score_bp is None) != (self.status in ("withheld", "not_applicable")):
            raise ValueError("Score is inconsistent with its disclosure status.")
        return self


class CriterionResult(ReadinessModel):
    id: CriterionId
    dimension: Dimension
    weight: PositiveWeight
    state: CriterionState
    evidence: Evidence
    reasons: Annotated[tuple[Reason, ...], Field(max_length=4)]
    message_key: str

    @model_validator(mode="after")
    def check_non_applicability(self) -> "CriterionResult":
        if self.state == "not_applicable" and (
            self.id != "FUL_MAKE_TIME"
            or "SCOPE_CONFIRMED_NOT_APPLICABLE" not in self.reasons
            or self.evidence != "owner_reported"
        ):
            raise ValueError("Only affirmed making-time scope is non-applicable.")
        return self

    @property
    def applicability(self) -> Applicability:
        if self.state == "not_applicable":
            return "not_applicable"
        if self.id == "FUL_MAKE_TIME" and "PRECONDITION_MISSING" in self.reasons:
            return "unknown"
        return "applicable"

    @property
    def recommendation_message_key(self) -> str | None:
        if self.state in ("met", "not_applicable"):
            return None
        return f"export_readiness.recommendations.{self.id}.{self.state}"


class DimensionResult(ReadinessModel):
    id: Dimension
    measure: ScoreMeasure


class ReadinessResult(ReadinessModel):
    status: ReadinessStatus
    measure: ScoreMeasure | None
    dimensions: Annotated[tuple[DimensionResult, ...], Field(max_length=6)]
    criteria: Annotated[tuple[CriterionResult, ...], Field(max_length=18)]

    @model_validator(mode="after")
    def check_result_shape(self) -> "ReadinessResult":
        if self.status == "outside_supported_scope":
            if self.measure is not None or self.dimensions or self.criteria:
                raise ValueError("Outside-scope responses contain no scores.")
        elif (
            self.measure is None
            or self.status != self.measure.status
            or len({row.id for row in self.dimensions}) != 6
            or len({row.id for row in self.criteria}) != 18
        ):
            raise ValueError(
                "Readiness results must contain all six dimensions and 18 criteria."
            )
        return self


class ReadinessAssessment(ReadinessContext):
    policy_version: ReadinessVersion
    readiness: ReadinessResult

    @property
    def assessment_id(self) -> str:
        """Stable identity of a policy and revision-scoped assessment context."""
        return (
            f"{self.policy_version}:{self.product_id}:"
            f"{self.business_revision}:{self.product_revision}"
        )
