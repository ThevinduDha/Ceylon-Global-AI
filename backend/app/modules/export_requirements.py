"""Deterministic market findings behind exact evidence and disclosure checks."""

from collections.abc import Callable, Mapping
from datetime import date, datetime, timezone
from typing import Annotated, Literal
from uuid import UUID

from pydantic import AwareDatetime, Field, StringConstraints, model_validator

from app.modules.embedding_store import PINS
from app.modules.evidence_etl import sha
from app.modules.export_evidence_store import EvidenceIndex
from app.modules.export_readiness import PILOT_CATEGORIES, PILOT_CRAFTS
from app.modules.knowledge_catalog import CANDIDATES
from app.schemas.export_readiness import Evidence, ReadinessContext, ReadinessModel
from app.schemas.export_requirements import (
    EU_DESTINATIONS,
    Edition,
    Locator,
    MarketAssessment,
    MarketReason,
    MarketRequest,
    MarketResult,
    MarketStatus,
    ReferenceURL,
    RequirementProvenance,
    RequirementReason,
    RequirementResult,
    RequirementState,
    RequirementsVersion,
    RuleKey,
)
from app.schemas.product import Category, Craft, ProductDetail

POLICY_VERSION: RequirementsVersion = "export-requirements-v1"
PILOT_EDITIONS = tuple(candidate.edition for candidate in CANDIDATES.values())
Permission = Literal[
    "assessment",
    "derived_findings",
    "requirement_metadata",
    "citation_metadata",
    "locator",
    "reference_url",
    "official_id",
    "rule_version",
    "applicable_from",
    "supporting_sources",
    "evidence_keys",
]
REQUIRED_PERMISSIONS = frozenset(
    {"assessment", "derived_findings", "requirement_metadata"}
)
Digest = Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{64}$")]


class SourceReference(ReadinessModel):
    source_key: Edition
    official_id: Edition
    edition: Edition
    version_id: UUID
    locator: Locator
    permission_revision: Edition
    parent_group_sha256: Digest = Field(repr=False)
    reference_url: ReferenceURL | None = Field(repr=False)


class EvidenceCheck(ReadinessModel):
    key: RuleKey
    kinds: Annotated[frozenset[Evidence], Field(min_length=1)]
    expected: bool

    @model_validator(mode="after")
    def check_kinds(self) -> "EvidenceCheck":
        if "none" in self.kinds:
            raise ValueError("Unknown evidence cannot satisfy a rule check.")
        return self


class RequirementRule(ReadinessModel):
    """Server-owned reviewed rule; delivery also requires one grant per dependency."""

    id: RuleKey
    version: Edition
    jurisdiction: Literal["EU"]
    reviewed_at: AwareDatetime
    valid_until: AwareDatetime
    categories: Annotated[frozenset[Category], Field(min_length=1)]
    crafts: Annotated[frozenset[Craft], Field(min_length=1)]
    applicability: EvidenceCheck | None
    checks: Annotated[tuple[EvidenceCheck, ...], Field(min_length=1, max_length=7)]
    dependencies: Annotated[
        tuple[SourceReference, ...], Field(min_length=1, max_length=8)
    ]
    permissions: frozenset[Permission] = REQUIRED_PERMISSIONS

    @model_validator(mode="after")
    def validate_definition(self) -> "RequirementRule":
        keys = [check.key for check in self.checks]
        if self.applicability:
            keys.append(self.applicability.key)
        identities = {
            (item.source_key, item.version_id, item.locator)
            for item in self.dependencies
        }
        if (
            len(keys) != len(set(keys))
            or len(identities) != len(self.dependencies)
            or self.reviewed_at >= self.valid_until
            or not REQUIRED_PERMISSIONS <= self.permissions
            or any(not item.version_id.int for item in self.dependencies)
        ):
            raise ValueError("Invalid requirement definition.")
        return self


class RequirementRegistry(ReadinessModel):
    version: RequirementsVersion
    rules: Annotated[tuple[RequirementRule, ...], Field(max_length=16)]

    @model_validator(mode="after")
    def validate_ids(self) -> "RequirementRegistry":
        if len({item.id for item in self.rules}) != len(self.rules):
            raise ValueError("Duplicate requirement ID.")
        return self


# Phase 07 retrieval permission is distinct from Phase 11 rule clearance.
# Both pinned EUR-Lex editions remain review_required for this use.
CURRENT_REGISTRY = RequirementRegistry(version=POLICY_VERSION, rules=())


class SourceGrant(ReadinessModel):
    rule_id: RuleKey
    rule_version: Edition
    source: SourceReference
    status: Literal["approved", "review_required", "revoked"]
    permissions: frozenset[Permission]
    valid_from: AwareDatetime
    valid_until: AwareDatetime

    @model_validator(mode="after")
    def validate_window(self) -> "SourceGrant":
        if self.valid_from >= self.valid_until:
            raise ValueError("Invalid permission validity window.")
        return self


