"""Read a scoped partner JSON feed without contacting any provider."""

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated, Literal, get_args
from urllib.parse import urlsplit

from pydantic import AwareDatetime, Field, StringConstraints, ValidationError

from app.modules.ingestion import Artifact, IngestionError, authorize, canonical_json
from app.modules.market_intelligence import SUBTYPES
from app.schemas.evidence import DataSource, Identifier, Label
from app.schemas.market_intelligence import ComparisonType, Currency, Market
from app.schemas.product import Colour, Material, StrictModel, Technique

GROUP = "market_feed"
BRONZE_VERSION = "bronze-market-feed-v1"
SILVER_VERSION = "silver-market-feed-v1"
MAX_BYTES = 2 * 1024 * 1024
MAX_ROWS = 1000


class FeedRow(StrictModel):
    external_id: Identifier
    market: Market
    product_type: ComparisonType
    title: Label
    observed_at: AwareDatetime
    offer_basis: Literal["each"]
    source_url: str | None = None
    description: (
        Annotated[
            str,
            StringConstraints(strip_whitespace=True, min_length=1, max_length=10000),
        ]
        | None
    ) = None
    materials: list[Material] | None = Field(default=None, max_length=5)
    colours: list[Colour] | None = Field(default=None, max_length=8)
    craft_technique: Technique | None = None
    asking_price: int | str | None = None
    currency: Currency | None = None
    offer_kind: Literal["fixed", "range", "auction", "quote"] | None = None
    listing_condition: Literal["new", "used", "refurbished"] | None = None
    tax_included: bool | None = None
    availability: Literal["in_stock", "made_to_order", "out_of_stock"] | None = None


REQUIRED_FIELDS = {
    name for name, field in FeedRow.model_fields.items() if field.is_required()
}


class FeedScope(StrictModel):
    markets: list[Market] = Field(min_length=1, max_length=len(get_args(Market)))
    product_types: list[ComparisonType] = Field(min_length=1, max_length=len(SUBTYPES))
    fields: list[str] = Field(min_length=1, max_length=len(FeedRow.model_fields))


def scope_for(source: DataSource, code: str, revision: str, at: datetime) -> FeedScope:
    if source.kind not in ("marketplace", "synthetic"):
        raise IngestionError("authorization", "A partner feed needs a market source.")
    authorize(source, code, source.kind, revision, at)
    try:
        scope = FeedScope.model_validate(
            source.permitted_scope.get("direct_market_feed")
        )
    except ValidationError:
        raise IngestionError(
            "authorization", "The partner feed scope is not approved."
        ) from None
    fields = set(scope.fields)
    required = REQUIRED_FIELDS | (
        {"source_url"} if source.kind == "marketplace" else set()
    )
    if not required <= fields <= FeedRow.model_fields.keys() or (
        source.kind == "synthetic" and "source_url" in fields
    ):
        raise IngestionError(
            "authorization", "The partner feed fields are not approved."
        )
    return scope


def collection(source: DataSource) -> dict:
    policy = source.model_dump(
        mode="json",
        include={"id", "official_url", "permission_expires_at", "permitted_scope"},
    )
    return {
        "format": BRONZE_VERSION,
        "scope_sha256": hashlib.sha256(canonical_json(policy)).hexdigest(),
    }


def unique_object(pairs: list[tuple[str, object]]) -> dict:
    fields = dict(pairs)
    if len(fields) != len(pairs):
        raise ValueError("Duplicate JSON field")
    return fields


def reject_number(value: str) -> None:
    raise ValueError("Use a decimal string for fractions")


def url_origin(value: str, *, listing: bool = False) -> str:
    parsed = urlsplit(value)
    if (
        parsed.scheme != "https"
        or not parsed.hostname
        or parsed.username is not None
        or parsed.password is not None
        or parsed.port not in (443, None)
        or any(char.isspace() or ord(char) < 32 for char in value)
        or any(char in value for char in "?#\\")
        or (listing and parsed.path in ("", "/"))
    ):
        raise ValueError("Invalid HTTPS product link")
    return parsed.hostname


def rows(data: bytes, source: DataSource, scope: FeedScope) -> list[dict]:
    if len(data) > MAX_BYTES:
        raise IngestionError("validation", "The partner feed exceeds the byte limit.")
    try:
        values = json.loads(
            data.decode("utf-8"),
            object_pairs_hook=unique_object,
            parse_float=reject_number,
            parse_constant=reject_number,
        )
        if not isinstance(values, list) or not 1 <= len(values) <= MAX_ROWS:
            raise ValueError("Feed length out of range")
        origin = url_origin(source.official_url) if source.official_url else None
    except (ValueError, RecursionError):
        raise IngestionError(
            "validation", "Expected a bounded UTF-8 JSON array."
        ) from None
    allowed_fields = set(scope.fields)
    for value in values:
        if not isinstance(value, dict):
            raise IngestionError("validation", "Feed rows must be JSON objects.")
        if (
            not value.keys() <= allowed_fields
            or value.get("market") not in scope.markets
            or value.get("product_type") not in scope.product_types
        ):
            raise IngestionError(
                "authorization", "Feed content is outside its approved scope."
            )
        # Reject nested provider payloads even when their outer field is allowed.
        for name, item in value.items():
            if isinstance(item, dict) or (
                isinstance(item, list)
                and (
                    name not in {"materials", "colours"}
                    or any(not isinstance(part, str) for part in item)
                )
            ):
                raise IngestionError(
                    "validation", "Feed fields must use the documented shapes."
                )
        if origin is not None:
            link = value.get("source_url")
            try:
                approved = (
                    isinstance(link, str) and url_origin(link, listing=True) == origin
                )
            except ValueError:
                approved = False
            if not approved:
                raise IngestionError(
                    "authorization", "A listing link is outside its approved origin."
                )
    return values


def read_feed(path: Path, source: DataSource, scope: FeedScope) -> Artifact:
    try:
        if path.absolute().as_posix().startswith("//"):
            raise OSError
        target = path.resolve(strict=True)
        if target.as_posix().startswith("//") or not target.is_file():
            raise OSError
        with target.open("rb") as stream:
            data = stream.read(MAX_BYTES + 1)
    except OSError:
        raise IngestionError(
            "storage", "Could not read a local partner feed file."
        ) from None
    return Artifact("offers", data, len(rows(data, source, scope)))


def normalize(value: dict, captured_at: datetime) -> FeedRow:
    timestamp = value.get("observed_at")
    if not isinstance(timestamp, str) or "T" not in timestamp:
        raise ValueError("An ISO observation time is required")
    record = FeedRow.model_validate_json(canonical_json(value))
    if record.observed_at > captured_at:
        raise ValueError("The observation follows capture")
    return record.model_copy(
        update={"observed_at": record.observed_at.astimezone(timezone.utc)}
    )
