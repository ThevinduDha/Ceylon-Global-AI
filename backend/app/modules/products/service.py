import base64
import binascii
import hashlib
import json
from datetime import datetime
from decimal import Decimal
from uuid import UUID

from psycopg.rows import dict_row

from app.core.profile_database import Connection
from app.schemas.product import (
    DECIMALS,
    ImageOrder,
    ProductDetail,
    ProductInput,
    ProductPage,
    ProductQuery,
    ProductSummary,
    Status,
    canonical_id,
)

INPUT = tuple(ProductInput.model_fields)
INPUT_SQL = ", ".join(INPUT)
PRODUCT_SQL = (
    f"id, {INPUT_SQL}, status, revision, created_at, updated_at, create_fingerprint"
)
IMAGE_SQL = "id, position, width, height, byte_size, content_type, alt_text, created_at"
SORTS = {
    "recently_updated": ("updated_at", "DESC", "<"),
    "newest": ("created_at", "DESC", "<"),
    "oldest": ("created_at", "ASC", ">"),
}


class ProductError(Exception):
    def __init__(self, status: int, code: str, message: str):
        self.status = status
        self.error = (code, message)
        super().__init__(code)


def missing() -> ProductError:
    return ProductError(
        404, "RESOURCE_NOT_FOUND", "The requested resource was not found."
    )


def invalid() -> ProductError:
    return ProductError(422, "VALIDATION_ERROR", "Check the fields and try again.")


def conflict(code: str, message: str) -> ProductError:
    return ProductError(409, code, message)


def fingerprint(value: object) -> bytes:
    canonical = json.dumps(
        value, ensure_ascii=False, sort_keys=True, separators=(",", ":")
    )
    return hashlib.sha256(canonical.encode()).digest()


async def one(connection: Connection, query: str, args: tuple):
    async with connection.cursor(row_factory=dict_row) as cursor:
        await cursor.execute(query, args)
        return await cursor.fetchone()


async def many(connection: Connection, query: str, args: tuple):
    async with connection.cursor(row_factory=dict_row) as cursor:
        await cursor.execute(query, args)
        return await cursor.fetchall()


async def business(connection: Connection, owner: UUID, *, lock: bool) -> UUID:
    if not await one(
        connection, "SELECT id FROM public.profiles WHERE id = %s", (owner,)
    ):
        raise conflict("PROFILE_REQUIRED", "Complete your display profile first.")
    suffix = " FOR NO KEY UPDATE" if lock else ""
    row = await one(
        connection,
        "SELECT id FROM public.business_profiles WHERE owner_profile_id = %s "
        "AND onboarding_completed_at IS NOT NULL" + suffix,
        (owner,),
    )
    if row is None:
        raise conflict("ONBOARDING_REQUIRED", "Complete business onboarding first.")
    return row["id"]


async def owned_product(connection: Connection, business_id: UUID, product_id: UUID):
    result = await one(
        connection,
        f"SELECT {PRODUCT_SQL} FROM public.products WHERE business_id = %s AND id = %s",
        (business_id, product_id),
    )
    if result is None:
        raise missing()
    return result


async def owned_product_context(
    connection: Connection, business_id: UUID, product_id: UUID
):
    row = await one(
        connection,
        "SELECT revision, category, craft_type FROM public.products "
        "WHERE business_id = %s AND id = %s AND status IN ('draft', 'active')",
        (business_id, product_id),
    )
    if row is None:
        raise missing()
    return row


async def ready_images(connection: Connection, business_id: UUID, product_id: UUID):
    return await many(
        connection,
        f"SELECT {IMAGE_SQL}, object_key FROM public.product_images "
        "WHERE business_id = %s AND product_id = %s AND state = 'ready' ORDER BY position",
        (business_id, product_id),
    )


def input_dict(row: dict) -> dict:
    return {
        field: (
            format(row[field], ".2f")
            if field in DECIMALS and row[field] is not None
            else row[field]
        )
        for field in INPUT
    }


def values(product: ProductInput) -> tuple:
    return tuple(
        Decimal(value) if field in DECIMALS and value is not None else value
        for field, value in product.model_dump().items()
    )


async def detail(connection: Connection, business_id: UUID, row: dict) -> ProductDetail:
    images = await ready_images(connection, business_id, row["id"])
    return _detail_model(row, images)


