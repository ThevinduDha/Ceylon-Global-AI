"""Approve a saved preview, write one immutable edition, and read it anonymously."""

import base64
import hashlib
import hmac
import json
import secrets
from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4

from psycopg.types.json import Jsonb
from pydantic import SecretStr, ValidationError

from app.core.profile_database import Connection, ProfileDatabaseError
from app.modules import portfolio
from app.modules.products import service
from app.schemas.portfolio import (
    Portfolio,
    PortfolioDiscovery,
    PortfolioPreview,
    PortfolioPublish,
    PreviewCandidate,
    PublicImage,
    PublicItem,
    PublicPortfolio,
)

PROJECTION_VERSION = 1
APPROVAL_LIFETIME = timedelta(minutes=15)


def _signature(
    key: SecretStr,
    owner: UUID,
    portfolio_id: UUID,
    preview: PortfolioPreview,
    claims: bytes,
):
    secret = key.get_secret_value().encode()
    if len(secret) < 32:
        raise ProfileDatabaseError("Publication signing is unavailable")
    message = (
        b"cgai-portfolio-preview-v1\0"
        + owner.bytes
        + portfolio_id.bytes
        + preview.revision.to_bytes(4, "big")
        + portfolio.candidate_fingerprint(preview.candidate)
        + claims
    )
    return hmac.digest(secret, message, "sha256")


def approve_preview(
    preview: PortfolioPreview,
    key: SecretStr,
    owner: UUID,
    portfolio_id: UUID,
    *,
    now: datetime,
) -> PortfolioPreview:
    if preview.issues:
        return preview
    expires = int((now + APPROVAL_LIFETIME).timestamp())
    claims = expires.to_bytes(8, "big") + secrets.token_bytes(16)
    proof = base64.urlsafe_b64encode(
        claims + _signature(key, owner, portfolio_id, preview, claims)
    )
    return preview.model_copy(
        update={
            "approval_token": proof.rstrip(b"=").decode("ascii"),
            "expires_at": datetime.fromtimestamp(expires, timezone.utc),
        }
    )


def _verify(
    token: str,
    preview: PortfolioPreview,
    key: SecretStr,
    owner: UUID,
    portfolio_id: UUID,
    now: datetime,
):
    proof = base64.urlsafe_b64decode(token + "=")
    claims, signature = proof[:24], proof[24:]
    if (
        base64.urlsafe_b64encode(proof).rstrip(b"=").decode() != token
        or now.timestamp() >= int.from_bytes(claims[:8], "big")
        or not hmac.compare_digest(
            signature, _signature(key, owner, portfolio_id, preview, claims)
        )
    ):
        raise service.conflict(
            "PREVIEW_STALE", "Review the latest preview before publishing."
        )


def _snapshot(
    candidate: PreviewCandidate, slug: str
) -> tuple[PublicPortfolio, dict[UUID, UUID]]:
    assets: dict[UUID, PublicImage] = {}
    items: list[PublicItem] = []
    for item in candidate.items:
        assert item.image is not None
        image = PublicImage(
            asset_id=uuid4(),
            width=item.image.width,
            height=item.image.height,
            alt_text=item.image.alt_text,
        )
        assets[item.image.image_id] = image
        items.append(
            PublicItem(
                name=item.name,
                description=item.description,
                category=item.category,
                craft_type=item.craft_type,
                image=image,
            )
        )
    assert candidate.title and candidate.introduction and candidate.cover_image
    return PublicPortfolio(
        slug=slug,
        title=candidate.title,
        introduction=candidate.introduction,
        business_name=candidate.business_name,
        contact=candidate.contact,
        cover_image=assets[candidate.cover_image.image_id],
        items=items,
    ), {source: image.asset_id for source, image in assets.items()}


def _check_revision(current: dict, expected: int) -> None:
    if current["revision"] != expected:
        raise service.conflict(
            "PORTFOLIO_VERSION_CONFLICT",
            "This portfolio has changed. Review the saved draft.",
        )


async def _delete_edition(
    connection: Connection, business_id: UUID, portfolio_id: UUID
) -> None:
    await connection.execute(
        "DELETE FROM public.portfolio_publications WHERE business_id = %s AND portfolio_id = %s",
        (business_id, portfolio_id),
    )


async def _advance(
    connection: Connection, business_id: UUID, portfolio_id: UUID
) -> Portfolio:
    await connection.execute(
        "UPDATE public.portfolios SET revision = revision + 1 WHERE business_id = %s AND id = %s",
        (business_id, portfolio_id),
    )
    return await portfolio.read(connection, business_id)


