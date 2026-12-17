import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import UUID

import pytest
from pydantic import ValidationError

from app.modules import export_requirements as engine
from app.modules.embedding_store import PINS
from app.modules.evidence_etl import sha
from app.modules.export_evidence_store import EvidenceIndex, Provision
from app.modules.export_readiness import assess_readiness
from app.modules.export_retrieval import Parent
from app.modules.knowledge_catalog import CANDIDATES
from app.schemas.business import Business
from app.schemas.export_readiness import ReadinessContext
from app.schemas.export_requirements import (
    MarketRequest,
    MarketResult,
    RequirementResult,
)
from app.schemas.product import ProductDetail

FIXTURES = Path(__file__).with_name("fixtures")
MATRIX = json.loads((FIXTURES / "export_requirements_development_v1.json").read_bytes())
READINESS = json.loads((FIXTURES / "export_readiness_development_v1.json").read_bytes())
NOW = datetime(2026, 12, 11, tzinfo=timezone.utc)
BEFORE = NOW - timedelta(days=1)
AFTER = NOW + timedelta(days=1)


@pytest.fixture
def product():
    return ProductDetail.model_validate_json(json.dumps(READINESS["product"]))


@pytest.fixture
def context(product):
    return ReadinessContext(
        product_id=product.id, business_revision=3, product_revision=product.revision
    )


def source(locator="Fictional provision 1"):
    return engine.SourceReference(
        source_key="fictional-development",
        official_id="fictional-document",
        edition="fictional-v1",
        version_id=UUID(int=1),
        locator=locator,
        permission_revision="fictional-permission-v1",
        parent_group_sha256="a" * 64,
        reference_url="https://example.test/fictional",
    )


def rule(id="fictional_check"):
    return engine.RequirementRule(
        id=id,
        version="fictional-rule-v1",
        jurisdiction="EU",
        reviewed_at=BEFORE,
        valid_until=AFTER,
        categories=frozenset({"accessory"}),
        crafts=frozenset({"batik"}),
        applicability=engine.EvidenceCheck(
            key="fictional_use", kinds=frozenset({"owner_confirmed"}), expected=True
        ),
        checks=(
            engine.EvidenceCheck(
                key="fictional_proof",
                kinds=frozenset({"independently_verified"}),
                expected=True,
            ),
        ),
        dependencies=(source(), source("Fictional provision 2")),
    )


def grants(definition, **updates):
    return tuple(
        engine.SourceGrant(
            **(
                {
                    "rule_id": definition.id,
                    "rule_version": definition.version,
                    "source": ref,
                    "status": "approved",
                    "permissions": engine.REQUIRED_PERMISSIONS,
                    "valid_from": BEFORE,
                    "valid_until": AFTER,
                }
                | updates
            )
        )
        for ref in definition.dependencies
    )


def fact(key="fictional_proof", value=True, **updates):
    return engine.SupportingFact(
        **(
            {
                "key": key,
                "value": value,
                "evidence": "independently_verified",
                "observed_at": BEFORE,
                "valid_until": AFTER,
            }
            | updates
        )
    )


def use(value=True):
    return fact("fictional_use", value, evidence="owner_confirmed")


def impossible(_):
    pytest.fail("A withheld or unsupported rule attempted exact evidence resolution.")


def evaluate(
    product,
    context,
    *,
    facts=None,
    definition=None,
    permissions=None,
    resolved=lambda ref: ref,
    destination="EU",
):
    definition = definition or rule()
    snapshot = engine.EvidenceSnapshot(
        context=context,
        facts=(use(), fact()) if facts is None else facts,
        grants=grants(definition) if permissions is None else permissions,
    )
    registry = engine.RequirementRegistry(
        version=engine.POLICY_VERSION, rules=(definition,)
    )
    return engine._evaluate(
        MarketRequest(jurisdiction=destination, as_of=NOW),
        product,
        snapshot,
        registry,
        resolved,
    ).market


