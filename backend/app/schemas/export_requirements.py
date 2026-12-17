"""Closed result and context types for the Phase 11 market assessment."""

from datetime import date
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    AwareDatetime,
    Field,
    StringConstraints,
    model_validator,
)
from pydantic.json_schema import SkipJsonSchema

from app.schemas.export_consultant import JURISDICTIONS
from app.schemas.export_readiness import ReadinessContext, ReadinessModel

RequirementsVersion = Literal["export-requirements-v1"]
EU_DESTINATIONS = frozenset({"EU", "DE", "FR"})
RuleKey = Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9_]{0,63}$")]
Edition = Annotated[
    str, StringConstraints(pattern=r"^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$")
]
ReferenceURL = Annotated[
    str, StringConstraints(pattern=r"^https://[^\s]+$", max_length=512)
]
Locator = Annotated[str, StringConstraints(min_length=1, max_length=80)]
RequirementState = Literal[
    "documented_satisfied",
    "documented_not_satisfied",
    "insufficient_evidence",
    "applicability_unknown",
    "not_applicable",
    "outside_supported_scope",
]
MarketStatus = Literal[
    "limited_assessment", "insufficient_evidence", "withheld", "outside_supported_scope"
]
MarketReason = Literal[
    "LIMITED_EU_SCOPE",
    "SCOPE_UNSUPPORTED",
    "PRODUCT_SCOPE_UNSUPPORTED",
    "RIGHTS_UNCLEARED",
    "NO_APPROVED_RULES",
    "APPLICABILITY_UNRESOLVED",
    "EVIDENCE_MISSING",
]
RequirementReason = Literal[
    "APPLICABILITY_UNRESOLVED",
    "EVIDENCE_MISSING",
    "EVIDENCE_CONFLICT",
    "EVIDENCE_STALE",
]


def _known_jurisdiction(value: str) -> str:
    if value not in JURISDICTIONS:
        raise ValueError("Unknown jurisdiction.")
    return value


Jurisdiction = Annotated[
    str,
    StringConstraints(min_length=2, max_length=2),
    AfterValidator(_known_jurisdiction),
]


class MarketRequest(ReadinessModel):
    jurisdiction: Jurisdiction
    as_of: AwareDatetime


class RequirementProvenance(ReadinessModel):
    source_key: Edition
    edition: Edition
    locator: Locator | None
    reference_url: ReferenceURL | None
    official_id: Edition | SkipJsonSchema[None] = Field(
        default_factory=lambda: None, exclude_if=lambda v: v is None
    )


class RequirementResult(ReadinessModel):
    id: RuleKey
    jurisdiction: Jurisdiction
    state: RequirementState
    needed_evidence: Annotated[tuple[RuleKey, ...], Field(max_length=8)]
    missing_evidence: Annotated[tuple[RuleKey, ...], Field(max_length=8)]
    reasons: Annotated[tuple[RequirementReason, ...], Field(max_length=4)]
    provenance: RequirementProvenance | None
    message_key: str
    rule_version: Edition | SkipJsonSchema[None] = Field(
        default_factory=lambda: None, exclude_if=lambda v: v is None
    )
    applicable_from: date | SkipJsonSchema[None] = Field(
        default_factory=lambda: None, exclude_if=lambda v: v is None
    )
    supporting_sources: Annotated[
        tuple[RequirementProvenance, ...], Field(max_length=7)
    ] = Field(default=(), exclude_if=lambda v: not v)

    @model_validator(mode="after")
    def validate_result(self) -> "RequirementResult":
        if (self.supporting_sources and self.provenance is None) or (
            not set(self.missing_evidence) <= set(self.needed_evidence)
            or len(set(self.needed_evidence)) != len(self.needed_evidence)
            or len(set(self.missing_evidence)) != len(self.missing_evidence)
            or len(set(self.reasons)) != len(self.reasons)
        ):
            raise ValueError("Invalid requirement evidence or reasons.")
        if self.state in ("documented_satisfied", "documented_not_satisfied") and (
            self.missing_evidence or self.reasons
        ):
            raise ValueError("Documented findings require complete evidence.")
        if self.message_key != f"export_readiness.requirements.{self.id}.{self.state}":
            raise ValueError("Invalid requirement message key.")
        return self

    @property
    def action_message_key(self) -> str | None:
        if self.state in (
            "documented_satisfied",
            "not_applicable",
            "outside_supported_scope",
        ):
            return None
        return f"export_readiness.requirement_actions.{self.id}.{self.state}"


class MarketResult(ReadinessModel):
    jurisdiction: Jurisdiction
    status: MarketStatus
    as_of: AwareDatetime
    reasons: Annotated[tuple[MarketReason, ...], Field(max_length=4)]
    requirements: Annotated[tuple[RequirementResult, ...], Field(max_length=16)]

    @property
    def needs_external_verification(self) -> bool:
        return self.status in ("withheld", "outside_supported_scope") or (
            self.status == "insufficient_evidence" and not self.requirements
        )

    @model_validator(mode="after")
    def validate_disclosure(self) -> "MarketResult":
        ids = tuple(row.id for row in self.requirements)
        if ids != tuple(sorted(set(ids))):
            raise ValueError("Requirement IDs must be unique and sorted.")
        if ids and (
            self.jurisdiction not in EU_DESTINATIONS
            or any(row.jurisdiction != "EU" for row in self.requirements)
        ):
            raise ValueError(
                "Only EU-level requirements can be disclosed in the pilot scope."
            )
        if self.status in ("withheld", "outside_supported_scope") and ids:
            raise ValueError(
                "Withheld and outside-scope sections contain no requirement details."
            )
        evaluated = any(
            row.state
            in ("documented_satisfied", "documented_not_satisfied", "not_applicable")
            for row in self.requirements
        )
        if (self.status == "limited_assessment") != evaluated:
            raise ValueError(
                "Assessment status must reflect whether a rule was evaluated."
            )
        return self


class MarketAssessment(ReadinessContext):
    policy_version: RequirementsVersion
    market: MarketResult
