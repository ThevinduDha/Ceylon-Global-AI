from pathlib import Path
from typing import get_args
from uuid import UUID

import pytest
from pydantic import ValidationError

from app.modules import export_consultant, export_readiness
from app.modules.portfolio_description import CATEGORY, CRAFT, permitted_wording
from app.modules.products.analysis import require_textile_scope
from app.modules.products.local_vision import CATEGORY as VISION_CATEGORIES
from app.modules.products.service import ProductError
from app.schemas.portfolio import PortfolioDescriptionRequest, PublicImage, PublicItem
from app.schemas.product import (
    Category,
    Craft,
    ProductInput,
    ProductQuery,
    ReplaceProduct,
)
from app.schemas.product_ai import ReviewRequest

CRAFT_CASES = (
    ("woodcraft", "wood_carving"),
    ("ceramics_pottery", "pottery"),
    ("ceramics_pottery", "ceramics"),
    ("jewellery", "jewellery_making"),
    ("basketry", "basket_weaving"),
    ("coconut_shell_craft", "coconut_shell_crafting"),
    ("traditional_handicraft", "traditional_handicraft"),
    ("other_handmade", "other_handmade"),
    ("brass_metalwork", "metalworking"),
    ("lacework", "lace_making"),
    ("mask_making", "mask_making"),
    ("spices", "spice_processing"),
    ("tea", "tea_processing"),
    ("herbal_ayurvedic", "herbal_preparation"),
    ("reed_rattan_bamboo", "reed_weaving"),
)


@pytest.mark.parametrize(("category", "craft"), CRAFT_CASES)
def test_non_textile_product_roundtrips_through_edit_filter_showcase_and_review(
    category, craft
):
    product = ProductInput(
        name="Fictional handicraft", category=category, craft_type=craft
    )
    assert ReplaceProduct(product=product, expected_revision=1).product == product
    assert ProductQuery(category=category, craft_type=craft).category == category
    public = PublicItem(
        name=product.name,
        description=None,
        category=category,
        craft_type=craft,
        image=PublicImage(asset_id=UUID(int=1), width=480, height=320, alt_text=None),
    )
    assert public.craft_type == craft
    review = ReviewRequest(
        expected_review_revision=0,
        decisions={
            "category": {"action": "correct", "value": category},
            "craft_type": {"action": "correct", "value": craft},
        },
    )
    assert review.decisions["category"].value == category
    with pytest.raises(ProductError) as denied:
        require_textile_scope(product.model_dump())
    assert (denied.value.status, denied.value.error[0]) == (
        422,
        "ANALYSIS_OUTSIDE_PILOT",
    )
    assert category not in export_readiness.PILOT_CATEGORIES
    assert craft not in export_readiness.PILOT_CRAFTS


@pytest.mark.parametrize("language", ("en", "si", "ta"))
def test_every_catalogue_code_has_grounded_portfolio_wording(language):
    assert set(CATEGORY) == set(get_args(Category))
    assert set(CRAFT) == set(get_args(Craft))
    for category, craft in CRAFT_CASES:
        request = PortfolioDescriptionRequest(
            language=language, category=category, craft=craft, confirmed=True
        )
        for text in permitted_wording(request):
            assert CATEGORY[category][language] in text
            assert CRAFT[craft][language] in text
            assert 1 <= len(text) <= 480


@pytest.mark.parametrize(
    "category",
    ("textile_fabric", "apparel", "accessory", "home_textile", "other_textile"),
)
@pytest.mark.parametrize("craft", ("batik", "handloom", "other_handmade_textile"))
def test_original_textile_inputs_and_automatic_scope_remain_supported(category, craft):
    product = ProductInput(
        name="Fictional textile", category=category, craft_type=craft
    )
    require_textile_scope(product.model_dump())


@pytest.mark.parametrize("field", ("category", "craft_type"))
def test_unknown_codes_remain_invalid(field):
    values = {
        "name": "Fictional product",
        "category": "woodcraft",
        "craft_type": "wood_carving",
    }
    values[field] = "unreviewed-code"
    with pytest.raises(ValidationError):
        ProductInput(**values)


def test_forward_constraint_codes_match_the_api_without_dml_or_policy_changes():
    migration = (
        Path(__file__).resolve().parents[2]
        / "supabase/migrations/20261230100000_expand_product_craft_taxonomy.sql"
    )
    source = migration.read_text(encoding="utf-8")
    import re

    for column, codes in (
        ("category", get_args(Category)),
        ("craft_type", get_args(Craft)),
    ):
        check = re.search(rf"CHECK \({column} IN \((.*?)\)\)", source, re.DOTALL)
        assert check is not None
        assert set(re.findall(r"'([^']+)'", check.group(1))) <= set(codes)
    assert source.count("VALIDATE CONSTRAINT") == 2
    assert not re.search(r"\b(UPDATE|DELETE|INSERT|GRANT|REVOKE|POLICY)\b", source)


def test_fixed_image_protocol_and_consultant_keep_the_original_textile_vocabulary():
    expected = {
        "textile_fabric",
        "apparel",
        "accessory",
        "home_textile",
        "other_textile",
    }
    assert set(VISION_CATEGORIES) == set("ABCDE")
    assert set(VISION_CATEGORIES.values()) == expected
    assert export_consultant.TEXTILE_CATEGORIES == expected


def test_multi_craft_forward_migration_matches_current_product_codes():
    import re

    source = (
        Path(__file__).resolve().parents[2]
        / "supabase/migrations/20261231120000_add_multi_craft_product_forms.sql"
    ).read_text(encoding="utf-8")
    for column, codes in [
        ("category", get_args(Category)),
        ("craft_type", get_args(Craft)),
    ]:
        check = re.search(
            rf"CHECK \({column} = ANY\(ARRAY\[(.*?)\]\)\)", source, re.DOTALL
        )
        assert check is not None
        assert set(re.findall(r"'([^']+)'", check.group(1))) == set(codes)
    assert "DROP TABLE" not in source and "DELETE FROM" not in source
