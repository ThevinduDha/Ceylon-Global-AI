"""Rights-gated commercial evidence for availability and later comparisons."""

from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass, replace
from datetime import date, datetime, time, timezone
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool
from pydantic import Field, StringConstraints, TypeAdapter, ValidationError

from app.core.profile_database import BOUNDARY_ERRORS, Connection, ProfileDatabaseError
from app.modules.products import service as products
from app.schemas.evidence import FieldState
from app.schemas.market_intelligence import (
    Availability,
    AvailabilityQuery,
    ComparisonType,
    ComparisonTypeOrigin,
    Coverage,
    EvidenceMode,
    Market,
    Modalities,
    Modality,
    OfferGroup,
    Reason,
    Source,
    SourceCoverage,
    TradeObservation,
)
from app.schemas.product import Category, StrictModel

CONFIG_VERSION = "market-retrieval-v2"
TAXONOMY_VERSION = "market-taxonomy-v1"
DEMO_REFERENCE_DATE = date(2026, 12, 8)
WINDOW_DAYS = 90
MAX_CANDIDATES = 1_000
MAX_OBSERVATIONS = 4_000
MIN_PRICE_COHORT = 5
SUBTYPES: dict[ComparisonType, Category] = {
    "batik_scarf": "accessory",
    "batik_clothing": "apparel",
    "textile_bag": "accessory",
    "cushion_cover": "home_textile",
    "table_textile": "home_textile",
}
SOURCE_CATEGORIES = {category: category for category in SUBTYPES.values()}
CONFIRMED_TYPES: dict[str, ComparisonType] = {
    "Scarf": "batik_scarf",
    "Garment": "batik_clothing",
    "Bag": "textile_bag",
    "Cushion cover": "cushion_cover",
    "Table textile": "table_textile",
}
Text = Annotated[str, StringConstraints(min_length=1, max_length=500)]
SourceID = Annotated[
    str, StringConstraints(pattern=r"^[A-Za-z0-9][A-Za-z0-9_.:|/-]{0,199}$")
]
Freshness = Literal["recent", "eligible_with_age"]
SOURCE_ID = TypeAdapter(SourceID)
PROJECTION_SHA256 = TypeAdapter(
    Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{64}$")]
)
READER_ERRORS = (*BOUNDARY_ERRORS, ProfileDatabaseError)

# Bind the final rights check to the exact safe projection, including field-level
# redactions and attribution that can change without changing an observation ID.
PROJECTION_DIGEST = "encode(sha256(convert_to(to_jsonb(v)::text, 'UTF8')), 'hex')"
READ_OBSERVATIONS = f"""
SELECT evidence_mode, market, listing_id, external_id, observation_id, run_id,
       source_code, attribution, permission_revision, observed_at,
       title, source_category, category, product_type, craft_technique,
       materials, colours, pattern, asking_price, currency, offer_kind,
       offer_basis, listing_condition, tax_included, availability, quality_status, field_states,
       {PROJECTION_DIGEST} AS projection_sha256
FROM market_evidence.current_observations AS v
WHERE evidence_mode = %s AND market = %s
    AND (category = %s OR source_category = %s OR product_type = ANY(%s))
ORDER BY observed_at DESC NULLS LAST, observation_id DESC
LIMIT %s
"""
RECHECK_RIGHTS = f"""
SELECT statement_timestamp(),
       coalesce(jsonb_object_agg(observation_id::text, {PROJECTION_DIGEST}), '{{}}'::jsonb)
FROM market_evidence.current_observations AS v
WHERE evidence_mode = %s AND observation_id = ANY(%s::uuid[])
"""
READ_TRADE_CONTEXT = """
SELECT DISTINCT ON (indicator_code, reporting_year)
       indicator_code, economy_code, reporting_year, unit, observed_value::text,
       observation_status, retrieved_at, source_revision, attribution
FROM evidence.current_trade_evidence
WHERE source_code = 'world-bank-wdi' AND economy_code = %s
    AND reporting_year BETWEEN 2021 AND 2025
    AND (indicator_code, unit) IN (('BM.GSR.MRCH.CD', 'current_usd'),
        ('BX.GSR.MRCH.CD', 'current_usd'), ('NE.TRD.GNFS.ZS', 'percent_of_gdp'))
ORDER BY indicator_code, reporting_year, retrieved_at DESC, id DESC
"""