class SupportingFact(ReadinessModel):
    key: RuleKey
    value: bool | None = Field(repr=False)
    evidence: Evidence
    observed_at: AwareDatetime
    valid_until: AwareDatetime

    @model_validator(mode="after")
    def validate_window(self) -> "SupportingFact":
        if self.observed_at >= self.valid_until or (
            self.evidence == "none" and self.value is not None
        ):
            raise ValueError("Invalid supporting evidence.")
        return self


class EvidenceSnapshot(ReadinessModel):
    """Private facts and grants already resolved by trusted server boundaries."""

    context: ReadinessContext
    facts: Annotated[tuple[SupportingFact, ...], Field(max_length=64)] = ()
    grants: Annotated[tuple[SourceGrant, ...], Field(max_length=128)] = ()


def verified_provision(
    index: EvidenceIndex, expected: SourceReference
) -> SourceReference | None:
    """Resolve one whole locator from an existing restricted, verified Phase 10 index."""
    source = next(
        (
            item
            for item in CANDIDATES.values()
            if item.official_id == expected.official_id
        ),
        None,
    )
    if (
        source is None
        or expected.edition != source.edition
        or expected.source_key != source.source
        or expected.version_id != PINS[source.key].version_id
    ):
        return None
    provision = index.provisions.get((source.key, expected.locator))
    if not provision or not provision.parents:
        return None
    if any(parent.version_id != expected.version_id for parent in provision.parents):
        return None
    parent_hashes = sorted(
        f"{parent.chunk_id}:{sha(parent.text_content.encode('utf-8'))}"
        for parent in provision.parents
    )
    return SourceReference(
        source_key=source.source,
        official_id=source.official_id,
        edition=source.edition,
        version_id=expected.version_id,
        locator=expected.locator,
        permission_revision=source.permission_revision,
        parent_group_sha256=sha("\n".join(parent_hashes).encode("ascii")),
        reference_url=source.edition_url,
    )


def _permissions(
    rule: RequirementRule, grants: tuple[SourceGrant, ...], as_of: datetime
) -> frozenset[Permission]:
    if not rule.reviewed_at <= as_of < rule.valid_until:
        return frozenset()
    common: frozenset[Permission] | None = None
    for source in rule.dependencies:
        matches = [
            grant
            for grant in grants
            if (
                grant.rule_id == rule.id
                and grant.rule_version == rule.version
                and grant.source.source_key == source.source_key
                and grant.source.version_id == source.version_id
                and grant.source.locator == source.locator
            )
        ]
        if len(matches) != 1:
            return frozenset()
        grant = matches[0]
        if (
            grant.source != source
            or grant.status != "approved"
            or not grant.valid_from <= as_of < grant.valid_until
            or not rule.permissions <= grant.permissions
        ):
            return frozenset()
        common = grant.permissions if common is None else common & grant.permissions
    return common or frozenset()


def _observe(
    check: EvidenceCheck, snapshot: EvidenceSnapshot, as_of: datetime
) -> tuple[bool | None, RequirementReason | None]:
    candidates = [
        fact
        for fact in snapshot.facts
        if (
            fact.key == check.key
            and fact.value is not None
            and fact.evidence in check.kinds
        )
    ]
    values = {
        fact.value
        for fact in candidates
        if fact.observed_at <= as_of < fact.valid_until
    }
    if len(values) > 1:
        return None, "EVIDENCE_CONFLICT"
    if values:
        return values.pop(), None
    return None, "EVIDENCE_STALE" if any(
        fact.valid_until <= as_of for fact in candidates
    ) else "EVIDENCE_MISSING"


def _finding(
    rule: RequirementRule,
    product: ProductDetail,
    snapshot: EvidenceSnapshot,
    as_of: datetime,
    additional_conditions: tuple[EvidenceCheck, ...] = (),
) -> tuple[RequirementState, tuple[RuleKey, ...], tuple[RequirementReason, ...]]:
    if product.category not in rule.categories or product.craft_type not in rule.crafts:
        return "not_applicable", (), ()
    conditions = (
        (rule.applicability,) if rule.applicability else ()
    ) + additional_conditions
    unresolved: list[RuleKey] = []
    applicability_reasons: set[RequirementReason] = set()
    for condition in conditions:
        value, reason = _observe(condition, snapshot, as_of)
        if reason is not None:
            unresolved.append(condition.key)
            applicability_reasons.add(reason)
        elif value != condition.expected:
            return "not_applicable", (), ()
    if unresolved:
        return (
            "applicability_unknown",
            tuple(sorted(unresolved)),
            ("APPLICABILITY_UNRESOLVED", *sorted(applicability_reasons)),
        )
    missing: list[RuleKey] = []
    reasons: list[RequirementReason] = []
    satisfied = True
    for check in rule.checks:
        value, reason = _observe(check, snapshot, as_of)
        if reason is not None:
            missing.append(check.key)
            reasons.append(reason)
        elif value != check.expected:
            satisfied = False
    if missing:
        return (
            "insufficient_evidence",
            tuple(sorted(missing)),
            tuple(sorted(set(reasons))),
        )
    return ("documented_satisfied" if satisfied else "documented_not_satisfied"), (), ()


