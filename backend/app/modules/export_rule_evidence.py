"""Private rule activation, trusted proof admission and current grant reads."""

import asyncio
import json
from collections.abc import Callable
from contextlib import closing
from dataclasses import dataclass
from datetime import date, datetime, time
from time import perf_counter
from typing import Annotated, Literal, Protocol
from uuid import UUID

import psycopg
from psycopg.rows import dict_row
from pydantic import AwareDatetime, Field, SecretStr, model_validator
from pydantic_core import to_jsonable_python

from app.modules.embedding_store import connect_reader
from app.modules.evidence_etl import sha
from app.modules.export_evidence_store import EvidenceIndex, EvidenceIntegrity
from app.modules.export_readiness import PILOT_CATEGORIES, PILOT_CRAFTS
from app.modules.export_requirements import (
    POLICY_VERSION,
    Digest,
    EvidenceCheck,
    EvidenceSnapshot,
    RequirementRegistry,
    RequirementRule,
    SourceGrant,
    SourceReference,
    SupportingFact,
    _evaluate,
    _permissions,
    verified_provision,
)
from app.modules.export_retrieval import RetrievalStore, not_cancelled
from app.modules.ingestion import IngestionError
from app.schemas.export_readiness import ReadinessContext, ReadinessModel, Revision
from app.schemas.export_requirements import (
    EU_DESTINATIONS,
    Edition,
    MarketAssessment,
    MarketRequest,
    RuleKey,
)
from app.schemas.product import ProductDetail


class FactPolicy(ReadinessModel):
    key: RuleKey
    sources: Annotated[frozenset[Edition], Field(min_length=1, max_length=8)]


class RuleRecord(ReadinessModel):
    rule: RequirementRule
    state: Literal[
        "draft", "reviewed", "approved", "active", "suspended", "expired", "revoked"
    ]
    published_on: date
    entered_into_force_on: date
    consolidated_on: date
    applicable_from: AwareDatetime
    applicable_until: AwareDatetime | None = None
    independent_review: Edition | None = Field(default=None, repr=False)
    owner_approval: Edition | None = Field(default=None, repr=False)
    fact_policies: Annotated[tuple[FactPolicy, ...], Field(max_length=8)] = ()
    transition_checks: Annotated[tuple[EvidenceCheck, ...], Field(max_length=7)] = ()

    @model_validator(mode="after")
    def validate_record(self) -> "RuleRecord":
        if (
            not self.published_on
            <= self.entered_into_force_on
            <= self.applicable_from.date()
            or self.consolidated_on < self.published_on
            or (
                self.applicable_until is not None
                and self.applicable_from >= self.applicable_until
            )
        ):
            raise ValueError("Invalid legal dates.")
        if (
            self.state in {"reviewed", "approved", "active"}
            and not self.independent_review
        ):
            raise ValueError("Reviewed rules require an independent review record.")
        if self.state in {"approved", "active"} and not self.owner_approval:
            raise ValueError("Approved rules require an owner approval record.")
        if self.state in {"approved", "active"}:
            if self.independent_review == self.owner_approval:
                raise ValueError("Review and approval must reference distinct records.")
            if self.evaluation_start >= self.evaluation_end:
                raise ValueError("The legal and review windows do not overlap.")
            checks = (*self.rule.checks, *self.transition_checks)
            if self.rule.applicability is None:
                raise ValueError(
                    "An approved rule requires a reviewed applicability check."
                )
            checks = (*checks, self.rule.applicability)
            keys = {check.key for check in checks}
            policy_keys = {policy.key for policy in self.fact_policies}
            if (
                len(checks) != len(keys)
                or len(self.fact_policies) != len(keys)
                or policy_keys != keys
                or any(
                    not check.kinds <= {"system_verified", "independently_verified"}
                    for check in checks
                )
            ):
                raise ValueError("Approved rules require exact trusted proof policies.")
        return self

    @property
    def definition_sha256(self) -> str:
        def canonical(value):
            if isinstance(value, dict):
                return {key: canonical(item) for key, item in value.items()}
            if isinstance(value, (tuple, list)):
                return [canonical(item) for item in value]
            if isinstance(value, frozenset):
                return sorted(value)
            return to_jsonable_python(value)

        definition = self.model_dump(exclude={"state"})
        return sha(
            json.dumps(
                canonical(definition), sort_keys=True, separators=(",", ":")
            ).encode()
        )

    def active_at(self, instant: datetime) -> bool:
        return (
            self.state == "active"
            and self.evaluation_start <= instant < self.evaluation_end
        )

    @property
    def evaluation_start(self) -> datetime:
        return max(
            self.rule.reviewed_at,
            self.applicable_from,
            datetime.combine(
                self.consolidated_on, time.min, self.applicable_from.tzinfo
            ),
        )

    @property
    def evaluation_end(self) -> datetime:
        return min(
            self.rule.valid_until, self.applicable_until or self.rule.valid_until
        )


# Approval records and a production proof provider are separate activation inputs.
RULE_RECORDS: tuple[RuleRecord, ...] = ()


