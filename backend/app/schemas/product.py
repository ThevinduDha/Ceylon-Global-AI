from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal
from unicodedata import category as unicode_category
from unicodedata import normalize
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

TextileCategory = Literal[
    "textile_fabric", "apparel", "accessory", "home_textile", "other_textile"
]
Category = Literal[
    TextileCategory,
    "woodcraft",
    "ceramics_pottery",
    "jewellery",
    "basketry",
    "coconut_shell_craft",
    "traditional_handicraft",
    "other_handmade",
    "brass_metalwork",
    "lacework",
    "mask_making",
    "spices",
    "tea",
    "herbal_ayurvedic",
    "reed_rattan_bamboo",
]
TextileCraft = Literal["batik", "handloom", "other_handmade_textile"]
Craft = Literal[
    TextileCraft,
    "wood_carving",
    "pottery",
    "ceramics",
    "jewellery_making",
    "basket_weaving",
    "coconut_shell_crafting",
    "traditional_handicraft",
    "other_handmade",
    "metalworking",
    "lace_making",
    "mask_making",
    "spice_processing",
    "tea_processing",
    "herbal_preparation",
    "reed_weaving",
]
Material = Literal[
    "cotton",
    "silk",
    "linen",
    "rayon",
    "wool",
    "synthetic_fibre",
    "other",
    "wood",
    "clay",
    "brass",
    "copper",
    "steel",
    "silver",
    "gold",
    "gemstone",
    "beads",
    "reed",
    "rattan",
    "bamboo",
    "cane",
    "palm_leaf",
    "spice",
    "tea_leaf",
    "herb",
    "oil",
]
Colour = Literal[
    "black",
    "white",
    "grey",
    "brown",
    "red",
    "orange",
    "yellow",
    "green",
    "blue",
    "purple",
    "pink",
    "beige",
    "multicolour",
    "other",
]
Technique = Literal[
    "wax_resist",
    "hand_weaving",
    "hand_dyeing",
    "block_printing",
    "embroidery",
    "other",
    "wood_carving",
    "hand_building",
    "kiln_firing",
    "metal_casting",
    "metal_forming",
    "lace_making",
    "mask_carving",
    "basket_weaving",
    "jewellery_setting",
    "spice_drying",
    "spice_grinding",
    "tea_processing",
    "herbal_preparation",
    "reed_weaving",
]
SellingUnit = Literal[
    "piece", "pair", "set", "metre", "pack", "bottle", "gram", "kilogram"
]
Status = Literal["draft", "active", "archived"]
Revision = Annotated[int, Field(ge=1, le=2_147_483_647)]
DecimalText = Annotated[
    str,
    StringConstraints(pattern=r"^(0|[1-9][0-9]{0,8})(\.[0-9]{1,2})?$", max_length=12),
]
Identifier = Annotated[
    str, StringConstraints(pattern=r"^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$")
]
AMOUNTS = ("selling_price", "production_cost")
MEASUREMENTS = ("length", "width", "height", "weight", "volume")
DECIMALS = MEASUREMENTS + AMOUNTS


def canonical_text(
    value: str | None, maximum: int, *, multiline: bool = False
) -> str | None:
    if value is None:
        return None
    value = normalize("NFC", value.replace("\r\n", "\n").replace("\r", "\n"))
    if any(
        (unicode_category(char) in ("Cc", "Cs") and not (multiline and char in "\n\t"))
        or (not multiline and char in "\u2028\u2029")
        for char in value
    ):
        raise ValueError("Unsupported text characters.")
    value = value.strip()
    if len(value) > maximum:
        raise ValueError("Text exceeds the permitted length.")
    return value or None


def canonical_id(value: str, *, version: int | None = None) -> UUID:
    parsed = UUID(value)
    if (
        str(parsed) != value
        or not parsed.int
        or (version is not None and parsed.version != version)
    ):
        raise ValueError("Invalid identifier.")
    return parsed


