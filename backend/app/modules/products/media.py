import asyncio
import hashlib
from collections.abc import Callable
from contextlib import AbstractAsyncContextManager
from typing import NamedTuple
from uuid import UUID

from starlette.concurrency import run_in_threadpool

from app.core.product_storage import ProductStorage, StorageFailure
from app.core.profile_database import Connection
from app.modules.products import service
from app.modules.products.processing import NormalizedImage, normalize_image
from app.schemas.product import ImageMutation

Scope = Callable[[], AbstractAsyncContextManager[tuple[Connection, UUID]]]


class Upload(NamedTuple):
    data: bytes
    revision: int
    alt_text: str | None
    key: UUID
    target: UUID | None


async def lookup_ready(connection, business_id, product_id, image_id):
    row = await service.one(
        connection,
        "SELECT id, position, object_key, byte_size FROM public.product_images "
        "WHERE business_id = %s AND product_id = %s AND id = %s AND state = 'ready'",
        (business_id, product_id, image_id),
    )
    if row is None:
        raise service.missing()
    return row


async def retire(connection, business_id, product_id, image_id, state):
    await connection.execute(
        "UPDATE public.product_images SET state = 'retired', position = NULL "
        "WHERE business_id = %s AND product_id = %s AND id = %s AND state = %s",
        (business_id, product_id, image_id, state),
    )


async def remove(connection, business_id, row, image_id, expected):
    target = await lookup_ready(connection, business_id, row["id"], image_id)
    service.check_revision(row, expected)
    service.check_editable(row)
    unpublished = await service.edition_uses_source(
        connection, business_id, row["id"], image_id
    )
    await retire(connection, business_id, row["id"], image_id, "ready")
    await service.defer_ranks(connection)
    await connection.execute(
        "UPDATE public.product_images SET position = position - 1 "
        "WHERE business_id = %s AND product_id = %s AND state = 'ready' AND position > %s",
        (business_id, row["id"], target["position"]),
    )
    updated = await service.advance(connection, business_id, row["id"])
    return await service.detail(connection, business_id, updated), unpublished


def pending() -> service.ProductError:
    return service.conflict(
        "REQUEST_IN_PROGRESS", "Another upload is still being resolved."
    )


def obsolete() -> service.ProductError:
    return service.conflict(
        "REQUEST_NO_LONGER_APPLICABLE", "Refresh the product before uploading again."
    )


async def preflight(connection, business_id, row, upload, digest):
    product_id = row["id"]
    prior = await service.one(
        connection,
        "SELECT id, state, request_fingerprint, portfolio_unpublished, "
        "lease_expires_at > clock_timestamp() AS live FROM public.product_images "
        "WHERE business_id = %s AND product_id = %s AND upload_key = %s",
        (business_id, product_id, upload.key),
    )
    if prior:
        if prior["request_fingerprint"] != digest:
            raise service.conflict(
                "IDEMPOTENCY_CONFLICT", "This key was used for different input."
            )
        if prior["state"] == "ready":
            return ImageMutation(
                product=await service.detail(connection, business_id, row),
                image_id=prior["id"],
                portfolio_unpublished=prior["portfolio_unpublished"],
            )
        raise pending() if prior["state"] == "pending" and prior["live"] else obsolete()

    if upload.target:
        await lookup_ready(connection, business_id, product_id, upload.target)
    service.check_revision(row, upload.revision)
    service.check_editable(row)
    if not upload.target:
        images = await service.ready_images(connection, business_id, product_id)
        if len(images) == 6:
            raise service.conflict(
                "IMAGE_LIMIT_REACHED", "A product can have six images."
            )
    if await service.one(
        connection,
        "SELECT id FROM public.product_images WHERE business_id = %s AND product_id = %s "
        "AND state = 'pending' AND lease_expires_at > clock_timestamp()",
        (business_id, product_id),
    ):
        raise pending()
    return None


