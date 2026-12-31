import json
from dataclasses import replace
from itertools import product as combinations
from pathlib import Path
from typing import get_args
from uuid import UUID

import pytest
from pydantic import ValidationError

from app.modules import export_readiness as engine
from app.schemas.business import Business
from app.schemas.export_readiness import CriterionId, CriterionResult, Dimension
from app.schemas.product import ProductDetail
from app.schemas.product_ai import REVIEW_VALUES, Analysis, ConfirmedValue, Suggestions

FIXTURE = json.loads(
    Path(__file__)
    .with_name("fixtures")
    .joinpath("export_readiness_development_v1.json")
    .read_bytes()
)


@pytest.fixture
def business():
    return Business.model_validate_json(json.dumps(FIXTURE["business"]))


@pytest.fixture
def product():
    return ProductDetail.model_validate_json(json.dumps(FIXTURE["product"]))


def assessment_row(result, id):
    return next(row for row in result.readiness.criteria if row.id == id)


def measure_row(measure):
    return [
        measure.applicable_weight,
        measure.met_weight,
        measure.resolved_weight,
        measure.status,
        measure.score_bp,
        measure.coverage_bp,
    ]


def analysis(product, *, materials=None, technique=None, stale=False, revision=None):
    values = {}
    if materials is not None:
        values["materials"] = ConfirmedValue(source="user_provided", value=materials)
    if technique is not None:
        values["production_technique"] = ConfirmedValue(
            source="suggestion", value=technique
        )
    return Analysis(
        id=UUID(int=9),
        product_id=product.id,
        image_id=UUID(int=10),
        base_revision=product.revision - 1,
        locale="en",
        description_locale=None,
        state="succeeded",
        review_state="stale" if stale else ("confirmed" if values else "current"),
        stale_reason="image_not_ready" if stale else None,
        review_revision=1,
        created_at=product.created_at,
        completed_at=product.updated_at,
        confirmed_at=product.updated_at if values else None,
        confirmed_revision=(revision if revision is not None else product.revision)
        if values
        else None,
        model=dict.fromkeys(
            (
                "provider",
                "model_id",
                "model_revision",
                "prompt_version",
                "schema_version",
                "preprocessing_version",
            ),
            "fictional-v1",
        ),
        suggestions=None,
        review_decisions={},
        confirmed_values=values or None,
        failure=None,
        allowed_actions=[],
    )


@pytest.mark.parametrize("case", FIXTURE["cases"], ids=lambda case: case["id"])
def test_approved_worked_cases(business, product, case):
    product = product.model_copy(update=case["product_changes"])
    records = (
        (analysis(product, materials=case["confirmed_materials"]),)
        if "confirmed_materials" in case
        else ()
    )
    result = engine.assess_readiness(business, product, analyses=records)
    assert FIXTURE["version"] == "export-readiness-development-v1"
    assert result.policy_version == FIXTURE["methodology"]
    assert result.readiness.status == case["measure"][3]
    assert measure_row(result.readiness.measure) == case["measure"]
    assert [
        [row.id, row.dimension, row.weight, row.state]
        for row in result.readiness.criteria
    ] == [
        [id, dimension, weight, case["changed_states"].get(id, state)]
        for id, dimension, weight, state in FIXTURE["registry"]
    ]


@pytest.mark.parametrize(
    ("label", "expected"),
    FIXTURE["arithmetic"],
    ids=[row[0] for row in FIXTURE["arithmetic"]],
)
def test_fictional_arithmetic_boundaries(label, expected):
    assert measure_row(engine._measure_weights(*expected[:3])) == expected, label


