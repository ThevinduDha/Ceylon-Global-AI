from datetime import datetime
from typing import Literal
from uuid import UUID

from app.schemas.product import Revision, StrictModel
from app.schemas.product_ai import Version

Modality = Literal["visual", "text"]


class EmbeddingRefresh(StrictModel):
    analysis_id: str
    expected_revision: Revision


class EmbeddingProfile(StrictModel):
    id: Version
    model_id: Version
    model_revision: Version
    weight_sha256: Version
    dimension: Literal[512]
    preprocessing_version: Version
    text_version: Version
    runtime_version: Version
    normalization_version: Version


class EmbeddingReference(StrictModel):
    id: UUID
    created_at: datetime


class EmbeddingSet(StrictModel):
    product_id: UUID
    product_revision: Revision
    analysis_id: UUID
    image_id: UUID
    profile: EmbeddingProfile
    visual: EmbeddingReference
    text: EmbeddingReference


class EmbeddingStatus(StrictModel):
    status: Literal["current", "missing", "stale"]
    product_revision: Revision
    embeddings: EmbeddingSet | None = None