async def reserve(
    connection, business_id, row, upload, digest, normalized: NormalizedImage
):
    await connection.execute(
        "UPDATE public.product_images SET state = 'retired' WHERE business_id = %s AND product_id = %s "
        "AND state = 'pending' AND lease_expires_at <= clock_timestamp()",
        (business_id, row["id"]),
    )
    return await service.one(
        connection,
        "INSERT INTO public.product_images (business_id, product_id, upload_key, request_fingerprint, "
        "reservation_revision, replaces_id, width, height, byte_size, alt_text) "
        "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id, object_key",
        (
            business_id,
            row["id"],
            upload.key,
            digest,
            upload.revision,
            upload.target,
            normalized.width,
            normalized.height,
            len(normalized.data),
            upload.alt_text,
        ),
    )


async def finalize(connection, business_id, row, upload, reservation):
    product_id = row["id"]
    candidate = await service.one(
        connection,
        "SELECT id, state, lease_expires_at > clock_timestamp() AS live "
        "FROM public.product_images WHERE business_id = %s AND product_id = %s AND id = %s",
        (business_id, product_id, reservation["id"]),
    )
    if candidate is None or candidate["state"] != "pending":
        return obsolete()
    if (
        not candidate["live"]
        or row["revision"] != upload.revision
        or row["status"] == "archived"
    ):
        await retire(connection, business_id, product_id, reservation["id"], "pending")
        if row["revision"] != upload.revision:
            return service.conflict(
                "PRODUCT_VERSION_CONFLICT", "This product changed during upload."
            )
        return obsolete()

    unpublished = False
    if upload.target:
        target = await lookup_ready(connection, business_id, product_id, upload.target)
        position = target["position"]
        unpublished = await service.edition_uses_source(
            connection, business_id, product_id, upload.target
        )
        await retire(connection, business_id, product_id, upload.target, "ready")
    else:
        position = len(await service.ready_images(connection, business_id, product_id))
    await connection.execute(
        "UPDATE public.product_images SET state = 'ready', position = %s, portfolio_unpublished = %s "
        "WHERE business_id = %s AND product_id = %s AND id = %s AND state = 'pending'",
        (position, unpublished, business_id, product_id, reservation["id"]),
    )
    updated = await service.advance(connection, business_id, product_id)
    return ImageMutation(
        product=await service.detail(connection, business_id, updated),
        image_id=reservation["id"],
        portfolio_unpublished=unpublished,
    )


async def upload_image(
    scope: Scope,
    storage: ProductStorage,
    product_id: UUID,
    upload: Upload,
    decode_slots: asyncio.Semaphore,
):
    digest = service.fingerprint(
        [
            str(upload.target) if upload.target else None,
            upload.revision,
            upload.alt_text,
            hashlib.sha256(upload.data).hexdigest(),
        ]
    )
    async with scope() as (connection, business_id):
        row = await service.owned_product(connection, business_id, product_id)
        prior = await preflight(connection, business_id, row, upload, digest)
    if prior:
        return prior, False

    async with decode_slots:
        normalized = await run_in_threadpool(normalize_image, upload.data)
    async with scope() as (connection, business_id):
        row = await service.owned_product(connection, business_id, product_id)
        prior = await preflight(connection, business_id, row, upload, digest)
        if prior:
            return prior, False
        reservation = await reserve(
            connection, business_id, row, upload, digest, normalized
        )

    try:
        await storage.upload(reservation["object_key"], normalized.data)
    except StorageFailure as error:
        if error.definitive:
            async with scope() as (connection, business_id):
                await retire(
                    connection, business_id, product_id, reservation["id"], "pending"
                )
        raise

    # An interruption or lost commit acknowledgement leaves the durable record
    # for a retry or reconciliation. In particular, never delete on uncertainty.
    async with scope() as (connection, business_id):
        row = await service.owned_product(connection, business_id, product_id)
        result = await finalize(connection, business_id, row, upload, reservation)
    if isinstance(result, service.ProductError):
        raise result
    return result, True
