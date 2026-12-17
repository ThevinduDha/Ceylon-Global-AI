"""Typed payloads for the Phase 07 evidence schema."""

from datetime import date
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic import (
    AwareDatetime,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    StringConstraints,
    model_validator,
)

Identifier = Annotated[
    str, StringConstraints(pattern=r"^[A-Za-z0-9][A-Za-z0-9_.:|/-]{0,199}$")
]
Label = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)
]
Digest = Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{64}$")]
WebUrl = Annotated[str, StringConstraints(pattern=r"^https://[^/@?#\s]+(/[^?#\s]*)?$")]
Currency = Annotated[str, StringConstraints(pattern=r"^[A-Z]{3}$")]
Language = Annotated[
    str, StringConstraints(pattern=r"^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$")
]
Country = Annotated[str, StringConstraints(pattern=r"^[A-Z]{2}$")]
Economy = Annotated[str, StringConstraints(pattern=r"^[A-Z0-9]{2,3}$")]
Counter = Annotated[int, Field(ge=0, le=2_147_483_647)]
PositiveInt = Annotated[int, Field(gt=0, le=2_147_483_647)]
JsonObject = dict[str, object]
FieldState = Literal["observed", "derived", "unknown", "missing", "not_applicable"]
RunStatus = Literal["running", "succeeded", "partial", "failed"]
ReviewStatus = Literal["verified", "pending", "restricted"]
TRADE_MAX_SCALE = 18


def exact_decimal_input(value: object) -> object:
    if isinstance(value, bool) or not isinstance(value, (Decimal, int, str)):
        raise ValueError("Use an exact decimal string, Decimal or integer")  # noqa: TRY004
    return value


def check_money_scale(value: Decimal) -> Decimal:
    if value.as_tuple().exponent < -8:
        raise ValueError("Monetary scale must be at most eight decimal places")
    return value


def check_trade_scale(value: Decimal) -> Decimal:
    if value.as_tuple().exponent < -TRADE_MAX_SCALE:
        raise ValueError(
            f"Trade value scale must be at most {TRADE_MAX_SCALE} decimal places"
        )
    return value


Money = Annotated[
    Decimal,
    Field(ge=0, le=Decimal(999999999999999), allow_inf_nan=False),
    BeforeValidator(exact_decimal_input),
]
TradeValue = Annotated[
    Decimal,
    Field(
        ge=Decimal(-999999999999999999),
        le=Decimal(999999999999999999),
        allow_inf_nan=False,
    ),
    BeforeValidator(exact_decimal_input),
]


class EvidenceRecord(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)

    id: UUID


class DataSource(EvidenceRecord):
    code: Identifier
    name: Label
    kind: Literal["marketplace", "trade", "knowledge", "synthetic"]
    official_url: WebUrl | None = None
    authorization_status: ReviewStatus
    authorization_reference: WebUrl | None = None
    permission_revision: Identifier
    reviewed_on: date
    active: bool = False
    can_collect: bool = False
    can_retain: bool = False
    can_analyze: bool = False
    can_process_images: bool = False
    can_embed: bool = False
    permission_expires_at: AwareDatetime | None = None
    retention_rule: Label
    attribution: Label
    permitted_scope: JsonObject = Field(default_factory=dict)

    @model_validator(mode="after")
    def verify_authorization(self) -> "DataSource":
        if (self.kind == "synthetic") != (self.official_url is None):
            raise ValueError("Only synthetic sources omit the official URL")
        if self.authorization_status == "verified":
            if self.kind != "synthetic" and self.authorization_reference is None:
                raise ValueError("Verified external sources require a rights reference")
        elif any(
            (
                self.active,
                self.can_collect,
                self.can_retain,
                self.can_analyze,
                self.can_process_images,
                self.can_embed,
            )
        ):
            raise ValueError("Pending and restricted sources cannot grant permissions")
        return self


class SourcedRecord(EvidenceRecord):
    source_id: UUID
    is_synthetic: bool


class IngestionRun(SourcedRecord):
    run_type: Literal["inspection", "market", "trade", "knowledge", "validation"]
    snapshot_key: Identifier
    pipeline_version: Identifier
    artifact_sha256: Digest | None = None
    checkpoint: Identifier | None = None
    started_at: AwareDatetime
    completed_at: AwareDatetime | None = None
    status: RunStatus = "running"
    accepted_count: Counter = 0
    rejected_count: Counter = 0
    quarantined_count: Counter = 0
    warning_count: Counter = 0
    failure_code: (
        Literal[
            "authorization",
            "timeout",
            "rate_limit",
            "transport",
            "validation",
            "storage",
            "internal",
        ]
        | None
    ) = None

    @model_validator(mode="after")
    def verify_lifecycle(self) -> "IngestionRun":
        if (self.status == "running") != (self.completed_at is None):
            raise ValueError("Only terminal runs require completion time")
        if self.completed_at is not None and self.completed_at < self.started_at:
            raise ValueError("Completion cannot precede start")
        if (self.status in ("partial", "failed")) != (self.failure_code is not None):
            raise ValueError("Partial and failed runs require a sanitized failure code")
        return self


class MarketListing(SourcedRecord):
    market: Identifier
    external_id: Identifier
    source_url: WebUrl | None = None

    @model_validator(mode="after")
    def verify_link(self) -> "MarketListing":
        if self.is_synthetic != (self.source_url is None):
            raise ValueError("Synthetic listings omit marketplace links")
        return self