class TrustedProof(SupportingFact):
    owner_id: UUID = Field(repr=False)
    product_id: UUID
    product_revision: Revision
    proof_id: UUID = Field(repr=False)
    proof_revision: Edition = Field(repr=False)
    proof_source: Edition = Field(repr=False)
    rule_id: RuleKey
    rule_version: Edition
    evidence: Literal["system_verified", "independently_verified"]
    value: bool = Field(repr=False)
    verified_at: AwareDatetime

    @model_validator(mode="after")
    def check_verification_window(self) -> "TrustedProof":
        if not self.observed_at <= self.verified_at < self.valid_until:
            raise ValueError("Invalid proof verification window.")
        return self


class ProofProvider(Protocol):
    async def read(
        self, owner: UUID, context: ReadinessContext, rules: tuple[RuleRecord, ...]
    ) -> tuple[TrustedProof, ...]:
        """Return evidence verified by a server-side, owner-scoped proof source."""
        ...


class GrantRevision(ReadinessModel):
    grant_id: UUID = Field(repr=False)
    grant_revision: Edition = Field(repr=False)
    grant: SourceGrant = Field(repr=False)
    review_reference: Edition = Field(repr=False)
    approval_reference: Edition = Field(repr=False)
    rule_definition_sha256: Digest = Field(repr=False)


@dataclass(frozen=True, repr=False)
class RuleEvidence:
    grants: tuple[GrantRevision, ...]
    provisions: tuple[SourceReference, ...]


class RuleEvidenceUnavailable(Exception):
    pass


def trusted_facts(
    proofs: tuple[TrustedProof, ...],
    owner: UUID,
    context: ReadinessContext,
    record: RuleRecord,
) -> tuple[TrustedProof, ...]:
    policies = {policy.key: policy.sources for policy in record.fact_policies}
    return tuple(
        proof
        for proof in proofs
        if (
            proof.owner_id == owner
            and proof.product_id == context.product_id
            and proof.product_revision == context.product_revision
            and proof.rule_id == record.rule.id
            and proof.rule_version == record.rule.version
            and proof.proof_id.int
            and proof.proof_source in policies.get(proof.key, ())
        )
    )


@dataclass(frozen=True, repr=False)
class RuleCheck:
    assessment: MarketAssessment
    records: tuple[RuleRecord, ...]
    evidence: RuleEvidence
    proofs: tuple[TrustedProof, ...]

    def unchanged_at(self, instant: datetime) -> bool:
        observed_at = self.assessment.market.as_of
        return (
            all(record.active_at(instant) for record in self.records)
            and all(
                (revision.grant.valid_from <= observed_at < revision.grant.valid_until)
                == (revision.grant.valid_from <= instant < revision.grant.valid_until)
                for revision in self.evidence.grants
            )
            and all(
                (proof.verified_at <= observed_at < proof.valid_until)
                == (proof.verified_at <= instant < proof.valid_until)
                for proof in self.proofs
            )
        )


@dataclass(frozen=True)
class RuleRuntime:
    records: tuple[RuleRecord, ...]
    proof_provider: ProofProvider
    read_evidence: Callable[[tuple[RuleRecord, ...]], RuleEvidence]

    async def current_evidence(self, records: tuple[RuleRecord, ...]) -> RuleEvidence:
        try:
            return await asyncio.to_thread(self.read_evidence, records)
        except (
            EvidenceIntegrity,
            IngestionError,
            ValueError,
            OSError,
            psycopg.Error,
            TimeoutError,
        ):
            raise RuleEvidenceUnavailable() from None

    async def check(
        self,
        request: MarketRequest,
        owner: UUID,
        context: ReadinessContext,
        product: ProductDetail,
    ) -> RuleCheck:
        try:
            active = (
                RuleRecord.model_validate(record.model_dump())
                for record in self.records
                if record.state == "active"
                and request.jurisdiction in EU_DESTINATIONS
                and product.status != "archived"
                and product.category in PILOT_CATEGORIES
                and product.craft_type in PILOT_CRAFTS
            )
            records = tuple(
                record
                for record in sorted(active, key=lambda entry: entry.rule.id)
                if record.active_at(request.as_of)
                and product.category in record.rule.categories
                and product.craft_type in record.rule.crafts
            )
            registry = RequirementRegistry(
                version=POLICY_VERSION, rules=tuple(record.rule for record in records)
            )
            evidence = RuleEvidence((), ())
            if records:
                evidence = await self.current_evidence(records)
            current = {provision: provision for provision in evidence.provisions}
            if len({revision.grant_id for revision in evidence.grants}) != len(
                evidence.grants
            ):
                raise RuleEvidenceUnavailable()
            approvals = {
                (
                    record.rule.id,
                    record.rule.version,
                    record.independent_review,
                    record.owner_approval,
                    record.definition_sha256,
                )
                for record in records
            }
            grants = tuple(
                row.grant
                for row in evidence.grants
                if (
                    row.grant.rule_id,
                    row.grant.rule_version,
                    row.review_reference,
                    row.approval_reference,
                    row.rule_definition_sha256,
                )
                in approvals
            )
            eligible = tuple(
                record
                for record in records
                if _permissions(record.rule, grants, request.as_of)
                and all(
                    dependency in current for dependency in record.rule.dependencies
                )
            )
            proofs = ()
            if eligible:
                proofs = await self.proof_provider.read(owner, context, eligible)
                if (
                    not isinstance(proofs, tuple)
                    or len(proofs) > 64
                    or any(not isinstance(proof, TrustedProof) for proof in proofs)
                ):
                    raise RuleEvidenceUnavailable()
                proofs = tuple(
                    TrustedProof.model_validate(p.model_dump()) for p in proofs
                )
            admitted = {
                record.rule.id: trusted_facts(proofs, owner, context, record)
                for record in eligible
            }
            result = _evaluate(
                request,
                product,
                EvidenceSnapshot(context=context, grants=grants),
                registry,
                current.get,
                rule_inputs={
                    record.rule.id: (
                        tuple(
                            SupportingFact(
                                key=proof.key,
                                value=proof.value,
                                evidence=proof.evidence,
                                observed_at=proof.verified_at,
                                valid_until=proof.valid_until,
                            )
                            for proof in admitted.get(record.rule.id, ())
                        ),
                        record.transition_checks,
                        record.applicable_from.date(),
                    )
                    for record in records
                },
            )
            bound_proofs = tuple(
                sorted(
                    (proof for facts in admitted.values() for proof in facts),
                    key=lambda proof: (proof.rule_id, proof.key, proof.proof_id),
                )
            )
            return RuleCheck(result, records, evidence, bound_proofs)
        except (
            EvidenceIntegrity,
            IngestionError,
            ValueError,
            OSError,
            psycopg.Error,
            TimeoutError,
        ):
            raise RuleEvidenceUnavailable() from None


