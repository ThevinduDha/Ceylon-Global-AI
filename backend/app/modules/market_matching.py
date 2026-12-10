"""Structured relevance and comparable-group ranking of already eligible evidence."""

from collections import defaultdict
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime
from math import fsum, isfinite
from typing import get_args
from uuid import UUID

from app.core.profile_database import Connection
from app.modules import market_intelligence as market
from app.modules.market_similarity import MarketVector, ProductVector, compatible_cosine
from app.modules.products import embeddings, service
from app.schemas.market_intelligence import (
    AskingOffer,
    AttributeComparison,
    MatchCoverage,
    MatchExplanation,
    MatchField,
    MatchGroup,
    MatchItem,
    MatchRequest,
    MatchResponse,
    Modalities,
    Modality,
    Reason,
    Signal,
)
from app.schemas.product import Colour, Material, Technique
from app.schemas.product_ai import Pattern
from app.schemas.product_embeddings import Modality as VectorModality

RANKING_VERSION = "market-ranking-v1"
MIN_FIELDS = 2
SCORE_PRECISION = 8
WEIGHTS: dict[Signal, float] = {"structured": 0.40, "text": 0.35, "visual": 0.25}
VOCABULARY: dict[MatchField, frozenset[str]] = {
    "production_technique": frozenset(get_args(Technique)),
    "pattern": frozenset(value.lower() for value in get_args(Pattern)),
    "colours": frozenset(get_args(Colour)),
    "materials": frozenset(get_args(Material)),
}
SIGNAL_GROUPS = {
    ("structured",): "structured_only",
    ("structured", "text"): "structured_text",
    ("structured", "visual"): "structured_visual",
    ("structured", "text", "visual"): "structured_text_visual",
    (): "unscored",
}


@dataclass(frozen=True)
class Attributes:
    production_technique: str | None = None
    pattern: str | None = None
    colours: tuple[str, ...] = ()
    materials: tuple[str, ...] = ()


@dataclass(frozen=True)
class MatchProduct:
    context: market.ProductContext
    attributes: Attributes
    embedding_status: str | None = None


@dataclass(frozen=True)
class VectorInputs:
    owner: Mapping[VectorModality, ProductVector]
    evidence: Mapping[UUID, Mapping[VectorModality, MarketVector]]


async def product_snapshot(
    connection: Connection, business_id: UUID, product_id: UUID, request: MatchRequest
) -> MatchProduct:
    product = await service.owned_product(connection, business_id, product_id)
    context = await market.resolve_product_context(
        connection, business_id, product_id, request, product
    )
    if context.comparison_type is None:
        return MatchProduct(context, Attributes())
    attributes = await catalogue_attributes(connection, business_id, context, product)
    # Check owner embedding metadata only for the explicit hybrid precondition.
    status = None
    if request.signal_policy == "require_hybrid":
        status = (await embeddings.status(connection, business_id, product_id)).status
    return MatchProduct(context, attributes, status)


async def catalogue_attributes(
    connection: Connection,
    business_id: UUID,
    context: market.ProductContext,
    product: dict,
) -> Attributes:
    confirmed = await service.many(
        connection,
        """
        SELECT DISTINCT a.confirmed_values #>> '{pattern,value}' AS pattern
        FROM product_ai.analyses AS a
        JOIN public.product_images AS i ON (i.business_id, i.product_id, i.id)
            = (a.business_id, a.product_id, a.image_id)
        WHERE a.business_id = %s AND a.product_id = %s AND a.confirmed_revision = %s
            AND a.state = 'succeeded' AND i.state = 'ready'
            AND a.confirmed_values #>> '{pattern,basis}' = 'human_confirmed'
        LIMIT 2
        """,
        (business_id, context.product_id, context.revision),
    )
    pattern = confirmed[0]["pattern"] if len(confirmed) == 1 else None
    return Attributes(
        production_technique=product["production_technique"],
        pattern=pattern.lower() if pattern in get_args(Pattern) else None,
        colours=tuple(sorted(product["colours"])),
        materials=tuple(sorted(product["materials"])),
    )


def candidate_attributes(candidate: market.Candidate) -> Attributes:
    return Attributes(
        production_technique=candidate.craft_technique,
        pattern=candidate.pattern,
        colours=tuple(candidate.colours or ()),
        materials=tuple(candidate.materials or ()),
    )


def require_current_pair(snapshot: MatchProduct) -> None:
    if snapshot.embedding_status == "stale":
        raise service.conflict(
            "STALE_EMBEDDINGS", "Refresh the confirmed product embeddings."
        )
    if snapshot.embedding_status != "current":
        raise service.conflict(
            "EMBEDDINGS_REQUIRED", "Current product embeddings are required."
        )