@pytest.mark.parametrize("case", MATRIX["cases"], ids=lambda case: case["id"])
def test_fictional_development_matrix(product, context, case):
    assert MATRIX["version"] == "export-requirements-development-v1"
    scenario = case["input"]
    kwargs = {}
    if scenario in (
        "negative",
        "excluded_use",
        "unknown_use",
        "missing",
        "conflicting",
        "stale",
        "unconfirmed",
    ):
        kwargs["facts"] = {
            "negative": (use(), fact(value=False)),
            "excluded_use": (use(False), fact()),
            "unknown_use": (fact(),),
            "missing": (use(),),
            "conflicting": (use(), fact(), fact(value=False)),
            "stale": (use(), fact(observed_at=BEFORE, valid_until=NOW)),
            "unconfirmed": (use(), fact(evidence="owner_reported")),
        }[scenario]
    if scenario == "missing_edition":
        kwargs["resolved"] = lambda ref: ref.model_copy(
            update={"edition": "fictional-old"}
        )
    if scenario == "missing_dependency":
        kwargs["resolved"] = lambda ref: ref if ref == source() else None
    if scenario in ("review_required", "revoked"):
        kwargs.update(permissions=grants(rule(), status=scenario), resolved=impossible)
    if scenario == "outside":
        kwargs.update(destination="GB", resolved=impossible)
    result = evaluate(product, context, **kwargs)
    assert result.status == case["market"]
    if case["finding"] is None:
        assert result.requirements == ()
        assert case["reason"] in result.reasons
        assert "fictional" not in result.model_dump_json()
    else:
        (finding,) = result.requirements
        assert finding.state == case["finding"]
        if "reason" in case:
            assert case["reason"] in finding.reasons
            assert finding.missing_evidence == ("fictional_proof",)
        assert finding.provenance is None


@pytest.mark.parametrize("jurisdiction", ["EU", "DE", "FR"])
def test_real_eu_configuration_withholds_all_findings(product, context, jurisdiction):
    actual = engine.assess_market(
        MarketRequest(jurisdiction=jurisdiction, as_of=NOW), context, product
    )
    assert actual.product_revision == product.revision
    assert actual.business_revision == context.business_revision
    assert actual.market.jurisdiction == jurisdiction
    assert actual.market.status == "withheld"
    assert actual.market.reasons == (
        "LIMITED_EU_SCOPE",
        "RIGHTS_UNCLEARED",
        "NO_APPROVED_RULES",
    )
    assert actual.market.requirements == engine.CURRENT_REGISTRY.rules == ()
    assert engine.PILOT_EDITIONS == ("02011R1007-20180215", "02023R0988-20260529")
    assert all(
        engine.REQUIRED_PERMISSIONS.isdisjoint(item.permitted_use)
        for item in CANDIDATES.values()
    )


@pytest.mark.parametrize("jurisdiction", ["GB", "US", "AU", "IT", "LK"])
def test_unsupported_destinations_skip_lookup_even_with_rules(
    product, context, jurisdiction
):
    result = evaluate(product, context, destination=jurisdiction, resolved=impossible)
    assert result.status == "outside_supported_scope"
    assert result.requirements == ()


@pytest.mark.parametrize("jurisdiction", ["DE", "FR"])
def test_eu_findings_never_claim_national_jurisdiction(product, context, jurisdiction):
    result = evaluate(product, context, destination=jurisdiction)
    assert result.jurisdiction == jurisdiction
    assert result.requirements[0].jurisdiction == "EU"


def test_outside_product_context_and_revision_mismatch(product, context):
    archived = product.model_copy(update={"status": "archived"})
    assert evaluate(archived, context, resolved=impossible).reasons == (
        "PRODUCT_SCOPE_UNSUPPORTED",
    )
    with pytest.raises(ValueError, match="current product"):
        evaluate(
            product,
            context.model_copy(update={"product_revision": 3}),
            resolved=impossible,
        )


def test_unknown_applicability_keeps_missing_fact_and_distinguishes_conflict(
    product, context
):
    finding = evaluate(
        product, context, facts=(use(), use(False), fact())
    ).requirements[0]
    assert finding.state == "applicability_unknown"
    assert finding.missing_evidence == ("fictional_use",)
    assert "EVIDENCE_CONFLICT" in finding.reasons
    assert (
        finding.action_message_key
        == "export_readiness.requirement_actions.fictional_check.applicability_unknown"
    )


def test_category_alone_never_yields_a_satisfied_finding(product, context):
    assert (
        evaluate(product, context, facts=()).requirements[0].state
        == "applicability_unknown"
    )
    outside = product.model_copy(update={"category": "home_textile"})
    assert (
        evaluate(outside, context, facts=()).requirements[0].state == "not_applicable"
    )


