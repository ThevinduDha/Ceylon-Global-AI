from datetime import datetime
from typing import Annotated, Generic, Literal, TypeVar
from uuid import UUID

from pydantic import Field, StringConstraints, TypeAdapter, model_validator

from app.schemas.product import (
    Category,
    Colour,
    Craft,
    Identifier,
    Material,
    ProductDetail,
    ProductInput,
    Revision,
    StrictModel,
    Technique,
)

Locale = Literal["en", "si", "ta"]
Version = Annotated[
    str, StringConstraints(pattern=r"^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,99}$")
]
NoticeVersion = Annotated[
    str, StringConstraints(pattern=r"^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$")
]
ReviewRevision = Annotated[int, Field(ge=0, le=2_147_483_647)]
Colours = Annotated[list[Colour], Field(max_length=8)]
Materials = Annotated[list[Material], Field(max_length=5)]
# Generated text uses reviewed visual vocabulary. Arbitrary prose could embed
# prohibited claims inside an otherwise valid response object.
ProductType = Literal[
    "Scarf", "Garment", "Bag", "Cushion cover", "Table textile", "Fabric"
]
Pattern = Literal["Striped", "Floral", "Geometric", "Abstract", "Solid", "Checked"]
Design = Literal[
    "Contrasting border", "Repeating motif", "Fringed edge", "Visible folds"
]
Description = Literal[
    "The textile has a visible repeated pattern.",
    "The textile has a visible contrasting border.",
    "රෙදිපිළියේ නැවත නැවත දිස්වන රටාවක් ඇත.",
    "රෙදිපිළියේ වෙනස් පැහැයකින් යුත් දාරයක් ඇත.",
    "துணியில் மீண்டும் தோன்றும் வடிவம் உள்ளது.",
    "துணியில் மாறுபட்ட நிறத்திலான ஓரம் உள்ளது.",
]
DESCRIPTION_LOCALES = dict(
    zip(Description.__args__, ("en", "en", "si", "si", "ta", "ta"), strict=True)
)
ReviewField = Literal[
    "category",
    "product_type",
    "pattern",
    "colours",
    "design_characteristics",
    "visual_description",
    "craft_type",
    "production_technique",
    "materials",
]
REVIEW_VALUES = {
    "category": TypeAdapter(Category),
    "product_type": TypeAdapter(ProductType),
    "pattern": TypeAdapter(Pattern),
    "colours": TypeAdapter(Colours),
    "design_characteristics": TypeAdapter(Design),
    "visual_description": TypeAdapter(Description),
    "craft_type": TypeAdapter(Craft),
    "production_technique": TypeAdapter(Technique),
    "materials": TypeAdapter(Materials),
}


class AnalysisRequest(StrictModel):
    image_id: Identifier
    expected_revision: Revision
    locale: Locale
    processing_notice_version: NoticeVersion
    external_processing_accepted: bool


Value = TypeVar("Value")
Basis = TypeVar("Basis")


class Suggestion(StrictModel, Generic[Value, Basis]):
    value: Value | None
    basis: Basis
    reason_code: Literal["not_visible", "unclear_image", "insufficient_evidence"] | None

    @model_validator(mode="after")
    def evidence_state(self):
        if self.basis == "unknown":
            if self.value is not None or self.reason_code is None:
                raise ValueError("An unknown attribute requires a reason and no value.")
        elif self.value is None or self.reason_code is not None:
            raise ValueError("A suggestion requires a value and no unknown reason.")
        if isinstance(self.value, list):
            if not self.value:
                raise ValueError("An empty suggestion must be recorded as unknown.")
            self.value = ProductInput.distinct_codes(self.value)
        return self


Visual = Literal["visible", "tentative", "unknown"]
Tentative = Literal["tentative", "unknown"]


class ImageQuality(StrictModel):
    status: Literal["usable", "limited", "unusable"]
    flags: Annotated[
        list[Literal["blur", "low_light", "occlusion", "glare", "framing"]],
        Field(max_length=5),
    ]

    @model_validator(mode="after")
    def unique_flags(self):
        self.flags = ProductInput.distinct_codes(self.flags)
        return self


