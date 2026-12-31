"""Owner-scoped immutable embedding pairs and exact compatible retrieval."""

import hashlib
import json
from dataclasses import dataclass
from typing import get_args
from uuid import UUID

from app.modules.products import analysis, hybrid_vision, service
from app.modules.products.preprocessing import CLIP_VERSION, ImageSnapshot
from app.schemas.product import Category, Colour, Craft
from app.schemas.product_ai import Pattern, ProductType
from app.schemas.product_embeddings import (
    EmbeddingProfile,
    EmbeddingSet,
    EmbeddingStatus,
    Modality,
)
from scripts.product_clip_protocol import (
    CPU_PROVIDER,
    DIMENSION,
    PAIR_PROFILE,
    TEXT_LIMIT,
)

TABLE = "product_ai.embeddings"
CURRENT = "product_ai.current_embeddings"
PROFILE = EmbeddingProfile(
    id=PAIR_PROFILE,
    model_id=hybrid_vision.MODEL_ID,
    model_revision=hybrid_vision.MODEL_REVISION,
    weight_sha256=hybrid_vision.ARTIFACTS["model.safetensors"][1],
    dimension=DIMENSION,
    preprocessing_version=CLIP_VERSION,
    text_version="confirmed-catalogue-en-v1",
    runtime_version="transformers-4.57.6-torch-2.10.0-cu126-fp32-sdpa",
    normalization_version="l2-fp32-v1",
)


def unavailable() -> service.ProductError:
    return service.ProductError(
        503, "EMBEDDING_UNAVAILABLE", "Product embeddings are temporarily unavailable."
    )


def canonical_text(confirmed: dict) -> str:
    """Render only confirmed closed codes. Withdraw on an empty or invalid input."""
    fields = (
        ("category", Category),
        ("craft_type", Craft),
        ("product_type", ProductType),
        ("pattern", Pattern),
        ("colours", Colour),
    )
    parts = []
    for field, vocabulary in fields:
        if field not in confirmed:
            continue
        review = confirmed[field]
        if not isinstance(review, dict):
            raise service.conflict(
                "EMBEDDING_TEXT_UNAVAILABLE",
                "Confirm supported catalogue fields first.",
            )
        value = review.get("value")
        values = value if field == "colours" else [value]
        if (
            review.get("basis") != "human_confirmed"
            or not isinstance(values, list)
            or not 1 <= len(values) <= (8 if field == "colours" else 1)
            or any(item not in get_args(vocabulary) for item in values)
            or len(set(values)) != len(values)
        ):
            raise service.conflict(
                "EMBEDDING_TEXT_UNAVAILABLE",
                "Confirm supported catalogue fields first.",
            )
        rendered = ", ".join(item.lower().replace("_", " ") for item in sorted(values))
        parts.append(f"{field.replace('_', ' ')}: {rendered}")
    text = "textile product; " + "; ".join(parts)
    if not parts or len(text.encode()) > TEXT_LIMIT:
        raise service.conflict(
            "EMBEDDING_TEXT_UNAVAILABLE", "Confirm supported catalogue fields first."
        )
    return text


@dataclass(frozen=True, slots=True)
class Source:
    analysis_id: UUID
    snapshot: ImageSnapshot
    object_key: str
    visual_hash: bytes
    text: str

    @property
    def text_hash(self) -> bytes:
        return hashlib.sha256(self.text.encode()).digest()


async def source_for(
    connection, business_id: UUID, product_id: UUID, analysis_id: UUID, revision: int
) -> Source:
    product = await service.owned_product(connection, business_id, product_id)
    if product["status"] == "archived":
        raise service.conflict("PRODUCT_NOT_EDITABLE", "The product is archived.")
    if product["revision"] != revision:
        raise service.conflict(
            "PRODUCT_VERSION_CONFLICT", "Refresh the product and try again."
        )
    analysis.require_textile_scope(product)
    row = await analysis.find(connection, business_id, product_id, analysis_id)
    if (
        row["state"] != "succeeded"
        or row["confirmed_at"] is None
        or row["confirmed_revision"] != revision
    ):
        raise analysis.stale(
            "Confirm an analysis for the current product revision first."
        )
    photo = await analysis.image(connection, business_id, product_id, row["image_id"])
    if not photo or photo["state"] != "ready":
        raise service.conflict("IMAGE_NOT_READY", "The selected image is not ready.")
    model = row["model"]
    if model.get("provider") == CPU_PROVIDER:
        raise unavailable()
    preparation = model.get("image_preparation", {})
    if (
        model.get("provider") != "local-openclip-hybrid"
        or model.get("model_id") != PROFILE.model_id
        or model.get("model_revision") != PROFILE.model_revision
        or preparation.get("processor_profile") != PROFILE.preprocessing_version
    ):
        raise analysis.stale(
            "Confirm an analysis with the current embedding profile first."
        )
    try:
        visual_hash = bytes.fromhex(preparation.get("clip_sha256", ""))
    except (TypeError, ValueError):
        raise analysis.stale("The confirmed image preparation is invalid.") from None
    if len(visual_hash) != 32:
        raise analysis.stale("The confirmed image preparation is invalid.")
    return Source(
        analysis_id,
        ImageSnapshot(
            business_id,
            product_id,
            revision,
            photo["id"],
            photo["width"],
            photo["height"],
            photo["byte_size"],
            bytes(row["image_sha256"]),
        ),
        photo["object_key"],
        visual_hash,
        canonical_text(row["confirmed_values"]),
    )


