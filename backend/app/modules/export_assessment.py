"""Read-only owner snapshots and delivery checks for export assessments."""

from collections.abc import Awaitable, Callable
from dataclasses import dataclass, replace
from datetime import datetime, timezone
from uuid import UUID

from app.core.admission import AdmissionError
from app.core.profile_database import (
    Connection,
    ProfileDatabaseError,
    profile_transaction,
)
from app.modules import export_actions, export_readiness, export_requirements
from app.modules.business.service import BUSINESS_COLUMNS
from app.modules.export_consultant import GetProfilePool
from app.modules.export_rule_evidence import (
    RuleCheck,
    RuleEvidenceUnavailable,
    RuleRuntime,
)
from app.modules.products import analysis, service
from app.schemas.business import DISTRICT_PROVINCES, Business
from app.schemas.export_assessment import (
    Assessment,
    AssessmentPolicies,
    AssessmentRequest,
    Availability,
    MarketOption,
)
from app.schemas.export_readiness import ReadinessContext
from app.schemas.export_requirements import (
    EU_DESTINATIONS,
    MarketAssessment,
    MarketRequest,
    MarketResult,
)
from app.schemas.product import Category, Craft, ProductDetail, Status
from app.schemas.product_ai import Analysis

OFFERED_MARKETS = ("EU", "AU", "FR", "DE", "GB", "US")
JOINED_OWNER = """
    FROM public.profiles AS owner
    LEFT JOIN public.business_profiles AS b ON b.owner_profile_id = owner.id
    LEFT JOIN public.products AS p ON p.business_id = b.id
        AND p.id = %s AND p.status IN ('draft', 'active')
    WHERE owner.id = %s
"""
SCOPE_FIELDS = """
    b.id AS business_id, b.revision AS business_revision, b.onboarding_completed_at,
    p.id AS product_id, p.revision AS product_revision, p.status, p.category, p.craft_type
"""
BUSINESS_FIELDS = ", ".join(
    f"b.{field} AS business_{field}" for field in BUSINESS_COLUMNS
)
PRODUCT_FIELDS = ", ".join(
    f"p.{field}" for field in (*service.INPUT, "created_at", "updated_at")
)
FULL_FIELDS = (
    f"{BUSINESS_FIELDS}, {PRODUCT_FIELDS}, "
    "b.onboarding_completed_at, p.id AS product_id, p.revision AS product_revision, p.status"
)
CONFIRMED_ANALYSES = f"""
    SELECT a.*
    FROM (VALUES ('materials'), ('production_technique')) AS fields(name)
    CROSS JOIN LATERAL (
        SELECT a.*
        FROM {analysis.TABLE} AS a
        WHERE a.business_id = %s AND a.product_id = %s
          AND a.state = 'succeeded' AND a.confirmed_at IS NOT NULL
          AND a.confirmed_revision <= %s AND a.confirmed_values ? fields.name
        ORDER BY a.confirmed_revision DESC, a.id
        LIMIT 2
    ) AS a
"""


@dataclass(frozen=True)
class OwnerSnapshot:
    business_id: UUID
    context: ReadinessContext
    scope: tuple[Status, Category, Craft]
    business: Business | None
    product: ProductDetail | None
    confirmations: tuple[Analysis, ...]

    @property
    def pilot(self) -> bool:
        status, category, craft = self.scope
        return (
            status in ("draft", "active")
            and category in export_readiness.PILOT_CATEGORIES
            and craft in export_readiness.PILOT_CRAFTS
        )


async def _confirmations(
    connection: Connection, business_id: UUID, product: dict
) -> tuple[Analysis, ...]:
    rows = await service.many(
        connection,
        CONFIRMED_ANALYSES,
        (business_id, product["id"], product["revision"]),
    )
    unique = {row["id"]: row for row in rows}
    return tuple(
        [
            await analysis.present(connection, business_id, product, unique[key], None)
            for key in sorted(unique)
        ]
    )