class RecordedEvidence(SourcedRecord):
    run_id: UUID
    content_sha256: Digest
    permission_revision: Identifier


class MarketObservation(RecordedEvidence):
    listing_id: UUID
    observation_key: Identifier
    title: Label
    language: Language | None = None
    description: (
        Annotated[str, StringConstraints(min_length=1, max_length=10000)] | None
    ) = None
    source_category: Label | None = None
    category: (
        Literal[
            "textile_fabric", "apparel", "accessory", "home_textile", "other_textile"
        ]
        | None
    ) = None
    product_type: Label | None = None
    craft_technique: Label | None = None
    materials: list[str] | None = None
    colours: list[str] | None = None
    pattern: Label | None = None
    dimensions: JsonObject | None = None
    listing_condition: Label | None = None
    seller_country: Country | None = None
    asking_price: Money | None = None
    currency: Currency | None = None
    offer_kind: Literal["fixed", "range", "auction", "quote"] | None = None
    offer_basis: Label | None = None
    shipping_price: Money | None = None
    shipping_currency: Currency | None = None
    shipping_destination: Identifier | None = None
    tax_included: bool | None = None
    availability: Label | None = None
    observed_at: AwareDatetime
    source_updated_at: AwareDatetime | None = None
    quality_status: Literal["accepted", "warning"]
    source_values: JsonObject = Field(default_factory=dict)
    field_states: dict[Identifier, FieldState] = Field(default_factory=dict)

    @model_validator(mode="after")
    def verify_offer(self) -> "MarketObservation":
        for amount, currency in (
            (self.asking_price, self.currency),
            (self.shipping_price, self.shipping_currency),
        ):
            if (amount is None) != (currency is None):
                raise ValueError("Present money requires a currency")
            if amount is not None:
                check_money_scale(amount)
        if (
            self.source_updated_at is not None
            and self.source_updated_at > self.observed_at
        ):
            raise ValueError("The source update cannot follow observation")
        return self


class TradeIndicatorObservation(RecordedEvidence):
    indicator_code: Identifier
    indicator_name: Label
    economy_code: Economy
    reporting_year: Annotated[int, Field(ge=1800, le=9999)]
    source_revision: Identifier
    observation_key: Identifier
    observed_value: TradeValue | None = None
    unit: Label
    observation_status: Literal["observed", "missing"]
    retrieved_at: AwareDatetime

    @model_validator(mode="after")
    def verify_observed_value(self) -> "TradeIndicatorObservation":
        if (self.observed_value is None) != (self.observation_status == "missing"):
            raise ValueError("Missing values must be null")
        if self.observed_value is not None:
            check_trade_scale(self.observed_value)
        return self


class DataQualityResult(EvidenceRecord):
    run_id: UUID
    observation_id: UUID | None = None
    source_record_key: Identifier
    rule_code: Identifier
    outcome: Literal["accepted", "rejected", "quarantined", "warning"]
    explanation_code: Identifier
    processed_at: AwareDatetime
    artifact_sha256: Digest | None = None

    @model_validator(mode="after")
    def verify_outcome(self) -> "DataQualityResult":
        if self.observation_id is not None and self.outcome in (
            "rejected",
            "quarantined",
        ):
            raise ValueError(
                "Rejected and quarantined records have no loaded observation"
            )
        return self


class KnowledgeDocument(SourcedRecord):
    official_id: Identifier
    issuing_authority: Label
    official_url: WebUrl | None = None
    title: Label
    jurisdiction: Identifier
    language: Language

    @model_validator(mode="after")
    def verify_link(self) -> "KnowledgeDocument":
        if self.is_synthetic != (self.official_url is None):
            raise ValueError("Synthetic documents omit official links")
        return self


class KnowledgeDocumentVersion(RecordedEvidence):
    document_id: UUID
    edition: Identifier
    permission_status: Literal["pending", "permitted", "restricted"]
    permission_reference: WebUrl | None = None
    published_on: date | None = None
    effective_on: date | None = None
    retrieved_at: AwareDatetime
    last_checked_at: AwareDatetime
    extraction_status: Literal["pending", "ready", "failed"]
    status: Literal["draft", "active", "superseded", "withdrawn"]
    superseded_by: UUID | None = None

    @model_validator(mode="after")
    def verify_version(self) -> "KnowledgeDocumentVersion":
        if self.last_checked_at < self.retrieved_at:
            raise ValueError("Last review cannot precede retrieval")
        if self.status == "active" and (
            self.permission_status,
            self.extraction_status,
        ) != ("permitted", "ready"):
            raise ValueError(
                "Active versions require cleared rights and extracted text"
            )
        if (
            self.permission_status == "permitted"
            and not self.is_synthetic
            and self.permission_reference is None
        ):
            raise ValueError("Cleared official versions require a rights reference")
        if self.superseded_by and (
            self.status != "superseded" or self.superseded_by == self.id
        ):
            raise ValueError(
                "Only superseded versions can point to a distinct successor"
            )
        return self


class KnowledgeChunk(EvidenceRecord):
    version_id: UUID
    extractor_version: Identifier
    chunker_version: Identifier
    ordinal: Counter
    page_number: PositiveInt | None = None
    section: Label | None = None
    text_content: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100000)
    ]
    content_sha256: Digest

    @model_validator(mode="after")
    def verify_citation(self) -> "KnowledgeChunk":
        if self.page_number is None and self.section is None:
            raise ValueError("A chunk requires a citation locator")
        return self
