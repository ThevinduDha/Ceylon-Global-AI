from typing import get_args

import pytest
from pydantic import ValidationError

from app.schemas.business import BusinessInput, Craft
from app.schemas.product import ProductInput

BUSINESS = {
    "name": "Fictional craft studio",
    "business_type": "small_business",
    "district_code": "galle",
    "business_stage": "selling",
    "primary_craft": "batik",
}


@pytest.mark.parametrize("craft", get_args(Craft))
def test_each_primary_craft_and_legacy_scalar_are_supported(craft):
    business = BusinessInput.model_validate({**BUSINESS, "primary_craft": craft})
    assert business.primary_crafts == [craft]
    assert business.primary_craft == craft


def test_multi_craft_normalizes_order_and_retains_other_description():
    business = BusinessInput.model_validate(
        {
            **BUSINESS,
            "primary_crafts": ["wood_carving", "other_craft", "batik"],
            "other_craft_detail": "  Fictional handmade paper  ",
        }
    )
    assert business.primary_crafts == ["batik", "other_craft", "wood_carving"]
    assert business.primary_craft == "batik"
    assert business.other_craft_detail == "Fictional handmade paper"


@pytest.mark.parametrize(
    "changes",
    [
        {"primary_crafts": []},
        {"primary_crafts": ["batik", "batik"]},
        {"primary_crafts": ["unknown"]},
        {"other_craft_detail": "Not selected"},
        {"primary_crafts": ["other_craft"], "other_craft_detail": "x" * 101},
        {"primary_crafts": ["other_craft"], "other_craft_detail": "\0"},
    ],
)
def test_invalid_multi_craft_inputs_are_rejected(changes):
    with pytest.raises(ValidationError):
        BusinessInput.model_validate({**BUSINESS, **changes})


def test_herbal_volume_and_selling_unit_round_trip():
    product = ProductInput.model_validate(
        {
            "name": "Fictional herbal oil",
            "category": "herbal_ayurvedic",
            "craft_type": "herbal_preparation",
            "materials": ["oil", "herb"],
            "production_technique": "herbal_preparation",
            "volume": "100",
            "volume_unit": "ml",
            "selling_unit": "bottle",
            "selling_price": "750",
            "currency": "LKR",
        }
    )
    assert product.volume == "100.00"
    assert product.materials == ["herb", "oil"]
    assert ProductInput.model_validate(product.model_dump()) == product


@pytest.mark.parametrize(
    "changes",
    [
        {"volume": "100"},
        {"volume_unit": "ml"},
        {"volume": "0", "volume_unit": "ml"},
        {"volume": "100", "volume_unit": "bucket"},
        {"selling_unit": "unknown"},
    ],
)
def test_volume_and_unit_boundary_validation(changes):
    with pytest.raises(ValidationError):
        ProductInput.model_validate(
            {
                "name": "Fictional product",
                "category": "other_handmade",
                "craft_type": "other_handmade",
                **changes,
            }
        )