@pytest.mark.parametrize(
    ("field", "value", "id", "state"),
    [
        ("description", "  ", "PRD_DESCRIPTION", "unknown"),
        ("materials", ["cotton", "other"], "PRD_MATERIAL", "unknown"),
        ("production_technique", None, "PRD_TECHNIQUE", "unknown"),
        ("production_technique", "other", "PRD_TECHNIQUE", "unknown"),
        ("status", "draft", "PRD_ACTIVE", "not_met"),
        ("availability", None, "FUL_OFFER", "unknown"),
        ("availability", "unavailable", "FUL_OFFER", "not_met"),
        ("availability", None, "FUL_MAKE_TIME", "unknown"),
        ("availability", "unavailable", "FUL_MAKE_TIME", "unknown"),
        ("lead_time_days", None, "FUL_MAKE_TIME", "unknown"),
        ("lead_time_days", 0, "FUL_MAKE_TIME", "met"),
        ("minimum_order_quantity", None, "FUL_MOQ", "unknown"),
        ("selling_price", None, "FIN_PRICE", "unknown"),
        ("selling_price", "0.00", "FIN_PRICE", "not_met"),
        ("production_cost", None, "FIN_COST", "unknown"),
        ("production_cost", "0.00", "FIN_COST", "not_met"),
        ("production_cost", "0.00", "FIN_COST_COVER", "unknown"),
        ("production_cost", "2400.00", "FIN_COST_COVER", "met"),
        ("production_cost", "2400.01", "FIN_COST_COVER", "not_met"),
        ("width", None, "DOC_ITEM_MEASURES", "unknown"),
    ],
)
def test_product_criterion_variants(business, product, field, value, id, state):
    result = engine.assess_readiness(
        business, product.model_copy(update={field: value})
    )
    row = assessment_row(result, id)
    assert row.state == state
    if id == "FUL_MAKE_TIME" and field == "availability":
        assert row.applicability == "unknown"
        assert result.readiness.measure.applicable_weight == 100


@pytest.mark.parametrize(
    ("field", "value", "id", "state"),
    [
        ("sales_channels", [], "BUS_CHANNEL", "unknown"),
        ("business_stage", "starting", "BUS_STAGE", "not_met"),
        ("business_stage", "growing", "BUS_STAGE", "met"),
        ("market_experience", None, "MKT_EXPERIENCE", "unknown"),
        ("market_experience", "none", "MKT_EXPERIENCE", "met"),
        ("objectives", [], "MKT_INTENT", "unknown"),
        ("objectives", ["improve_pricing"], "MKT_INTENT", "not_met"),
        ("objectives", ["understand_export_requirements"], "MKT_INTENT", "met"),
    ],
)
def test_business_criterion_variants(business, product, field, value, id, state):
    result = engine.assess_readiness(
        business.model_copy(update={field: value}), product
    )
    assert assessment_row(result, id).state == state


def test_context_registry_provenance_and_wire_shape(business, product):
    confirmed = analysis(product, materials=["cotton"], technique="wax_resist")
    result = engine.assess_readiness(business, product, analyses=(confirmed,))
    assert result.product_id == product.id
    assert result.business_revision == business.revision
    assert result.product_revision == product.revision
    assert result.assessment_id == f"export-readiness-v1:{product.id}:3:5"
    assert [row.id for row in result.readiness.criteria] == list(get_args(CriterionId))
    assert [row.id for row in result.readiness.dimensions] == list(get_args(Dimension))
    assert [measure_row(row.measure) for row in result.readiness.dimensions] == [
        [20, 20, 20, "scored", 10000, 10000],
        [25, 25, 25, "scored", 10000, 10000],
        [20, 20, 20, "scored", 10000, 10000],
        [15, 15, 15, "scored", 10000, 10000],
        [10, 10, 10, "scored", 10000, 10000],
        [10, 4, 4, "withheld", None, 4000],
    ]
    assert assessment_row(result, "BUS_PROFILE").evidence == "system_verified"
    assert assessment_row(result, "PRD_ACTIVE").evidence == "system_verified"
    assert assessment_row(result, "BUS_STAGE").evidence == "owner_reported"
    for id in ("PRD_MATERIAL", "PRD_TECHNIQUE"):
        assert assessment_row(result, id).evidence == "owner_confirmed"
    for id in ("DOC_PACK_PLAN", "DOC_INVENTORY"):
        row = assessment_row(result, id)
        assert row.evidence == "none"
        assert row.reasons == ("FIELD_NOT_COLLECTED",)
        assert row.message_key == f"export_readiness.criteria.{id}.unknown"
        assert (
            row.recommendation_message_key
            == f"export_readiness.recommendations.{id}.unknown"
        )
    assert set(result.readiness.model_dump()) == {
        "status",
        "measure",
        "dimensions",
        "criteria",
    }
    raw = result.model_dump_json()
    for value in (
        str(business.id),
        str(confirmed.id),
        product.name,
        business.name,
        "eligibility",
    ):
        assert value not in raw