async def trade_context(
    pool: AsyncConnectionPool[Connection], destination: Market
) -> list[TradeObservation]:
    try:
        async with pool.connection(timeout=3) as connection:
            cursor = connection.cursor(row_factory=dict_row)
            await cursor.execute(READ_TRADE_CONTEXT, (destination,))
            return [
                TradeObservation.model_validate(row) for row in await cursor.fetchall()
            ]
    except (*BOUNDARY_ERRORS, ValidationError):
        raise unavailable() from None


class Observation(StrictModel):
    """Validate the projection before any value reaches a comparison."""

    evidence_mode: EvidenceMode
    market: SourceID
    listing_id: UUID
    external_id: str
    observation_id: UUID
    run_id: UUID
    source_code: SourceID
    attribution: Text
    permission_revision: SourceID
    observed_at: datetime | None
    title: Text
    source_category: Text | None
    category: Text | None
    product_type: Text | None
    craft_technique: Text | None
    materials: list[Text] | None
    colours: list[Text] | None
    pattern: Text | None
    asking_price: Annotated[Decimal, Field(allow_inf_nan=True)] | None
    currency: str | None
    offer_kind: Literal["fixed", "range", "auction", "quote"] | None
    offer_basis: str | None
    listing_condition: Text | None
    tax_included: bool | None
    availability: Text | None
    quality_status: str
    field_states: dict[str, FieldState]


@dataclass(frozen=True)
class ProductContext:
    product_id: UUID
    revision: int
    category: Category
    comparison_type: ComparisonType | None
    comparison_type_origin: ComparisonTypeOrigin


@dataclass(frozen=True)
class Scope:
    query: AvailabilityQuery
    product: ProductContext
    cutoff: datetime

    @classmethod
    def current(cls, query: AvailabilityQuery, product: ProductContext) -> "Scope":
        cutoff = (
            datetime.combine(DEMO_REFERENCE_DATE, time.max, tzinfo=timezone.utc)
            if query.evidence_mode == "synthetic_demo"
            else datetime.now(timezone.utc)
        )
        return cls(query, product, cutoff)


class Candidate(StrictModel):
    evidence_mode: EvidenceMode
    target_market: Market
    listing_id: UUID
    observation_id: UUID
    run_id: UUID
    source: Source
    source_category: str
    catalogue_category: Category
    comparison_type: ComparisonType | None
    mapping_provenance: str
    taxonomy_version: str
    config_version: str
    title: str
    craft_technique: str | None
    materials: list[str] | None
    colours: list[str] | None
    pattern: str | None
    observed_at: datetime
    reference_date: date
    observation_age_days: int
    freshness: Freshness
    asking_price: Decimal | None
    currency: str | None
    offer_basis: Literal["each"]
    offer_kind: str | None
    listing_condition: str | None
    tax_included: bool | None
    price_exclusion: str | None


@dataclass(frozen=True)
class Retrieval:
    scope: Scope
    candidates: tuple[Candidate, ...]
    exclusions: dict[str, int]
    complete: bool
    checked_observations: tuple[UUID, ...]
    projection_digests: dict[str, str] | None = None

    @property
    def priced_comparable_count(self) -> int:
        return sum(row.price_exclusion is None for row in self.candidates)

    def price_comparables(self) -> tuple[Candidate, ...]:
        return tuple(row for row in self.candidates if row.price_exclusion is None)

    def price_groups(self) -> list[OfferGroup]:
        count = self.priced_comparable_count
        if not count:
            return []
        return [
            OfferGroup(
                currency=self.scope.query.currency,
                offer_basis=self.scope.query.offer_basis,
                priced_comparable_count=count,
            )
        ]

    def sources(self) -> list[SourceCoverage]:
        counts = Counter(row.source.source_code for row in self.candidates)
        sources = {row.source.source_code: row.source for row in self.candidates}
        return [
            SourceCoverage(**sources[code].model_dump(), observation_count=counts[code])
            for code in sorted(sources)
        ]

    def coverage(self, rights_checked_at: datetime) -> Coverage:
        dates = [row.observed_at for row in self.candidates]
        return Coverage(
            eligible_listing_count=len(self.candidates),
            priced_comparable_count=self.priced_comparable_count,
            source_count=len({row.source.source_code for row in self.candidates}),
            first_observed_at=min(dates, default=None),
            last_observed_at=max(dates, default=None),
            observations_as_of=self.scope.cutoff,
            reference_date=self.scope.cutoff.date(),
            rights_checked_at=rights_checked_at,
            window_days=WINDOW_DAYS,
            complete=self.complete,
            exclusions=self.exclusions,
        )