@pytest.mark.parametrize(
    "permissions",
    [
        (),
        grants(
            rule(),
            permissions=frozenset({"citation_metadata", "locator", "reference_url"}),
        ),
        grants(rule(), valid_until=NOW),
        grants(rule())[:1],
        grants(rule()) + grants(rule()),
        (
            grants(rule())[0].model_copy(
                update={
                    "source": source().model_copy(
                        update={"permission_revision": "different"}
                    )
                }
            ),
            grants(rule())[1],
        ),
    ],
)
def test_incomplete_ambiguous_or_changed_grants_fail_closed(
    product, context, permissions
):
    result = evaluate(product, context, permissions=permissions, resolved=impossible)
    assert result.status == "withheld"
    assert result.requirements == ()


def test_previously_permitted_finding_is_removed_after_revocation(product, context):
    definition = rule()
    initial = grants(definition)
    assert evaluate(product, context, permissions=initial).requirements
    revoked = (initial[0], initial[1].model_copy(update={"status": "revoked"}))
    result = evaluate(product, context, permissions=revoked, resolved=impossible)
    assert result.status == "withheld"
    assert result.requirements == ()


def test_partial_negative_evidence_cannot_support_a_negative_finding(product, context):
    definition = rule()
    other = engine.EvidenceCheck(
        key="additional_proof",
        kinds=frozenset({"independently_verified"}),
        expected=True,
    )
    definition = definition.model_copy(update={"checks": (*definition.checks, other)})
    result = evaluate(
        product, context, definition=definition, facts=(use(), fact(value=False))
    )
    assert result.requirements[0].state == "insufficient_evidence"
    assert result.requirements[0].missing_evidence == ("additional_proof",)


@pytest.mark.parametrize(
    "changed",
    [
        {"source_key": "other"},
        {"official_id": "other"},
        {"locator": "Other provision"},
        {"version_id": UUID(int=8)},
        {"parent_group_sha256": "b" * 64},
        {"reference_url": "https://example.test/private"},
        {"permission_revision": "changed"},
    ],
)
def test_exact_source_identity_required(product, context, changed):
    result = evaluate(
        product, context, resolved=lambda ref: ref.model_copy(update=changed)
    )
    assert result.status == "insufficient_evidence"
    assert result.requirements == ()
    assert "example.test" not in result.model_dump_json()


def test_metadata_controls_are_separate_and_conservative(product, context):
    extras = {"citation_metadata", "locator", "reference_url"}
    all_rights = grants(rule(), permissions=engine.REQUIRED_PERMISSIONS | extras)
    limited = (
        all_rights[0],
        all_rights[1].model_copy(
            update={"permissions": engine.REQUIRED_PERMISSIONS | {"citation_metadata"}}
        ),
    )
    metadata = (
        evaluate(product, context, permissions=limited).requirements[0].provenance
    )
    assert metadata.model_dump() == {
        "source_key": "fictional-development",
        "edition": "fictional-v1",
        "locator": None,
        "reference_url": None,
    }
    proven = (
        evaluate(product, context, permissions=all_rights).requirements[0].provenance
    )
    assert (proven.locator, proven.reference_url) == (
        source().locator,
        source().reference_url,
    )
    raw = evaluate(product, context, permissions=all_rights).model_dump_json()
    for secret in (
        "parent_group_sha256",
        "permission_revision",
        "version_id",
        "observed_at",
        "fictional-permission-v1",
        "overall_eligibility",
        "score_bp",
    ):
        assert secret not in raw


@pytest.mark.parametrize(
    "case", MATRIX["readiness_independence"], ids=lambda case: case["id"]
)
def test_readiness_scores_cannot_drive_findings(product, context, case):
    business = Business.model_validate_json(
        json.dumps(READINESS["business"] | case["business_changes"])
    )
    product = ProductDetail.model_validate(
        product.model_dump() | case["product_changes"]
    )
    assert (
        assess_readiness(business, product).readiness.measure.score_bp
        == case["score_bp"]
    )
    facts = (use(), fact()) if case["use_confirmed"] else ()
    assert (
        evaluate(product, context, facts=facts).requirements[0].state == case["finding"]
    )