def _provenance(
    source: SourceReference, permissions: frozenset[Permission]
) -> RequirementProvenance | None:
    if "citation_metadata" not in permissions:
        return None
    return RequirementProvenance(
        source_key=source.source_key,
        edition=source.edition,
        locator=source.locator if "locator" in permissions else None,
        reference_url=source.reference_url if "reference_url" in permissions else None,
        official_id=source.official_id if "official_id" in permissions else None,
    )


def _evaluate(
    request: MarketRequest,
    product: ProductDetail,
    snapshot: EvidenceSnapshot,
    registry: RequirementRegistry,
    resolve: Callable[[SourceReference], SourceReference | None],
    *,
    rule_inputs: Mapping[
        RuleKey, tuple[tuple[SupportingFact, ...], tuple[EvidenceCheck, ...], date]
    ]
    | None = None,
) -> MarketAssessment:
    context = snapshot.context
    product = ProductDetail.model_validate(product.model_dump(warnings=False))
    if (product.id, product.revision) != (context.product_id, context.product_revision):
        raise ValueError("Market context does not match the current product.")
    as_of = request.as_of.astimezone(timezone.utc)

    def result(
        status: MarketStatus,
        reasons: tuple[MarketReason, ...],
        rows: tuple[RequirementResult, ...] = (),
    ) -> MarketAssessment:
        return MarketAssessment(
            **context.model_dump(),
            policy_version=registry.version,
            market=MarketResult(
                jurisdiction=request.jurisdiction,
                status=status,
                as_of=as_of,
                reasons=reasons,
                requirements=rows,
            ),
        )

    if (
        product.status == "archived"
        or product.category not in PILOT_CATEGORIES
        or product.craft_type not in PILOT_CRAFTS
    ):
        return result("outside_supported_scope", ("PRODUCT_SCOPE_UNSUPPORTED",))
    if request.jurisdiction not in EU_DESTINATIONS:
        return result("outside_supported_scope", ("SCOPE_UNSUPPORTED",))
    if not registry.rules:
        return result(
            "withheld", ("LIMITED_EU_SCOPE", "RIGHTS_UNCLEARED", "NO_APPROVED_RULES")
        )

    rows = []
    missing_source = False
    denied = False
    for rule in sorted(registry.rules, key=lambda item: item.id):
        permissions = _permissions(rule, snapshot.grants, as_of)
        if not permissions:
            denied = True
            continue
        if any(resolve(source) != source for source in rule.dependencies):
            missing_source = True
            continue
        needed = {check.key for check in rule.checks}
        if rule.applicability is not None:
            needed.add(rule.applicability.key)
        rule_snapshot, conditions, applicable_from = snapshot, (), None
        if rule_inputs is not None:
            facts, conditions, applicable_from = rule_inputs[rule.id]
            rule_snapshot = snapshot.model_copy(update={"facts": facts})
            permissions &= rule.permissions
            needed.update(check.key for check in conditions)
        state, missing, reasons = _finding(
            rule, product, rule_snapshot, as_of, conditions
        )
        expose_keys = rule_inputs is None or "evidence_keys" in permissions
        rows.append(
            RequirementResult(
                id=rule.id,
                jurisdiction=rule.jurisdiction,
                state=state,
                needed_evidence=tuple(sorted(needed)) if expose_keys else (),
                missing_evidence=missing if expose_keys else (),
                reasons=reasons,
                provenance=_provenance(rule.dependencies[0], permissions),
                message_key=f"export_readiness.requirements.{rule.id}.{state}",
                rule_version=rule.version if "rule_version" in permissions else None,
                applicable_from=applicable_from
                if "applicable_from" in permissions
                else None,
                supporting_sources=tuple(
                    cite
                    for source in rule.dependencies[1:]
                    if (cite := _provenance(source, permissions)) is not None
                )
                if "supporting_sources" in permissions
                else (),
            )
        )

    if denied and not rows:
        return result("withheld", ("LIMITED_EU_SCOPE", "RIGHTS_UNCLEARED"))
    reasons: list[MarketReason] = ["LIMITED_EU_SCOPE"]
    if denied:
        reasons.append("RIGHTS_UNCLEARED")
    if missing_source or any(row.state == "insufficient_evidence" for row in rows):
        reasons.append("EVIDENCE_MISSING")
    if any(row.state == "applicability_unknown" for row in rows):
        reasons.append("APPLICABILITY_UNRESOLVED")
    evaluated = any(
        row.state
        in ("documented_satisfied", "documented_not_satisfied", "not_applicable")
        for row in rows
    )
    return result(
        "limited_assessment" if evaluated else "insufficient_evidence",
        tuple(reasons),
        tuple(rows),
    )


def assess_market(
    request: MarketRequest, context: ReadinessContext, product: ProductDetail
) -> MarketAssessment:
    """Evaluate the current registry from an already admitted owner snapshot."""
    return _evaluate(
        request,
        product,
        EvidenceSnapshot(context=context),
        CURRENT_REGISTRY,
        lambda _: None,
    )