def unavailable() -> products.ProductError:
    return products.ProductError(
        503, "SERVICE_UNAVAILABLE", "Market evidence is temporarily unavailable."
    )


async def product_context(
    connection: Connection,
    business_id: UUID,
    product_id: UUID,
    query: AvailabilityQuery,
) -> ProductContext:
    product = await products.owned_product(connection, business_id, product_id)
    return await resolve_product_context(
        connection, business_id, product_id, query, product
    )


async def resolve_product_context(
    connection: Connection,
    business_id: UUID,
    product_id: UUID,
    query: AvailabilityQuery,
    product: dict,
) -> ProductContext:
    """Resolve scope from a row already loaded through owner-scoped authorization."""
    products.check_revision(product, query.expected_revision)
    products.check_editable(product)
    category = product["category"]
    if selected := query.comparison_type:
        if SUBTYPES[selected] != category:
            raise products.invalid()
        return ProductContext(
            product_id, product["revision"], category, selected, "owner_selected"
        )
    rows = await products.many(
        connection,
        """
        SELECT DISTINCT a.confirmed_values #>> '{product_type,value}' AS product_type
        FROM product_ai.analyses AS a
        JOIN public.product_images AS i ON (i.business_id, i.product_id, i.id)
            = (a.business_id, a.product_id, a.image_id)
        WHERE a.business_id = %s AND a.product_id = %s AND a.confirmed_revision = %s
            AND a.state = 'succeeded' AND i.state = 'ready'
            AND a.confirmed_values ? 'product_type'
        LIMIT 2
        """,
        (business_id, product_id, product["revision"]),
    )
    mapped = CONFIRMED_TYPES.get(rows[0]["product_type"]) if len(rows) == 1 else None
    if mapped in ("batik_scarf", "batik_clothing") and product["craft_type"] != "batik":
        mapped = None
    if mapped and SUBTYPES[mapped] == category:
        return ProductContext(
            product_id, product["revision"], category, mapped, "current_confirmation"
        )
    return ProductContext(product_id, product["revision"], category, None, "unknown")


def taxonomy(row: Observation) -> tuple[Category, ComparisonType | None] | str:
    category = SOURCE_CATEGORIES.get(row.source_category)
    if category is None:
        return "unmapped_category"
    if row.category != category:
        return "ambiguous_category" if row.category else "unmapped_category"
    subtype = row.product_type
    if subtype is not None:
        mapped = SUBTYPES.get(subtype)
        if mapped is None:
            return "unmapped_category"
        if mapped != category:
            return "ambiguous_category"
    return category, subtype


def freshness(
    observed_at: datetime | None, cutoff: datetime
) -> tuple[int, Freshness] | str:
    if observed_at is None or observed_at.utcoffset() is None:
        return "missing_observation_date"
    if observed_at > cutoff:
        return "future_observation"
    age = (cutoff.date() - observed_at.astimezone(timezone.utc).date()).days
    if age > WINDOW_DAYS:
        return "stale_observation"
    return age, "recent" if age <= 30 else "eligible_with_age"


def unusable_snapshot(row: Observation) -> str | None:
    if not all(
        identity.int for identity in (row.listing_id, row.observation_id, row.run_id)
    ):
        return "invalid_listing_identity"
    try:
        SOURCE_ID.validate_python(row.external_id)
    except ValidationError:
        return "invalid_listing_identity"
    if row.quality_status not in {"accepted", "warning"}:
        return "unusable_quality"
    amount = row.asking_price
    if amount is not None and (
        not amount.is_finite()
        or not 0 <= amount <= 999_999_999_999_999
        or amount.as_tuple().exponent < -8
    ):
        return "invalid_price"
    if amount is not None and row.currency is None:
        return "missing_currency"
    if amount is None and row.currency is not None:
        return "invalid_price"
    if row.offer_basis is None:
        return "missing_unit"
    return None


def incompatible_offer(row: Observation, scope: Scope) -> str | None:
    if row.offer_basis != scope.query.offer_basis:
        return "incompatible_offer_basis"
    if row.currency is not None and row.currency != scope.query.currency:
        return "incompatible_currency"
    if (
        row.availability not in {"in_stock", "made_to_order"}
        or row.field_states.get("availability", "observed") != "observed"
    ):
        return "unavailable_offer"
    return None


