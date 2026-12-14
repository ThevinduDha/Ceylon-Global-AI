import json
from dataclasses import replace
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from uuid import UUID

import pytest
from pydantic import ValidationError

from app.main import create_app
from app.modules.export_actions import plan_actions
from app.modules.export_requirements import (
    REQUIRED_PERMISSIONS,
    EvidenceCheck,
    RequirementRule,
    SourceGrant,
    SourceReference,
)
from app.modules.export_rule_evidence import (
    RULE_RECORDS,
    FactPolicy,
    GrantRevision,
    RuleEvidence,
    RuleEvidenceUnavailable,
    RuleRecord,
    RuleRuntime,
    TrustedProof,
)
from app.schemas.export_readiness import ReadinessContext, ReadinessResult
from app.schemas.export_requirements import MarketRequest, RequirementResult
from app.schemas.product import ProductDetail

NOW = datetime(2026, 12, 14, tzinfo=timezone.utc)
BEFORE = NOW - timedelta(days=1)
AFTER = NOW + timedelta(days=1)
OWNER = UUID(int=42)


class FictionalProofReader:
    def __init__(self, proofs):
        self.proofs = proofs
        self.calls = []

    async def read(self, owner, context, rules):
        self.calls.append((owner, context, rules))
        return self.proofs


def fictional_runtime(product, owner=OWNER, now=NOW):
    before, after = now - timedelta(days=1), now + timedelta(days=1)
    provisions = tuple(
        SourceReference(
            source_key="fictional",
            official_id="fictional-act",
            edition="fictional-edition",
            version_id=UUID(int=1),
            locator=f"Article {i}",
            permission_revision="fixture-v1",
            parent_group_sha256="a" * 64,
            reference_url="https://example.test/control",
        )
        for i in (1, 2)
    )
    can_verify = frozenset({"independently_verified"})
    policy = RequirementRule(
        id="fictional_label_control",
        version="fixture-v1",
        jurisdiction="EU",
        reviewed_at=before,
        valid_until=after,
        categories=frozenset({product.category}),
        crafts=frozenset({product.craft_type}),
        applicability=EvidenceCheck(
            key="fictional_scope", kinds=can_verify, expected=True
        ),
        checks=(EvidenceCheck(key="fictional_label", kinds=can_verify, expected=True),),
        dependencies=provisions,
        permissions=REQUIRED_PERMISSIONS
        | {
            "citation_metadata",
            "locator",
            "supporting_sources",
            "applicable_from",
            "rule_version",
        },
    )
    record = RuleRecord(
        rule=policy,
        state="active",
        published_on=date(2020, 1, 1),
        entered_into_force_on=date(2020, 1, 21),
        consolidated_on=date(2022, 1, 1),
        applicable_from=now,
        applicable_until=after,
        independent_review="fictional-review-control",
        owner_approval="fictional-approval-control",
        transition_checks=(
            EvidenceCheck(key="fictional_transition", kinds=can_verify, expected=True),
        ),
        fact_policies=tuple(
            FactPolicy(key=key, sources=frozenset({"fictional-inspection"}))
            for key in ("fictional_scope", "fictional_transition", "fictional_label")
        ),
    )
    grants = tuple(
        GrantRevision(
            grant_id=UUID(int=i + 1),
            grant_revision="fixture-v1",
            review_reference=record.independent_review,
            approval_reference=record.owner_approval,
            rule_definition_sha256=record.definition_sha256,
            grant=SourceGrant(
                rule_id=policy.id,
                rule_version=policy.version,
                source=dep,
                status="approved",
                permissions=policy.permissions,
                valid_from=now,
                valid_until=after,
            ),
        )
        for i, dep in enumerate(provisions)
    )
    proofs = FictionalProofReader(
        tuple(
            TrustedProof(
                owner_id=owner,
                product_id=product.id,
                product_revision=product.revision,
                proof_id=UUID(int=10 + i),
                proof_revision="fixture-v1",
                proof_source="fictional-inspection",
                rule_id=policy.id,
                rule_version=policy.version,
                key=fact.key,
                value=True,
                evidence="independently_verified",
                observed_at=now,
                verified_at=now,
                valid_until=after,
            )
            for i, fact in enumerate(record.fact_policies)
        )
    )
    evidence = RuleEvidence(grants, provisions)
    return RuleRuntime((record,), proofs, lambda _: evidence), proofs, evidence