class StrictModel(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid", hide_input_in_errors=True)


class ProductInput(StrictModel):
    name: str
    category: Category
    craft_type: Craft
    description: str | None = None
    materials: list[Material] = Field(default_factory=list, max_length=5)
    colours: list[Colour] = Field(default_factory=list, max_length=8)
    production_technique: Technique | None = None
    length: DecimalText | None = None
    width: DecimalText | None = None
    height: DecimalText | None = None
    dimension_unit: Literal["cm", "in"] | None = None
    weight: DecimalText | None = None
    weight_unit: Literal["g", "kg"] | None = None
    volume: DecimalText | None = None
    volume_unit: Literal["ml", "l"] | None = None
    selling_unit: SellingUnit | None = None
    selling_price: DecimalText | None = None
    production_cost: DecimalText | None = None
    currency: Literal["LKR", "USD"] | None = None
    minimum_order_quantity: int | None = Field(default=None, ge=1, le=100_000)
    availability: Literal["in_stock", "made_to_order", "unavailable"] | None = None
    lead_time_days: int | None = Field(default=None, ge=0, le=365)

    @field_validator("name")
    @classmethod
    def name_text(cls, value: str) -> str:
        if name := canonical_text(value, 120):
            return name
        raise ValueError("Enter a product name.")

    @field_validator("description")
    @classmethod
    def description_text(cls, value: str | None) -> str | None:
        return canonical_text(value, 2000, multiline=True)

    @field_validator("materials", "colours")
    @classmethod
    def distinct_codes(cls, values: list[str]) -> list[str]:
        if len(values) != len(set(values)):
            raise ValueError("Choose each code only once.")
        return sorted(values)

    @field_validator(*DECIMALS)
    @classmethod
    def normalize_decimal(cls, value: str | None) -> str | None:
        return None if value is None else format(Decimal(value), ".2f")

    @model_validator(mode="after")
    def units_and_ranges(self) -> "ProductInput":
        groups = (
            ("dimension_unit", MEASUREMENTS[:3]),
            ("weight_unit", ("weight",)),
            ("volume_unit", ("volume",)),
            ("currency", AMOUNTS),
        )
        for unit, fields in groups:
            present = any(getattr(self, key) is not None for key in fields)
            if present != (getattr(self, unit) is not None):
                raise ValueError(
                    "Supply a unit or currency exactly when its values are supplied."
                )
        for field in MEASUREMENTS:
            value = getattr(self, field)
            if value is not None and not Decimal("0.01") <= Decimal(value) <= Decimal(
                100000
            ):
                raise ValueError("Measurement is outside the supported range.")
        return self


class ReplaceProduct(StrictModel):
    product: ProductInput
    expected_revision: Revision


class StatusChange(StrictModel):
    status: Status
    expected_revision: Revision


class ImageChoice(StrictModel):
    image_id: Identifier
    alt_text: str | None

    @field_validator("image_id")
    @classmethod
    def image_identifier(cls, value: str) -> str:
        canonical_id(value)
        return value

    @field_validator("alt_text")
    @classmethod
    def alt(cls, value: str | None) -> str | None:
        return canonical_text(value, 160)


class ImageOrder(StrictModel):
    images: list[ImageChoice] = Field(max_length=6)
    expected_revision: Revision


class ProductImage(BaseModel):
    id: UUID
    position: int
    width: int
    height: int
    byte_size: int
    content_type: Literal["image/webp"]
    alt_text: str | None
    created_at: datetime


class ProductSummary(BaseModel):
    id: UUID
    name: str
    category: Category
    craft_type: Craft
    status: Status
    revision: Revision
    created_at: datetime
    updated_at: datetime
    primary_image: ProductImage | None


class ProductDetail(ProductSummary, ProductInput):
    images: list[ProductImage]


class ProductPage(BaseModel):
    items: list[ProductSummary]
    next_cursor: str | None


class ProductMutation(BaseModel):
    product: ProductDetail
    portfolio_unpublished: bool = False


class ImageMutation(ProductMutation):
    image_id: UUID


class ProductQuery(StrictModel):
    limit: int = Field(default=20, ge=1, le=50)
    cursor: str | None = Field(default=None, max_length=1024)
    q: str | None = None
    status: Literal["current", "draft", "active", "archived", "all"] = "current"
    category: Category | None = None
    craft_type: Craft | None = None
    sort: Literal["recently_updated", "newest", "oldest"] = "recently_updated"

    @field_validator("q")
    @classmethod
    def search_text(cls, value: str | None) -> str | None:
        return canonical_text(value, 100)