async def publish(
    connection: Connection,
    business_id: UUID,
    owner: UUID,
    request: PortfolioPublish,
    key: SecretStr,
) -> Portfolio:
    """Called within the same business lock as draft, product and image writes."""
    rows = await portfolio.load_rows(connection, business_id)
    current = rows[0]
    portfolio_id = current["id"]
    token_digest = hashlib.sha256(request.approval_token.encode("ascii")).digest()
    if current[
        "approved_revision"
    ] == request.expected_revision and hmac.compare_digest(
        current["approval_digest"], token_digest
    ):
        return await portfolio.read(connection, business_id)
    _check_revision(current, request.expected_revision)
    preview = portfolio.project(rows)
    if preview.issues:
        raise service.conflict(
            "PORTFOLIO_NOT_READY", "Complete the portfolio before publishing."
        )
    _verify(
        request.approval_token,
        preview,
        key,
        owner,
        portfolio_id,
        datetime.now(timezone.utc),
    )
    snapshot, assets = _snapshot(preview.candidate, current["slug"])
    await _delete_edition(connection, business_id, portfolio_id)
    await connection.execute(
        """INSERT INTO public.portfolio_publications
           (business_id, portfolio_id, slug, projection_version, projection,
            candidate_fingerprint, approved_revision, approval_digest, asset_count)
           VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
        (
            business_id,
            portfolio_id,
            snapshot.slug,
            PROJECTION_VERSION,
            Jsonb(snapshot.model_dump(mode="json")),
            portfolio.candidate_fingerprint(preview.candidate),
            preview.revision,
            token_digest,
            len(assets),
        ),
    )
    async with connection.cursor() as cursor:
        await cursor.executemany(
            """INSERT INTO public.portfolio_publication_assets
               (business_id, portfolio_id, asset_id, product_id, image_id, object_key, byte_size)
               VALUES (%s,%s,%s,%s,%s,%s,%s)""",
            [
                (
                    business_id,
                    portfolio_id,
                    assets[row["image_id"]],
                    row["product_id"],
                    row["image_id"],
                    row["object_key"],
                    row["byte_size"],
                )
                for row in rows
            ],
        )
    return await _advance(connection, business_id, portfolio_id)


async def unpublish(
    connection: Connection, business_id: UUID, expected: int
) -> Portfolio:
    current = (await portfolio.load_rows(connection, business_id))[0]
    _check_revision(current, expected)
    if current["published_at"] is None:
        return await portfolio.read(connection, business_id)
    await _delete_edition(connection, business_id, current["id"])
    return await _advance(connection, business_id, current["id"])


async def change_discovery(
    connection: Connection, business_id: UUID, request: PortfolioDiscovery
) -> Portfolio:
    current = (await portfolio.load_rows(connection, business_id))[0]
    _check_revision(current, request.expected_revision)
    if current["published_at"] is None:
        raise service.conflict("PORTFOLIO_NOT_READY", "Publish a showcase first.")
    if current["discoverable"] == request.discoverable:
        return await portfolio.read(connection, business_id)
    await connection.execute(
        """UPDATE public.portfolio_publications SET discoverable = %s
           WHERE business_id = %s AND portfolio_id = %s""",
        (request.discoverable, business_id, current["id"]),
    )
    return await _advance(connection, business_id, current["id"])


def public_missing() -> service.ProductError:
    return service.ProductError(
        404, "PUBLIC_NOT_FOUND", "This showcase is unavailable."
    )


async def public_edition(
    connection: Connection, slug: str
) -> tuple[PublicPortfolio, dict[UUID, tuple[str, int]]]:
    rows = await service.many(
        connection,
        """SELECT p.projection_version, p.projection, p.asset_count, a.asset_id, a.object_key, a.byte_size
           FROM public.portfolio_publications p LEFT JOIN public.portfolio_publication_assets a
             ON a.portfolio_id = p.portfolio_id
           WHERE p.slug = %s""",
        (slug,),
    )
    if not rows or rows[0]["projection_version"] != PROJECTION_VERSION:
        raise public_missing()
    try:
        edition = PublicPortfolio.model_validate_json(json.dumps(rows[0]["projection"]))
    except (ValidationError, ValueError, TypeError):
        raise public_missing() from None
    assets = {row["asset_id"]: (row["object_key"], row["byte_size"]) for row in rows}
    if (
        edition.slug != slug
        or len(assets) != len(rows)
        or len(assets) != rows[0]["asset_count"]
        or set(assets) != {item.image.asset_id for item in edition.items}
    ):
        raise public_missing()
    return edition, assets