def _detail_model(row: dict, images: list[dict]) -> ProductDetail:
    return ProductDetail.model_validate(
        {
            **row,
            **input_dict(row),
            "primary_image": images[0] if images else None,
            "images": images,
        },
        extra="ignore",
    )


async def read_detail(
    connection: Connection, business_id: UUID, product_id: UUID
) -> ProductDetail:
    row = await one(
        connection,
        f"SELECT {PRODUCT_SQL}, (SELECT coalesce(jsonb_agg(i ORDER BY i.position), '[]'::jsonb) "
        f"FROM (SELECT {IMAGE_SQL} FROM public.product_images WHERE business_id = p.business_id "
        "AND product_id = p.id AND state = 'ready') AS i) AS images "
        "FROM public.products AS p WHERE p.business_id = %s AND p.id = %s",
        (business_id, product_id),
    )
    if row is None:
        raise missing()
    return _detail_model(row, row["images"])


async def create(
    connection: Connection, business_id: UUID, product: ProductInput, key: UUID
):
    digest = fingerprint(
        {
            key: value
            for key, value in product.model_dump().items()
            if key not in ("volume", "volume_unit", "selling_unit") or value is not None
        }
    )
    prior = await one(
        connection,
        f"SELECT {PRODUCT_SQL} FROM public.products WHERE business_id = %s AND create_key = %s",
        (business_id, key),
    )
    if prior:
        if prior["create_fingerprint"] != digest:
            raise conflict(
                "IDEMPOTENCY_CONFLICT", "This key was used for different input."
            )
        return await detail(connection, business_id, prior), False
    placeholders = ", ".join(["%s"] * (len(INPUT) + 3))
    row = await one(
        connection,
        f"INSERT INTO public.products (business_id, create_key, create_fingerprint, {INPUT_SQL}) "
        f"VALUES ({placeholders}) RETURNING {PRODUCT_SQL}",
        (business_id, key, digest, *values(product)),
    )
    return await detail(connection, business_id, row), True


def check_revision(row: dict, expected: int) -> None:
    if row["revision"] != expected:
        raise conflict(
            "PRODUCT_VERSION_CONFLICT",
            "This product has changed. Refresh it and try again.",
        )


def check_editable(row: dict) -> None:
    if row["status"] == "archived":
        raise conflict("PRODUCT_NOT_EDITABLE", "Restore this product to make changes.")


async def replace(connection, business_id, row, product, expected):
    check_revision(row, expected)
    check_editable(row)
    if input_dict(row) != product.model_dump():
        assignments = ", ".join(f"{field} = %s" for field in INPUT)
        row = await one(
            connection,
            f"UPDATE public.products SET {assignments}, revision = revision + 1 "
            f"WHERE business_id = %s AND id = %s RETURNING {PRODUCT_SQL}",
            (*values(product), business_id, row["id"]),
        )
    return await detail(connection, business_id, row)


async def advance(connection: Connection, business_id: UUID, product_id: UUID):
    return await one(
        connection,
        "UPDATE public.products SET revision = revision + 1 "
        f"WHERE business_id = %s AND id = %s RETURNING {PRODUCT_SQL}",
        (business_id, product_id),
    )


async def edition_uses_source(
    connection, business_id, product_id, image_id=None
) -> bool:
    return (
        await one(
            connection,
            "SELECT portfolio_id FROM public.portfolio_publication_assets "
            "WHERE business_id = %s AND product_id = %s AND image_id = coalesce(%s, image_id)",
            (business_id, product_id, image_id),
        )
        is not None
    )


async def change_status(connection, business_id, row, status: Status, expected: int):
    check_revision(row, expected)
    allowed = {
        "draft": {"active", "archived"},
        "active": {"archived"},
        "archived": {"draft"},
    }
    if status != row["status"]:
        if status not in allowed[row["status"]]:
            raise conflict(
                "INVALID_PRODUCT_TRANSITION", "This status change is unavailable."
            )
        row = await one(
            connection,
            "UPDATE public.products SET status = %s, revision = revision + 1 "
            f"WHERE business_id = %s AND id = %s RETURNING {PRODUCT_SQL}",
            (status, business_id, row["id"]),
        )
        if status == "archived":
            # The status trigger maintains the draft and revokes the affected edition.
            await connection.execute(
                "UPDATE public.product_images SET state = 'retired' "
                "WHERE business_id = %s AND product_id = %s AND state = 'pending'",
                (business_id, row["id"]),
            )
    return await detail(connection, business_id, row)