def _pair(rows) -> EmbeddingSet:
    first = rows[0]
    return EmbeddingSet.model_validate(
        {
            "product_id": first["product_id"],
            "product_revision": first["product_revision"],
            "analysis_id": first["analysis_id"],
            "image_id": first["image_id"],
            "profile": PROFILE,
            **{
                row["modality"]: {"id": row["id"], "created_at": row["created_at"]}
                for row in rows
            },
        }
    )


async def existing(connection, source: Source) -> EmbeddingSet | None:
    snapshot = source.snapshot
    rows = await service.many(
        connection,
        f"""SELECT id, product_id, product_revision, image_id,
        analysis_id, modality, created_at, image_sha256, input_sha256 FROM {CURRENT}
        WHERE business_id=%s AND product_id=%s AND analysis_id=%s AND product_revision=%s AND profile_id=%s""",
        (
            snapshot.business_id,
            snapshot.product_id,
            source.analysis_id,
            snapshot.product_revision,
            PROFILE.id,
        ),
    )
    if not rows:
        return None
    hashes = {"visual": source.visual_hash, "text": source.text_hash}
    if any(
        row["image_sha256"] != snapshot.expected_sha256
        or row["input_sha256"] != hashes[row["modality"]]
        for row in rows
    ):
        raise unavailable()
    return _pair(rows)


async def persist(
    connection, source: Source, vectors: hybrid_vision.WorkerEmbeddings
) -> EmbeddingSet:
    # Revalidate at the write boundary even when an encoder is replaced or mocked.
    vectors = hybrid_vision.WorkerEmbeddings.model_validate(vectors.model_dump())
    s = source.snapshot
    rows = await service.many(
        connection,
        f"""INSERT INTO {TABLE}
        (business_id, product_id, image_id, analysis_id, product_revision, profile_id,
         image_sha256, modality, input_sha256, embedding)
        SELECT %s, %s, %s, %s, %s, %s, %s, input.*
        FROM (VALUES ('visual', %s::bytea, %s::extensions.vector),
                     ('text', %s::bytea, %s::extensions.vector)) AS input(modality, sha, vec)
        RETURNING id,product_id,product_revision,image_id,analysis_id,modality,created_at""",
        (
            s.business_id,
            s.product_id,
            s.image_id,
            source.analysis_id,
            s.product_revision,
            PROFILE.id,
            s.expected_sha256,
            source.visual_hash,
            json.dumps(vectors.visual),
            source.text_hash,
            json.dumps(vectors.text),
        ),
    )
    return _pair(rows)


async def status(connection, business_id: UUID, product_id: UUID) -> EmbeddingStatus:
    product = await service.owned_product(connection, business_id, product_id)
    rows = await service.many(
        connection,
        f"""WITH eligible AS (
        SELECT id, product_id, product_revision, image_id, analysis_id, modality, created_at
        FROM {CURRENT} WHERE business_id=%s AND product_id=%s AND profile_id=%s
          AND product_revision=%s
    ) SELECT * FROM eligible WHERE analysis_id=(
        SELECT analysis_id FROM eligible ORDER BY created_at DESC,id DESC LIMIT 1)""",
        (business_id, product_id, PROFILE.id, product["revision"]),
    )
    if rows:
        return EmbeddingStatus(
            status="current",
            product_revision=product["revision"],
            embeddings=_pair(rows),
        )
    past = await service.one(
        connection,
        f"SELECT id FROM {TABLE} WHERE business_id=%s AND product_id=%s LIMIT 1",
        (business_id, product_id),
    )
    return EmbeddingStatus(
        status="stale" if past else "missing", product_revision=product["revision"]
    )


async def similar(
    connection,
    business_id: UUID,
    source_id: UUID,
    target_modality: Modality,
    limit: int = 10,
):
    """Exact cosine similarity within the owner's authorized current vector space."""
    if (
        type(limit) is not int
        or not 1 <= limit <= 20
        or target_modality not in ("visual", "text")
    ):
        raise ValueError("Invalid similarity limit or modality")
    return await service.many(
        connection,
        f"""SELECT c.id,c.product_id,c.product_revision,c.analysis_id,
        c.image_id,c.modality, 1 - (c.embedding OPERATOR(extensions.<=>) q.embedding) AS similarity
        FROM {CURRENT} q JOIN {CURRENT} c ON c.business_id=q.business_id AND c.profile_id=q.profile_id
        WHERE q.business_id=%s AND q.profile_id=%s AND q.id=%s AND c.modality=%s AND c.id<>q.id
        ORDER BY c.embedding OPERATOR(extensions.<=>) q.embedding,c.id LIMIT %s""",
        (business_id, PROFILE.id, source_id, target_modality, limit),
    )