def compare_field(
    field: MatchField,
    owner: str | tuple[str, ...] | None,
    candidate: str | tuple[str, ...] | None,
) -> AttributeComparison:
    left = {owner} if isinstance(owner, str) else set(owner or ())
    right = {candidate} if isinstance(candidate, str) else set(candidate or ())
    allowed = VOCABULARY[field]
    score = None
    if not left <= allowed or not right <= allowed:
        outcome = "incompatible_vocabulary"
    elif not left:
        outcome = "unknown_artisan"
    elif not right:
        outcome = "unknown_candidate"
    else:
        score = len(left & right) / len(left | right)
        outcome = "matched" if score == 1 else "partial_match" if score else "different"
    return AttributeComparison(
        field=field,
        outcome=outcome,
        artisan_values=sorted(left & allowed),
        candidate_values=sorted(right & allowed),
        similarity=score,
    )


def blend(scores: Mapping[Signal, float]) -> tuple[float | None, dict[Signal, float]]:
    if not scores:
        return None, {}
    if any(
        key not in WEIGHTS or not isfinite(score) or not 0 <= score <= 1
        for key, score in scores.items()
    ):
        raise ValueError("Invalid normalized market similarity")
    denominator = fsum(WEIGHTS[key] for key in scores)
    weights = {key: WEIGHTS[key] / denominator for key in WEIGHTS if key in scores}
    score = fsum(weights[key] * scores[key] for key in weights)
    return round(score, SCORE_PRECISION), weights


def explain(
    product: MatchProduct,
    candidate: market.Candidate,
    checked_at: datetime,
    vectors: VectorInputs | None,
) -> tuple[MatchExplanation, float | None, tuple[MatchField, ...]]:
    evidence = candidate_attributes(candidate)
    comparisons = [
        compare_field(
            field, getattr(product.attributes, field), getattr(evidence, field)
        )
        for field in VOCABULARY
    ]
    compared = {
        row.field: row.similarity for row in comparisons if row.similarity is not None
    }
    scores: dict[Signal, float] = {}
    omitted = []
    if len(compared) >= MIN_FIELDS:
        scores["structured"] = fsum(compared.values()) / len(compared)
    else:
        omitted.append(
            Reason(code="insufficient_structured_coverage", field="structured")
        )
    for modality in ("text", "visual"):
        market_vector = (
            vectors.evidence.get(candidate.observation_id, {}).get(modality)
            if vectors
            else None
        )
        owner_vector = vectors.owner.get(modality) if vectors else None
        if market_vector is None:
            reason = f"{modality}_embedding_missing"
        elif owner_vector is None:
            reason = "product_embedding_missing"
        elif "structured" not in scores:
            reason = "insufficient_structured_coverage"
        else:
            similarity = compatible_cosine(
                owner_vector,
                market_vector,
                product.context,
                candidate,
                modality,
                checked_at,
            )
            if not isinstance(similarity, str):
                scores[modality] = similarity.normalized
                continue
            reason = similarity
        omitted.append(Reason(code=reason, field=modality))
    score, weights = blend(scores)
    return (
        MatchExplanation(
            evidence_mode=candidate.evidence_mode,
            attributes=comparisons,
            comparable_field_count=len(compared),
            minimum_comparable_fields=MIN_FIELDS,
            field_weights={field: 1 / len(compared) for field in compared}
            if scores
            else {},
            modality_values=scores,
            effective_weights=weights,
            excluded_signals=omitted,
        ),
        score,
        tuple(compared),
    )


def ordering(item: MatchItem) -> tuple[float, float, UUID]:
    score = item.ranking_score if item.ranking_score is not None else -1
    return (-score, -item.observed_at.timestamp(), item.listing_id)