def _cursor_filter(query: ProductQuery) -> str:
    return fingerprint(query.model_dump(exclude={"cursor", "limit"})).hex()


def _read_cursor(query: ProductQuery) -> tuple[datetime, UUID]:
    try:
        token = query.cursor
        assert token is not None
        if not token.isascii() or not all(c.isalnum() or c in "-_" for c in token):
            raise ValueError
        decoded = base64.b64decode(
            token + "=" * (-len(token) % 4), altchars=b"-_", validate=True
        )
        version, filters, when, identity = json.loads(decoded)
        timestamp = datetime.fromisoformat(when)
        if (
            type(version) is not int
            or version != 1
            or filters != _cursor_filter(query)
            or timestamp.utcoffset() is None
        ):
            raise ValueError
        return timestamp, canonical_id(identity)
    except (
        ValueError,
        TypeError,
        AttributeError,
        OverflowError,
        RecursionError,
        binascii.Error,
    ):
        raise invalid() from None


def _encode_cursor(query: ProductQuery, row: dict, column: str) -> str:
    value = [1, _cursor_filter(query), row[column].isoformat(), str(row["id"])]
    return (
        base64.urlsafe_b64encode(json.dumps(value, separators=(",", ":")).encode())
        .decode()
        .rstrip("=")
    )


async def listing(
    connection: Connection, business_id: UUID, query: ProductQuery
) -> ProductPage:
    conditions = ["p.business_id = %s"]
    params: list = [business_id]
    if query.status == "current":
        conditions.append("p.status IN ('draft', 'active')")
    elif query.status != "all":
        conditions.append("p.status = %s")
        params.append(query.status)
    for field in ("category", "craft_type"):
        if value := getattr(query, field):
            conditions.append(f"p.{field} = %s")
            params.append(value)
    if query.q:
        needle = query.q.replace("!", "!!").replace("%", "!%").replace("_", "!_")
        collation = 'COLLATE pg_catalog."und-x-icu"'
        conditions.append(
            f"(p.name {collation} ILIKE %s ESCAPE '!' OR p.description {collation} ILIKE %s ESCAPE '!')"
        )
        params.extend([f"%{needle}%"] * 2)
    column, direction, comparison = SORTS[query.sort]
    if query.cursor is not None:
        conditions.append(f"(p.{column}, p.id) {comparison} (%s, %s)")
        params.extend(_read_cursor(query))
    params.append(query.limit + 1)
    where = " AND ".join(conditions)
    rows = await many(
        connection,
        "SELECT p.id, p.name, p.category, p.craft_type, p.status, p.revision, p.created_at, "
        "p.updated_at, (SELECT to_jsonb(i) FROM "
        f"(SELECT {IMAGE_SQL} FROM public.product_images WHERE business_id = p.business_id "
        "AND product_id = p.id AND state = 'ready' AND position = 0) AS i) AS primary_image "
        f"FROM public.products AS p WHERE {where} ORDER BY p.{column} {direction}, p.id {direction} LIMIT %s",
        tuple(params),
    )
    page = rows[: query.limit]
    return ProductPage(
        items=[ProductSummary.model_validate(row) for row in page],
        next_cursor=_encode_cursor(query, page[-1], column)
        if len(rows) > query.limit
        else None,
    )


async def defer_ranks(connection: Connection) -> None:
    await connection.execute("SET CONSTRAINTS public.product_images_rank DEFERRED")


async def set_rank(connection, business_id, product_id, image_id, position, alt_text):
    await connection.execute(
        "UPDATE public.product_images SET position = %s, alt_text = %s WHERE business_id = %s "
        "AND product_id = %s AND id = %s AND state = 'ready'",
        (position, alt_text, business_id, product_id, image_id),
    )


async def reorder(connection, business_id, row, order: ImageOrder):
    check_revision(row, order.expected_revision)
    check_editable(row)
    images = await ready_images(connection, business_id, row["id"])
    choices = [(UUID(item.image_id), item.alt_text) for item in order.images]
    old = [(item["id"], item["alt_text"]) for item in images]
    ids = {image_id for image_id, _ in choices}
    if len(ids) != len(choices) or ids != {image_id for image_id, _ in old}:
        raise invalid()
    if choices != old:
        await defer_ranks(connection)
        for position, (image_id, alt) in enumerate(choices):
            await set_rank(connection, business_id, row["id"], image_id, position, alt)
        row = await advance(connection, business_id, row["id"])
    return await detail(connection, business_id, row)
