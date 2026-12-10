"""Internal compatibility and cosine scoring for approved market vectors."""

import re
from dataclasses import dataclass
from datetime import datetime
from math import fsum, hypot, isfinite
from uuid import UUID

from app.modules.market_intelligence import Candidate, ProductContext
from app.modules.products.embeddings import PROFILE
from app.schemas.market_intelligence import EvidenceMode, Source
from app.schemas.product_embeddings import EmbeddingProfile, EmbeddingSet, Modality

UNIT_TOLERANCE = 0.0001
SHA256 = re.compile(r"[0-9a-f]{64}")


@dataclass(frozen=True)
class ProductVector:
    # A future vector reader must resolve this pair from product_ai.current_embeddings.
    current_pair: EmbeddingSet
    modality: Modality
    values: tuple[float, ...]


@dataclass(frozen=True)
class VectorRights:
    retained: bool = False
    text_embedding: bool = False
    image_embedding: bool = False
    image_processing: bool = False
    expires_at: datetime | None = None

    def permits(self, modality: Modality, checked_at: datetime) -> bool:
        if not self.retained or (
            self.expires_at is not None
            and (self.expires_at.utcoffset() is None or self.expires_at <= checked_at)
        ):
            return False
        return (
            self.text_embedding
            if modality == "text"
            else self.image_embedding and self.image_processing
        )


@dataclass(frozen=True)
class MarketVector:
    # A future market reader must derive rights and lineage from the approved projection.
    profile: EmbeddingProfile
    modality: Modality
    values: tuple[float, ...]
    source: Source
    evidence_mode: EvidenceMode
    listing_id: UUID
    observation_id: UUID
    run_id: UUID
    content_sha256: str
    rights: VectorRights


@dataclass(frozen=True)
class Cosine:
    raw: float
    normalized: float


def compatible_cosine(
    owner: ProductVector,
    evidence: MarketVector,
    product: ProductContext,
    candidate: Candidate,
    modality: Modality,
    checked_at: datetime,
) -> Cosine | str:
    pair = owner.current_pair
    if (
        pair.product_id != product.product_id
        or pair.product_revision != product.revision
    ):
        return "stale_product_embedding"
    if (
        pair.profile != PROFILE
        or evidence.profile != PROFILE
        or owner.modality != modality
        or evidence.modality != modality
    ):
        return "incompatible_profile"
    if (
        evidence.source != candidate.source
        or evidence.evidence_mode != candidate.evidence_mode
        or evidence.listing_id != candidate.listing_id
        or evidence.run_id != candidate.run_id
        or evidence.observation_id != candidate.observation_id
        or not SHA256.fullmatch(evidence.content_sha256)
    ):
        return "incompatible_vector_provenance"
    if not evidence.rights.permits(modality, checked_at):
        return "embedding_rights_unavailable"
    if any(
        len(vector) != PROFILE.dimension or not all(map(isfinite, vector))
        for vector in (owner.values, evidence.values)
    ):
        return "invalid_embedding"
    left_norm, right_norm = hypot(*owner.values), hypot(*evidence.values)
    if any(abs(norm - 1) > UNIT_TOLERANCE for norm in (left_norm, right_norm)):
        return "invalid_embedding"
    dot = fsum(
        left * right for left, right in zip(owner.values, evidence.values, strict=True)
    )
    raw = max(-1.0, min(1.0, dot / (left_norm * right_norm)))
    return Cosine(raw, (raw + 1) / 2)