GRANT_QUERY = """
    SELECT grant_id, grant_revision, rule_id, rule_version,
           review_reference, approval_reference, rule_definition_sha256,
           source_key, official_id, edition, version_id, locator,
           source_permission_revision, parent_group_sha256, reference_url,
           permissions, valid_from, valid_until
    FROM regulatory_evidence.current_rule_grants
    WHERE (rule_id, rule_version) IN (SELECT * FROM unnest(%s::text[], %s::text[]))
    ORDER BY grant_id LIMIT 129
"""


@dataclass(frozen=True)
class LocalRuleEvidence:
    grant_password: SecretStr
    retrieval_password: SecretStr

    def read(self, records: tuple[RuleRecord, ...]) -> RuleEvidence:
        if not records:
            return RuleEvidence((), ())
        if (
            not self.grant_password.get_secret_value()
            or not self.retrieval_password.get_secret_value()
        ):
            raise RuleEvidenceUnavailable()
        with (
            closing(
                psycopg.connect(
                    host="127.0.0.1",
                    hostaddr="127.0.0.1",
                    port=54322,
                    dbname="postgres",
                    user="cgai_regulatory_login",
                    password=self.grant_password.get_secret_value(),
                    sslmode="disable",
                    connect_timeout=2,
                    row_factory=dict_row,
                    options="-c statement_timeout=1200 -c default_transaction_read_only=on",
                )
            ) as conn,
            conn.transaction(),
        ):
            if conn.execute(
                "SELECT current_user AS role, session_user AS login"
            ).fetchone() != {
                "role": "cgai_regulatory_login",
                "login": "cgai_regulatory_login",
            }:
                raise RuleEvidenceUnavailable()
            rows = conn.execute(
                GRANT_QUERY,
                (
                    [record.rule.id for record in records],
                    [record.rule.version for record in records],
                ),
            ).fetchall()
        if len(rows) > 128:
            raise RuleEvidenceUnavailable()
        grants = tuple(grant_record(row) for row in rows)
        if not grants:
            return RuleEvidence((), ())
        with (
            closing(connect_reader(self.retrieval_password)) as conn,
            conn.transaction(),
        ):
            conn.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
            index = EvidenceIndex.verified(
                RetrievalStore(conn), perf_counter() + 1.2, not_cancelled
            )
            expected = dict.fromkeys(
                dep for record in records for dep in record.rule.dependencies
            )
            provisions = tuple(
                ref
                for dep in expected
                if (ref := verified_provision(index, dep)) is not None
            )
        return RuleEvidence(grants, provisions)


def grant_record(row: dict) -> GrantRevision:
    return GrantRevision(
        grant_id=row["grant_id"],
        grant_revision=row["grant_revision"],
        review_reference=row["review_reference"],
        approval_reference=row["approval_reference"],
        rule_definition_sha256=row["rule_definition_sha256"],
        grant=SourceGrant(
            rule_id=row["rule_id"],
            rule_version=row["rule_version"],
            source=SourceReference(
                source_key=row["source_key"],
                official_id=row["official_id"],
                edition=row["edition"],
                version_id=row["version_id"],
                locator=row["locator"],
                permission_revision=row["source_permission_revision"],
                parent_group_sha256=row["parent_group_sha256"],
                reference_url=row["reference_url"],
            ),
            status="approved",
            permissions=frozenset(row["permissions"]),
            valid_from=row["valid_from"],
            valid_until=row["valid_until"],
        ),
    )