@pytest.fixture
def sample():
    fixture = (
        Path(__file__).with_name("fixtures") / "export_readiness_development_v1.json"
    )
    product = ProductDetail.model_validate_json(
        json.dumps(json.loads(fixture.read_bytes())["product"])
    )
    context = ReadinessContext(
        product_id=product.id, product_revision=product.revision, business_revision=1
    )
    return product, context, *fictional_runtime(product)


async def check(sample, runtime=None, *, now=NOW, owner=OWNER):
    product, context, default, _, _ = sample
    return (
        await (runtime or default).check(
            MarketRequest(jurisdiction="EU", as_of=now), owner, context, product
        )
    ).assessment.market


@pytest.mark.anyio
async def test_exact_boundaries_and_field_level_disclosure(sample):
    assert RULE_RECORDS == ()
    assert (
        await check(sample, now=NOW - timedelta(microseconds=1))
    ).status == "withheld"
    assert (await check(sample, now=AFTER)).status == "withheld"
    (row,) = (await check(sample)).requirements
    assert row.state == "documented_satisfied"
    assert row.rule_version == "fixture-v1" and row.applicable_from == NOW.date()
    assert row.provenance.locator == "Article 1"
    assert row.supporting_sources[0].locator == "Article 2"
    assert row.provenance.reference_url is None and row.provenance.official_id is None
    assert row.needed_evidence == ()
    assert "proof_id" not in row.model_dump_json()
    product, context, runtime, _, _ = sample
    checked = await runtime.check(
        MarketRequest(jurisdiction="EU", as_of=NOW), OWNER, context, product
    )
    assert checked.unchanged_at(AFTER - timedelta(microseconds=1))
    assert not checked.unchanged_at(AFTER)


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("index", "change", "state", "reason"),
    [
        (0, {"owner_id": UUID(int=99)}, "applicability_unknown", "EVIDENCE_MISSING"),
        (0, {"product_revision": 999}, "applicability_unknown", "EVIDENCE_MISSING"),
        (
            0,
            {"proof_source": "unapproved-source"},
            "applicability_unknown",
            "EVIDENCE_MISSING",
        ),
        (
            0,
            {"observed_at": BEFORE, "verified_at": BEFORE, "valid_until": NOW},
            "applicability_unknown",
            "EVIDENCE_STALE",
        ),
        (1, {"value": False}, "not_applicable", None),
        (2, {"value": False}, "documented_not_satisfied", None),
    ],
)
async def test_bound_proof_and_reviewed_transition(
    sample, index, change, state, reason
):
    _, _, _, reader, _ = sample
    proofs = list(reader.proofs)
    proofs[index] = proofs[index].model_copy(update=change)
    reader.proofs = tuple(proofs)
    (row,) = (await check(sample)).requirements
    assert row.state == state
    if reason:
        assert reason in row.reasons


@pytest.mark.anyio
async def test_conflict_and_cross_owner(sample):
    _, _, _, reader, _ = sample
    reader.proofs += (
        reader.proofs[2].model_copy(update={"value": False, "proof_id": UUID(int=99)}),
    )
    (row,) = (await check(sample)).requirements
    assert row.state == "insufficient_evidence" and row.reasons == (
        "EVIDENCE_CONFLICT",
    )
    (row,) = (await check(sample, owner=UUID(int=100))).requirements
    assert row.state == "applicability_unknown"


@pytest.mark.anyio
async def test_unknown_condition_cannot_mask_proven_exclusion(sample):
    _, _, _, reader, _ = sample
    _, transition, label = reader.proofs
    reader.proofs = (transition.model_copy(update={"value": False}), label)
    (row,) = (await check(sample)).requirements
    assert row.state == "not_applicable"


@pytest.mark.anyio
async def test_future_verification_and_malformed_provider_rows(sample):
    _, _, _, reader, _ = sample
    scope, *other = reader.proofs
    reader.proofs = (
        scope.model_copy(update={"verified_at": NOW + timedelta(hours=1)}),
        *other,
    )
    (row,) = (await check(sample)).requirements
    assert row.state == "applicability_unknown"
    reader.proofs = (scope.model_copy(update={"verified_at": BEFORE}), *other)
    with pytest.raises(RuleEvidenceUnavailable):
        await check(sample)
    reader.proofs = ({},)
    with pytest.raises(RuleEvidenceUnavailable):
        await check(sample)