@pytest.mark.parametrize("stale_reason", ["image", "revision"])
def test_stale_confirmation_cannot_replace_a_catalogue_value(
    business, product, stale_reason
):
    obsolete = analysis(
        product,
        materials=["silk"],
        stale=stale_reason == "image",
        revision=product.revision - 1 if stale_reason == "revision" else None,
    )
    result = engine.assess_readiness(business, product, analyses=(obsolete,))
    assert assessment_row(result, "PRD_MATERIAL").state == "met"
    assert assessment_row(result, "PRD_MATERIAL").evidence == "owner_reported"
    missing = product.model_copy(update={"materials": []})
    result = engine.assess_readiness(business, missing, analyses=(obsolete,))
    assert assessment_row(result, "PRD_MATERIAL").state == "stale"
    assert result.readiness.measure.applicable_weight == 100
    assert result.readiness.measure.resolved_weight == 86


def test_unconfirmed_suggestions_do_not_improve_the_score(business, product):
    product = product.model_copy(update={"materials": [], "production_technique": None})
    unknown = {"value": None, "basis": "unknown", "reason_code": "not_visible"}
    suggestions = Suggestions.model_validate(
        {
            **dict.fromkeys(REVIEW_VALUES, unknown),
            "materials": {"value": ["silk"], "basis": "tentative", "reason_code": None},
            "production_technique": {
                "value": "hand_dyeing",
                "basis": "tentative",
                "reason_code": None,
            },
            "image_quality": {"status": "usable", "flags": []},
        }
    )
    pending = analysis(product).model_copy(update={"suggestions": suggestions})
    empty = engine.assess_readiness(business, product)
    assert engine.assess_readiness(business, product, analyses=(pending,)) == empty
    assert assessment_row(empty, "PRD_MATERIAL").state == "unknown"
    assert assessment_row(empty, "PRD_TECHNIQUE").state == "unknown"


def test_analysis_only_values_cannot_supply_missing_catalogue_facts(business, product):
    product = product.model_copy(update={"materials": [], "production_technique": None})
    review = analysis(product, materials=["cotton"], technique="wax_resist")
    assert engine.assess_readiness(
        business, product, analyses=(review,)
    ) == engine.assess_readiness(business, product)


def test_malformed_current_confirmation_is_rejected_without_raw_values(
    business, product
):
    review = analysis(product, materials=["invalid-fictional-material"])
    with pytest.raises(ValueError, match=r"^Invalid confirmed readiness attribute\.$"):
        engine.assess_readiness(business, product, analyses=(review,))


def test_assessment_is_repeatable_and_independent_of_analysis_order(business, product):
    first = analysis(product, materials=["cotton"])
    second = analysis(product, materials=["silk"])
    result = engine.assess_readiness(business, product, analyses=(first, second))
    assert (
        result.model_dump_json()
        == engine.assess_readiness(
            business, product, analyses=(second, first)
        ).model_dump_json()
    )
    assert assessment_row(result, "PRD_MATERIAL").state == "conflicting"
    assert (
        assessment_row(engine.assess_readiness(business, product), "PRD_MATERIAL").state
        == "met"
    )