async def owner_snapshot(
    get_pool: GetProfilePool,
    owner: UUID,
    product_id: UUID,
    *,
    full: bool = False,
    confirmation_provenance: bool = False,
    expected: AssessmentRequest | None = None,
    expected_business: UUID | None = None,
) -> OwnerSnapshot:
    async with profile_transaction(
        await get_pool(), owner, read_only=True
    ) as connection:
        fields = FULL_FIELDS if full else SCOPE_FIELDS
        row = await service.one(
            connection, f"SELECT {fields} {JOINED_OWNER}", (product_id, owner)
        )
        if row is None:
            raise service.conflict(
                "PROFILE_REQUIRED", "Complete your display profile first."
            )
        if row["business_id"] is None or row["onboarding_completed_at"] is None:
            raise service.conflict(
                "ONBOARDING_REQUIRED", "Complete business onboarding first."
            )
        if row["product_id"] is None or (
            expected_business is not None and row["business_id"] != expected_business
        ):
            raise service.missing()
        context = ReadinessContext(
            product_id=row["product_id"],
            business_revision=row["business_revision"],
            product_revision=row["product_revision"],
        )
        if expected is not None:
            check_revisions(context, expected)
        product_fields = {
            "id": context.product_id,
            "revision": context.product_revision,
            "status": row["status"],
        }
        business = product = None
        if full:
            business = Business.model_validate(
                {
                    **{field: row[f"business_{field}"] for field in BUSINESS_COLUMNS},
                    "province_code": DISTRICT_PROVINCES[row["business_district_code"]],
                }
            )
            product = ProductDetail.model_validate(
                {
                    **service.input_dict(row),
                    **product_fields,
                    "created_at": row["created_at"],
                    "updated_at": row["updated_at"],
                    "primary_image": None,
                    "images": [],
                }
            )
        scope = (row["status"], row["category"], row["craft_type"])
        snapshot = OwnerSnapshot(
            row["business_id"], context, scope, business, product, ()
        )
        if confirmation_provenance and snapshot.pilot:
            return replace(
                snapshot,
                confirmations=await _confirmations(
                    connection, snapshot.business_id, product_fields
                ),
            )
        return snapshot


def availability(snapshot: OwnerSnapshot) -> Availability:
    return Availability(
        **snapshot.context.model_dump(),
        readiness_scope="pilot" if snapshot.pilot else "outside_supported_scope",
        market_options=tuple(
            MarketOption(
                jurisdiction=destination,
                advertised_scope="limited_eu_pilot"
                if snapshot.pilot and destination in EU_DESTINATIONS
                else "outside_supported_scope",
            )
            for destination in OFFERED_MARKETS
        ),
    )


@dataclass(frozen=True)
class MarketCheck:
    assessment: MarketAssessment
    permissions: tuple[export_requirements.SourceGrant, ...] = ()


def market_check(
    request: MarketRequest, snapshot: OwnerSnapshot, product: ProductDetail
) -> MarketCheck:
    if (
        snapshot.pilot
        and request.jurisdiction in EU_DESTINATIONS
        and export_requirements.CURRENT_REGISTRY.rules
    ):
        # The active policy contains no approved rules or live grant provider.
        # A policy that starts relying on grants requires a verified provider.
        raise ProfileDatabaseError("Market permissions cannot be verified")
    return MarketCheck(
        export_requirements.assess_market(request, snapshot.context, product)
    )


def check_revisions(context: ReadinessContext, request: AssessmentRequest) -> None:
    if context.business_revision != request.expected_business_revision:
        raise service.conflict(
            "BUSINESS_VERSION_CONFLICT",
            "The business changed. Refresh it and try again.",
        )
    if context.product_revision != request.expected_product_revision:
        raise service.conflict(
            "PRODUCT_VERSION_CONFLICT", "The product changed. Refresh it and try again."
        )