class Suggestions(StrictModel):
    category: Suggestion[Category, Visual]
    product_type: Suggestion[ProductType, Visual]
    pattern: Suggestion[Pattern, Visual]
    colours: Suggestion[Colours, Visual]
    design_characteristics: Suggestion[Design, Visual]
    visual_description: Suggestion[Description, Visual]
    craft_type: Suggestion[Craft, Tentative]
    production_technique: Suggestion[Technique, Tentative]
    materials: Suggestion[Materials, Tentative]
    image_quality: ImageQuality

    @model_validator(mode="after")
    def check_quality(self):
        if self.image_quality.status == "unusable" and any(
            getattr(self, name).value is not None for name in REVIEW_VALUES
        ):
            raise ValueError("An unusable image cannot support suggestions.")
        return self


class AcceptOrReject(StrictModel):
    action: Literal["accept", "reject"]


class Correct(StrictModel):
    action: Literal["correct"]
    value: str | list[str]


Decision = Annotated[AcceptOrReject | Correct, Field(discriminator="action")]


class ReviewRequest(StrictModel):
    expected_review_revision: ReviewRevision
    decisions: dict[ReviewField, Decision] = Field(max_length=len(REVIEW_VALUES))

    @model_validator(mode="after")
    def corrected_values(self):
        for name, decision in self.decisions.items():
            if isinstance(decision, Correct):
                value = REVIEW_VALUES[name].validate_python(decision.value, strict=True)
                decision.value = (
                    ProductInput.distinct_codes(value)
                    if isinstance(value, list)
                    else value
                )
        return self


class ConfirmRequest(StrictModel):
    expected_revision: Revision
    expected_review_revision: ReviewRevision


class ModelSummary(StrictModel):
    provider: Version
    model_id: Version
    model_revision: Version
    prompt_version: Version
    schema_version: Version
    preprocessing_version: Version


class AnalysisConfiguration(StrictModel):
    enabled: bool
    notice_version: NoticeVersion | None
    external: bool


FailureCode = Literal[
    "IMAGE_UNAVAILABLE",
    "IMAGE_INVALID",
    "ANALYSIS_TIMEOUT",
    "ANALYSIS_INTERRUPTED",
    "PROVIDER_RATE_LIMITED",
    "PROVIDER_UNAVAILABLE",
    "PROVIDER_REFUSED",
    "MODEL_OUTPUT_INVALID",
    "ANALYSIS_STALE",
]


class AnalysisFailure(StrictModel):
    code: FailureCode
    retryable: bool


class ConfirmedValue(StrictModel):
    basis: Literal["human_confirmed"] = "human_confirmed"
    source: Literal["suggestion", "user_provided"]
    value: str | list[str]


class Analysis(StrictModel):
    id: UUID
    product_id: UUID
    image_id: UUID
    base_revision: Revision
    locale: Locale
    description_locale: Locale | None
    state: Literal["running", "succeeded", "failed"]
    review_state: Literal["unavailable", "current", "confirmed", "stale"]
    stale_reason: (
        Literal[
            "product_archived", "image_not_ready", "product_changed", "model_changed"
        ]
        | None
    )
    review_revision: ReviewRevision
    created_at: datetime
    completed_at: datetime | None
    confirmed_at: datetime | None
    confirmed_revision: Revision | None
    model: ModelSummary
    suggestions: Suggestions | None = Field(exclude_if=lambda value: value is None)
    review_decisions: dict[ReviewField, Decision]
    confirmed_values: dict[ReviewField, ConfirmedValue] | None
    failure: AnalysisFailure | None
    allowed_actions: list[Literal["review", "confirm", "retry"]]


class AnalysisRecovery(StrictModel):
    latest_analysis: Analysis | None


class ConfirmedAnalysis(StrictModel):
    analysis: Analysis
    product: ProductDetail