def rank(
    result: market.Retrieval,
    product: MatchProduct,
    request: MatchRequest,
    checked_at: datetime,
    *,
    vectors: VectorInputs | None = None,
) -> MatchResponse:
    scope = result.scope
    if scope.product != product.context or scope.query != request:
        raise market.unavailable()
    selected = product.context.comparison_type
    families = defaultdict(list)
    for candidate in result.candidates:
        # Assert the Step 9.2 scope invariant. Scoring never widens a retrieval.
        if (
            selected is None
            or candidate.comparison_type != selected
            or candidate.catalogue_category != product.context.category
            or candidate.target_market != request.target_market
            or candidate.evidence_mode != request.evidence_mode
        ):
            raise market.unavailable()
        explanation, score, fields = explain(product, candidate, checked_at, vectors)
        signals = tuple(explanation.modality_values)
        if request.signal_policy == "require_hybrid" and len(signals) != 3:
            continue
        quote = None
        if (
            candidate.asking_price is not None
            and candidate.currency
            and candidate.offer_kind
        ):
            quote = AskingOffer(
                amount=candidate.asking_price,
                currency=candidate.currency,
                offer_basis=candidate.offer_basis,
                offer_kind=candidate.offer_kind,
                tax_included=candidate.tax_included,
            )
        item = MatchItem(
            rank_in_group=None,
            listing_id=candidate.listing_id,
            observation_id=candidate.observation_id,
            run_id=candidate.run_id,
            source=candidate.source,
            source_category=candidate.source_category,
            mapping_provenance=candidate.mapping_provenance,
            title=candidate.title,
            comparison_type=selected,
            evidence_mode=candidate.evidence_mode,
            target_market=candidate.target_market,
            observed_at=candidate.observed_at,
            observation_age_days=candidate.observation_age_days,
            freshness=candidate.freshness,
            asking_offer=quote,
            price_comparable=candidate.price_exclusion is None,
            price_exclusion=candidate.price_exclusion,
            ranking_score=score,
            explanation=explanation,
        )
        families[fields, signals, "quoted" if quote else "unpriced"].append(item)

    if (
        selected is not None
        and request.signal_policy == "require_hybrid"
        and not families
    ):
        raise service.conflict(
            "EMBEDDINGS_REQUIRED",
            "Compatible market text and visual evidence is required.",
        )
    for items in families.values():
        items.sort(key=ordering)
    ordered = sorted(
        families.items(),
        key=lambda pair: (
            -len(pair[0][1]),
            -len(pair[0][0]),
            pair[0][0],
            pair[0][1],
            ordering(pair[1][0]),
        ),
    )
    groups = []
    remaining = request.limit
    for (fields, signals, pricing), items in ordered:
        displayed = [
            item.model_copy(update={"rank_in_group": index if signals else None})
            for index, item in enumerate(items[:remaining], start=1)
        ]
        groups.append(
            MatchGroup(
                compared_fields=list(fields),
                modalities=list(signals),
                signal_group=SIGNAL_GROUPS[signals],
                pricing_status=pricing,
                items=displayed,
            )
        )
        remaining -= len(displayed)
        if not remaining:
            break

    modalities = {signal for _, signals, _ in families for signal in signals}
    reasons = []
    missing = []
    status = "ok"
    if selected is None:
        field = (
            "comparison_type"
            if product.context.category in market.SOURCE_CATEGORIES
            else "category"
        )
        code = (
            "missing_comparison_type"
            if field == "comparison_type"
            else "unmapped_category"
        )
        missing.append(field)
        reasons.append(Reason(code=code, field=field))
        status = "missing_product_information"
    elif not result.candidates:
        reasons.append(
            Reason(
                code="no_eligible_observations"
                if result.checked_observations
                else "no_authorized_evidence"
            )
        )
        status = "insufficient_evidence"
    elif not result.complete or any(not signals for _, signals, _ in families):
        status = "partial"
    if selected is not None and not result.complete:
        reasons.append(Reason(code="incomplete_coverage"))
    if any(not signals for _, signals, _ in families):
        reasons.append(
            Reason(code="insufficient_structured_coverage", field="structured")
        )
    limitations = ["asking_prices_only", "possible_cross_source_duplicates"]
    if request.evidence_mode == "synthetic_demo":
        limitations.extend(
            ("synthetic_demonstration_only", "unspecified_demo_condition_and_tax")
        )
    return MatchResponse(
        product_id=product.context.product_id,
        product_revision=product.context.revision,
        category=product.context.category,
        evidence_mode=request.evidence_mode,
        target_market=request.target_market,
        currency=request.currency,
        offer_basis=request.offer_basis,
        comparison_type=selected,
        comparison_type_origin=product.context.comparison_type_origin,
        status=status,
        reasons=reasons,
        limitations=limitations,
        config_version=market.CONFIG_VERSION,
        taxonomy_version=market.TAXONOMY_VERSION,
        coverage=MatchCoverage(
            **result.coverage(checked_at).model_dump(exclude={"rights_checked_at"}),
            rights_checked_at=checked_at if selected is not None else None,
        ),
        sources=result.sources(),
        missing_product_criteria=missing,
        modalities=Modalities(
            structured=Modality(status="available")
            if "structured" in modalities
            else Modality(
                status="unavailable",
                reason="insufficient_structured_coverage"
                if result.candidates
                else "no_eligible_observations",
            ),
            text=Modality(status="available")
            if "text" in modalities
            else Modality(status="unavailable", reason="text_embedding_missing"),
            visual=Modality(status="available")
            if "visual" in modalities
            else Modality(status="unavailable", reason="visual_embedding_missing"),
        ),
        ranking_version=RANKING_VERSION,
        groups=groups,
        display_limit=request.limit,
        display_truncated=sum(map(len, families.values())) > request.limit,
    )