async def assess(
    request: AssessmentRequest,
    owner: UUID,
    product_id: UUID,
    *,
    get_pool: GetProfilePool,
    recheck_identity: Callable[[], Awaitable[UUID]],
    rule_runtime: RuleRuntime | None = None,
) -> Assessment:
    first = await owner_snapshot(
        get_pool,
        owner,
        product_id,
        full=True,
        confirmation_provenance=True,
        expected=request,
    )
    assert first.business is not None and first.product is not None
    product = first.product
    as_of = datetime.now(timezone.utc)
    readiness = export_readiness.assess_readiness(
        first.business, first.product, analyses=first.confirmations
    )
    initial_market = None
    target = request.target_jurisdiction
    use_rule_runtime = (
        rule_runtime if first.pilot and target in EU_DESTINATIONS else None
    )

    async def check_market(
        at: datetime, snapshot: OwnerSnapshot
    ) -> MarketCheck | RuleCheck | None:
        if target is None:
            return None
        market_request = MarketRequest(jurisdiction=target, as_of=at)
        if use_rule_runtime is None:
            return market_check(market_request, snapshot, product)
        try:
            return await use_rule_runtime.check(
                market_request, owner, snapshot.context, product
            )
        except RuleEvidenceUnavailable:
            return None

    def withheld() -> MarketResult:
        return MarketResult(
            jurisdiction=target,
            status="withheld",
            as_of=as_of,
            reasons=("LIMITED_EU_SCOPE", "RIGHTS_UNCLEARED"),
            requirements=(),
        )

    market = None
    if request.target_jurisdiction is not None:
        initial_market = await check_market(as_of, first)
        market = (
            initial_market.assessment.market
            if initial_market is not None
            else withheld()
        )

    async def recheck_owner() -> OwnerSnapshot:
        if await recheck_identity() != owner:
            raise AdmissionError(401)
        try:
            current = await owner_snapshot(
                get_pool,
                owner,
                product_id,
                confirmation_provenance=first.pilot,
                expected=request,
                expected_business=first.business_id,
            )
        except service.ProductError as exc:
            if exc.error[0] in ("PROFILE_REQUIRED", "ONBOARDING_REQUIRED"):
                raise service.missing() from None
            raise
        if (
            current.business_id != first.business_id
            or current.context.product_id != first.context.product_id
        ):
            raise service.missing() from None
        if current.scope != first.scope or current.confirmations != first.confirmations:
            raise service.conflict(
                "PRODUCT_VERSION_CONFLICT",
                "The product changed. Refresh it and try again.",
            )
        return current

    current = await recheck_owner()
    if initial_market is not None and market is not None:
        verified = await check_market(datetime.now(timezone.utc), current)
        same_result = (
            verified is not None
            and verified.assessment.policy_version
            == initial_market.assessment.policy_version
            and verified.assessment.market.model_dump(exclude={"as_of"})
            == market.model_dump(exclude={"as_of"})
        )
        if isinstance(initial_market, RuleCheck):
            if market.requirements:
                await recheck_owner()
            elif await recheck_identity() != owner:
                raise AdmissionError(401)
            if not isinstance(verified, RuleCheck):
                market = withheld()
            else:
                unchanged = same_result and (
                    verified.records,
                    verified.evidence,
                    verified.proofs,
                ) == (
                    initial_market.records,
                    initial_market.evidence,
                    initial_market.proofs,
                )
                if unchanged and market.requirements and use_rule_runtime is not None:
                    try:
                        latest = await use_rule_runtime.current_evidence(
                            verified.records
                        )
                        unchanged = latest == verified.evidence
                    except RuleEvidenceUnavailable:
                        unchanged = False
                if not unchanged or not verified.unchanged_at(
                    datetime.now(timezone.utc)
                ):
                    market = withheld()
        elif (
            not same_result
            or not isinstance(verified, MarketCheck)
            or verified.permissions != initial_market.permissions
        ):
            raise ProfileDatabaseError("Market permissions changed before delivery")
    return Assessment(
        **first.context.model_dump(),
        assessed_at=as_of,
        policies=AssessmentPolicies(
            readiness=readiness.policy_version,
            market=export_requirements.POLICY_VERSION,
            actions=export_actions.POLICY_VERSION,
        ),
        readiness=readiness.readiness,
        market=market,
        actions=export_actions.plan_actions(readiness.readiness, market),
    )