def test_repeatable_order_and_hidden_rule_elision(product, context):
    first, second, denied = (
        rule("fictional_a"),
        rule("fictional_b"),
        rule("hidden_rule"),
    )
    snapshot = engine.EvidenceSnapshot(
        context=context, facts=(use(), fact()), grants=grants(first) + grants(second)
    )
    request = MarketRequest(jurisdiction="EU", as_of=NOW)

    def run(rules):
        registry = engine.RequirementRegistry(
            version=engine.POLICY_VERSION, rules=rules
        )
        return engine._evaluate(request, product, snapshot, registry, lambda ref: ref)

    result = run((second, denied, first))
    assert result.model_dump_json() == run((denied, first, second)).model_dump_json()
    assert [row.id for row in result.market.requirements] == [first.id, second.id]
    assert "hidden_rule" not in result.model_dump_json()


def test_registry_rejects_duplicate_ids_and_missing_permissions():
    definition = rule()
    with pytest.raises(ValidationError, match="Duplicate requirement"):
        engine.RequirementRegistry(
            version=engine.POLICY_VERSION, rules=(definition, definition)
        )
    for changes in (
        {"permissions": frozenset()},
        {"dependencies": (source(), source())},
        {"checks": ()},
        {"valid_until": BEFORE},
    ):
        with pytest.raises(ValidationError):
            engine.RequirementRule.model_validate(definition.model_dump() | changes)


@pytest.mark.parametrize("jurisdiction", ["USA", "eu", "UK", "ZZ", 1])
def test_strict_destination_contract(jurisdiction):
    with pytest.raises(ValidationError):
        MarketRequest(jurisdiction=jurisdiction, as_of=NOW)


def test_strict_shapes_reject_raw_suggestions_and_claim_fields(product, context):
    with pytest.raises(ValidationError):
        fact(evidence="none")
    with pytest.raises(ValidationError):
        fact(evidence="unconfirmed_ai")
    with pytest.raises(ValidationError):
        MarketRequest(jurisdiction="EU", as_of=NOW.replace(tzinfo=None))
    result = evaluate(product, context)
    with pytest.raises(ValidationError):
        MarketResult.model_validate(result.model_dump() | {"overall_eligibility": True})
    with pytest.raises(ValidationError):
        MarketResult.model_validate(result.model_dump() | {"status": "withheld"})
    with pytest.raises(ValidationError):
        MarketResult.model_validate(
            result.model_dump() | {"status": "insufficient_evidence"}
        )
    with pytest.raises(ValidationError):
        MarketResult.model_validate(result.model_dump() | {"jurisdiction": "GB"})
    with pytest.raises(ValidationError):
        MarketResult.model_validate(
            result.model_dump()
            | {
                "requirements": (
                    result.requirements[0].model_dump() | {"jurisdiction": "FR"},
                )
            }
        )
    with pytest.raises(ValidationError):
        RequirementResult.model_validate(
            result.requirements[0].model_dump() | {"quotation": "private"}
        )


def test_reuses_exact_phase10_locator_index_without_returning_text():
    candidate = CANDIDATES["eu-textiles"]
    version = PINS[candidate.key].version_id
    parent = Parent(
        version_id=version,
        chunk_id=UUID(int=4),
        document_id=UUID(int=5),
        edition=candidate.edition,
        title=candidate.title,
        section="Article 1",
        page_number=None,
        official_url=candidate.edition_url,
        language="en",
        jurisdiction="EU",
        issuing_authority=candidate.authority,
        attribution=candidate.attribution,
        text_content="Fictional verification canary",
    )
    # Models the post-verification index interface with controlled content.
    index = EvidenceIndex(
        {parent.identity: parent},
        {(candidate.key, "Article 1"): Provision((parent,), frozenset())},
    )
    expected = engine.SourceReference(
        source_key=candidate.source,
        official_id=candidate.official_id,
        edition=candidate.edition,
        version_id=version,
        locator="Article 1",
        permission_revision=candidate.permission_revision,
        parent_group_sha256=sha(
            f"{parent.chunk_id}:{sha(parent.text_content.encode())}".encode()
        ),
        reference_url=candidate.edition_url,
    )
    assert engine.verified_provision(index, expected) == expected
    assert "canary" not in engine.verified_provision(index, expected).model_dump_json()
    for change in (
        {"locator": "Article 2"},
        {"edition": "old-edition"},
        {"version_id": UUID(int=6)},
    ):
        assert (
            engine.verified_provision(index, expected.model_copy(update=change)) is None
        )