@pytest.mark.parametrize(
    "override",
    [
        {"status": "archived"},
        {"category": "woodcraft", "craft_type": "wood_carving"},
        {"category": "accessory", "craft_type": "jewellery_making"},
    ],
)
def test_unsupported_product_scope(business, product, override):
    result = engine.assess_readiness(business, product.model_copy(update=override))
    assert result.readiness.model_dump() == {
        "status": "outside_supported_scope",
        "measure": None,
        "dimensions": (),
        "criteria": (),
    }


@pytest.mark.parametrize(
    "changes",
    [
        {"selling_price": "NaN"},
        {"production_cost": "Infinity"},
        {"weight": "0.00"},
        {"currency": None},
        {"lead_time_days": -1},
        {"minimum_order_quantity": 0},
        {"revision": False},
        {"id": UUID(int=0)},
        {"category": "ceramics"},
    ],
)
def test_invalid_owner_input_is_rejected(business, product, changes):
    with pytest.raises(ValidationError):
        engine.assess_readiness(business, product.model_copy(update=changes))


def test_wrong_product_analysis_and_incomplete_business_rejected(business, product):
    with pytest.raises(ValueError, match="selected product"):
        engine.assess_readiness(
            business,
            product,
            analyses=(
                analysis(product).model_copy(update={"product_id": UUID(int=3)}),
            ),
        )
    with pytest.raises(ValidationError):
        engine.assess_readiness(
            business.model_copy(update={"onboarding_completed_at": None}), product
        )


def test_invalid_non_applicability_is_rejected(business, product):
    result = engine.assess_readiness(business, product)
    offer = assessment_row(result, "FUL_OFFER").model_dump()
    with pytest.raises(ValidationError, match="non-applicable"):
        CriterionResult(
            **{
                **offer,
                "state": "not_applicable",
                "reasons": ("SCOPE_CONFIRMED_NOT_APPLICABLE",),
            }
        )
    making = assessment_row(result, "FUL_MAKE_TIME").model_dump()
    with pytest.raises(ValidationError, match="non-applicable"):
        CriterionResult(**{**making, "state": "not_applicable"})


@pytest.mark.parametrize("weight", [0, -1, 101, True, 0.5, 7])
def test_invalid_criterion_weights(weight):
    invalid = (replace(engine._CRITERIA[0], weight=weight), *engine._CRITERIA[1:])
    with pytest.raises(ValueError, match="weights"):
        engine._validate_policy(invalid)


@pytest.mark.parametrize(
    "weights", [(101, 0, 0), (0, 1, 0), (100, 73, 61), (True, 0, 0), (1, 0, 0.5)]
)
def test_invalid_aggregate_weights(weights):
    with pytest.raises(ValueError, match="weight totals"):
        engine._measure_weights(*weights)


@pytest.mark.parametrize(("id", "weight"), [("PRD_ACTIVE", 8), ("FIN_COST_COVER", 3)])
def test_satisfied_to_unsatisfied_cannot_raise_readiness(business, product, id, weight):
    start = engine.assess_readiness(business, product)
    changes = {"status": "draft"} if id == "PRD_ACTIVE" else {"selling_price": "1.00"}
    lower = engine.assess_readiness(business, product.model_copy(update=changes))
    assert assessment_row(lower, id).state == "not_met"
    assert (
        lower.readiness.measure.score_bp
        == start.readiness.measure.score_bp - weight * 100
    )
    assert lower.readiness.measure.coverage_bp == start.readiness.measure.coverage_bp
    assert (
        lower.readiness.measure.applicable_weight
        == start.readiness.measure.applicable_weight
    )


def test_missing_data_never_shrinks_denominator(business, product):
    for description, materials in combinations(
        (None, product.description), ([], product.materials)
    ):
        result = engine.assess_readiness(
            business,
            product.model_copy(
                update={"description": description, "materials": materials}
            ),
        )
        assert result.readiness.measure.applicable_weight == 100
        assert result.readiness.measure.score_bp <= 9400