@pytest.mark.anyio
async def test_reviewed_definition_binding_and_unvalidated_activation(sample):
    _, _, runtime, reader, _ = sample
    record = runtime.records[0]
    assert (
        record.definition_sha256
        == record.model_copy(update={"state": "approved"}).definition_sha256
    )
    changed = record.rule.model_copy(
        update={
            "checks": (record.rule.checks[0].model_copy(update={"expected": False}),),
        }
    )
    altered = record.model_copy(update={"rule": changed})
    assert altered.definition_sha256 != record.definition_sha256
    market = await check(sample, replace(runtime, records=(altered,)))
    assert market.status == "withheld" and not market.requirements
    invalid = record.model_copy(update={"independent_review": record.owner_approval})
    with pytest.raises(RuleEvidenceUnavailable):
        await check(sample, replace(runtime, records=(invalid,)))
    assert not reader.calls


def test_optional_disclosure_fields_are_omittable_without_advertised_nulls():
    schema = RequirementResult.model_json_schema(mode="serialization")
    for definition, fields in (
        (schema, ("rule_version", "applicable_from")),
        (schema["$defs"]["RequirementProvenance"], ("official_id",)),
    ):
        for field in fields:
            assert field not in definition["required"]
            assert definition["properties"][field]["type"] == "string"
            assert "default" not in definition["properties"][field]


def test_default_factory_keeps_fixture_proof_provider_disabled():
    assert (
        create_app(regulatory_proofs=FictionalProofReader(())).state.export_rule_runtime
        is None
    )


@pytest.mark.anyio
@pytest.mark.parametrize(
    "status", ["draft", "reviewed", "approved", "suspended", "expired", "revoked"]
)
async def test_inactive_rules_never_read_proof(sample, status):
    _, _, runtime, reader, _ = sample
    record = runtime.records[0].model_copy(update={"state": status})
    result = await check(sample, replace(runtime, records=(record,)))
    assert result.requirements == () and result.status == "withheld"
    assert reader.calls == []


@pytest.mark.anyio
async def test_future_consolidation_and_unreviewed_catalogue_scope_do_not_deliver(
    sample,
):
    _, _, runtime, reader, _ = sample
    record = runtime.records[0]
    for inactive in (
        record.model_copy(
            update={
                "consolidated_on": AFTER.date(),
                "applicable_until": AFTER + timedelta(days=1),
                "rule": record.rule.model_copy(
                    update={"valid_until": AFTER + timedelta(days=1)}
                ),
            }
        ),
        record.model_copy(
            update={
                "rule": record.rule.model_copy(
                    update={"categories": frozenset({"textile_fabric"})}
                )
            }
        ),
    ):
        outcome = await check(sample, replace(runtime, records=(inactive,)))
        assert outcome.status == "withheld" and not outcome.requirements
    assert reader.calls == []


def test_approved_rule_cannot_have_disjoint_review_and_legal_windows(sample):
    record = sample[2].records[0]
    with pytest.raises(ValidationError, match="windows do not overlap"):
        RuleRecord.model_validate(
            record.model_dump() | {"consolidated_on": AFTER.date()}
        )


def test_approval_cannot_omit_review_or_proof_policy(sample):
    record = sample[2].records[0]
    for change in (
        {"independent_review": None},
        {"owner_approval": None},
        {"fact_policies": ()},
    ):
        with pytest.raises(ValidationError):
            RuleRecord.model_validate(record.model_dump() | change)


@pytest.mark.anyio
@pytest.mark.parametrize(
    "failure",
    [
        "missing_provision",
        "revoked",
        "expired",
        "wrong_review",
        "missing_outward_field",
    ],
)
async def test_exact_rights_and_generic_action(sample, failure):
    _, _, runtime, reader, evidence = sample
    first, second = evidence.grants
    if failure == "missing_provision":
        evidence = replace(evidence, provisions=evidence.provisions[:1])
    elif failure == "wrong_review":
        evidence = replace(
            evidence,
            grants=(first.model_copy(update={"review_reference": "other"}), second),
        )
    else:
        change = {
            "revoked": {"status": "revoked"},
            "expired": {"valid_from": BEFORE, "valid_until": NOW},
            "missing_outward_field": {"permissions": REQUIRED_PERMISSIONS},
        }[failure]
        grant = first.grant.model_copy(update=change)
        evidence = replace(
            evidence, grants=(first.model_copy(update={"grant": grant}), second)
        )
    market = await check(sample, replace(runtime, read_evidence=lambda _: evidence))
    assert not market.requirements
    assert market.status == (
        "insufficient_evidence" if failure == "missing_provision" else "withheld"
    )
    assert reader.calls == []
    actions = plan_actions(
        ReadinessResult(
            status="outside_supported_scope", measure=None, dimensions=(), criteria=()
        ),
        market,
    )
    assert [row.id for row in actions] == ["market:verify-externally"]
    assert actions[0].source.kind == "market_scope"