def price_exclusion(row: Observation, scope: Scope) -> str | None:
    if (
        row.asking_price is None
        or row.field_states.get("asking_price", "observed") != "observed"
    ):
        return "missing_price"
    if row.asking_price == 0:
        return "zero_price"
    if row.offer_kind != "fixed":
        return "non_fixed_offer"
    if scope.product.comparison_type is None:
        return "missing_comparison_type"
    if scope.query.evidence_mode == "observed":
        if row.listing_condition != "new":
            return "incompatible_condition"
        if row.tax_included is not False:
            return (
                "unknown_tax_basis"
                if row.tax_included is None
                else "incompatible_tax_basis"
            )
    return None


def select_candidates(
    scope: Scope, observations: Sequence[Observation], *, complete: bool = True
) -> Retrieval:
    """Select in deterministic query order, skipping malformed snapshots."""
    candidates: list[Candidate] = []
    exclusions: Counter[str] = Counter()
    seen: set[tuple[str, str, str]] = set()
    for row in observations:
        if (
            row.evidence_mode != scope.query.evidence_mode
            or row.market != scope.query.target_market
        ):
            exclusions["out_of_scope"] += 1
            continue
        if excluded := unusable_snapshot(row):
            exclusions[excluded] += 1
            continue
        age = freshness(row.observed_at, scope.cutoff)
        if isinstance(age, str):
            exclusions[age] += 1
            continue
        mapping = taxonomy(row)
        if isinstance(mapping, str):
            exclusions[mapping] += 1
            continue
        category, subtype = mapping
        if category != scope.product.category or (
            scope.product.comparison_type and subtype != scope.product.comparison_type
        ):
            exclusions["out_of_scope"] += 1
            continue
        listing = (row.source_code, row.market, row.external_id)
        if listing in seen:
            exclusions["superseded_observation"] += 1
            continue
        seen.add(listing)
        # An admissible current snapshot can establish that the offer changed.
        # In that case an older price must not replace it.
        if excluded := incompatible_offer(row, scope):
            exclusions[excluded] += 1
            continue
        if len(candidates) == MAX_CANDIDATES:
            complete = False
            break
        price_reason = price_exclusion(row, scope)
        if price_reason:
            exclusions[price_reason] += 1
        candidates.append(
            Candidate(
                evidence_mode=row.evidence_mode,
                target_market=scope.query.target_market,
                listing_id=row.listing_id,
                observation_id=row.observation_id,
                run_id=row.run_id,
                source=Source(
                    source_code=row.source_code,
                    attribution=row.attribution,
                    permission_revision=row.permission_revision,
                ),
                source_category=row.source_category,
                catalogue_category=category,
                comparison_type=subtype,
                mapping_provenance="step-9.1-reviewed",
                taxonomy_version=TAXONOMY_VERSION,
                config_version=CONFIG_VERSION,
                title=row.title,
                **{
                    field: getattr(row, field)
                    if row.field_states.get(field, "observed") == "observed"
                    else None
                    for field in ("craft_technique", "materials", "colours", "pattern")
                },
                observed_at=row.observed_at.astimezone(timezone.utc),
                reference_date=scope.cutoff.date(),
                observation_age_days=age[0],
                freshness=age[1],
                asking_price=row.asking_price
                if price_reason != "missing_price"
                else None,
                currency=row.currency if price_reason != "missing_price" else None,
                offer_basis=scope.query.offer_basis,
                offer_kind=row.offer_kind,
                listing_condition=row.listing_condition,
                tax_included=row.tax_included,
                price_exclusion=price_reason,
            )
        )
    return Retrieval(
        scope,
        tuple(candidates),
        dict(sorted(exclusions.items())),
        complete,
        tuple(row.observation_id for row in observations),
    )


async def retrieve(pool: AsyncConnectionPool[Connection], scope: Scope) -> Retrieval:
    category = scope.product.category
    try:
        async with (
            pool.connection(timeout=3) as connection,
            connection.cursor(row_factory=dict_row) as cursor,
        ):
            await cursor.execute(
                READ_OBSERVATIONS,
                (
                    scope.query.evidence_mode,
                    scope.query.target_market,
                    category,
                    category,
                    [code for code, target in SUBTYPES.items() if target == category],
                    MAX_OBSERVATIONS + 1,
                ),
            )
            rows = await cursor.fetchall()
        observations = []
        digests = {}
        for row in rows[:MAX_OBSERVATIONS]:
            digest = PROJECTION_SHA256.validate_python(row.pop("projection_sha256"))
            observation = Observation.model_validate(row)
            observations.append(observation)
            digests[str(observation.observation_id)] = digest
        if len(digests) != len(observations):
            raise unavailable()
    except (*READER_ERRORS, ValidationError, KeyError):
        raise unavailable() from None
    return replace(
        select_candidates(scope, observations, complete=len(rows) <= MAX_OBSERVATIONS),
        projection_digests=digests,
    )


async def recheck_rights(
    pool: AsyncConnectionPool[Connection], result: Retrieval, *related: Retrieval
) -> datetime:
    mode = result.scope.query.evidence_mode
    snapshots = (result, *related)
    if any(snapshot.scope.query.evidence_mode != mode for snapshot in snapshots):
        raise unavailable()
    observation_ids = sorted(
        {uid for snapshot in snapshots for uid in snapshot.checked_observations}
    )
    try:
        async with pool.connection(timeout=3) as connection:
            cursor = await connection.execute(
                RECHECK_RIGHTS,
                (mode, observation_ids),
            )
            checked_at, digests = await cursor.fetchone()
    except READER_ERRORS:
        raise unavailable() from None
    if len(digests) != len(observation_ids) or any(
        snapshot.projection_digests is None
        or {str(uid): digests.get(str(uid)) for uid in snapshot.checked_observations}
        != snapshot.projection_digests
        for snapshot in snapshots
    ):
        raise unavailable()
    return checked_at.astimezone(timezone.utc)


def availability(result: Retrieval, rights_checked_at: datetime) -> Availability:
    scope = result.scope
    candidates = result.candidates
    sources = result.sources()
    reasons: list[Reason] = []
    limitations = ["asking_prices_only", "possible_cross_source_duplicates"]
    missing = []
    if scope.query.evidence_mode == "synthetic_demo":
        limitations.extend(
            ("synthetic_demonstration_only", "unspecified_demo_condition_and_tax")
        )
    if not result.complete:
        reasons.append(Reason(code="incomplete_coverage"))
    if scope.product.category not in SOURCE_CATEGORIES:
        status = "missing_product_information"
        missing.append("category")
        reasons.append(Reason(code="unmapped_category", field="category"))
    elif not candidates:
        status = "insufficient_evidence"
        reasons.append(
            Reason(
                code="no_authorized_evidence"
                if not result.checked_observations
                else "no_eligible_observations"
            )
        )
    else:
        status = "ok"
    if scope.product.comparison_type is None:
        missing.append("comparison_type")
        reasons.append(Reason(code="missing_comparison_type", field="comparison_type"))

    if not result.complete:
        price_reason = "incomplete_coverage"
    elif scope.product.comparison_type is None:
        price_reason = "missing_comparison_type"
    else:
        price_reason = (
            "insufficient_comparables"
            if result.priced_comparable_count < MIN_PRICE_COHORT
            else None
        )
    if status == "ok" and price_reason:
        status = "partial"
        if price_reason not in {reason.code for reason in reasons}:
            reasons.append(Reason(code=price_reason))
    return Availability(
        product_id=scope.product.product_id,
        product_revision=scope.product.revision,
        category=scope.product.category,
        evidence_mode=scope.query.evidence_mode,
        target_market=scope.query.target_market,
        currency=scope.query.currency,
        offer_basis=scope.query.offer_basis,
        comparison_type=scope.product.comparison_type,
        comparison_type_origin=scope.product.comparison_type_origin,
        status=status,
        reasons=reasons,
        limitations=limitations,
        config_version=CONFIG_VERSION,
        taxonomy_version=TAXONOMY_VERSION,
        coverage=result.coverage(rights_checked_at),
        sources=sources,
        modalities=Modalities(
            structured=Modality(status="available")
            if candidates
            else Modality(status="unavailable", reason="no_eligible_observations"),
            text=Modality(status="unavailable", reason="text_embedding_missing"),
            visual=Modality(status="unavailable", reason="visual_embedding_missing"),
        ),
        asking_price_cohort=Modality(
            status="unavailable" if price_reason else "available", reason=price_reason
        ),
        price_groups=result.price_groups(),
        missing_product_criteria=missing,
    )
