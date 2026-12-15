"""Owner-bound private portfolio draft and preview."""

from uuid import UUID

from psycopg.types.json import Jsonb

from app.core.profile_database import Connection
from app.modules.products import service
from app.schemas.portfolio import (
    Portfolio,
    PortfolioContact,
    PortfolioInput,
    PortfolioItem,
    PortfolioPreview,
    PortfolioUpdate,
    PreviewCandidate,
    PreviewImage,
    PreviewIssue,
    PreviewItem,
    PublicationStatus,
)

DRAFT_COLUMNS = (
    "id, title, introduction, cover_image_id, revision, created_at, updated_at"
)


async def read(connection: Connection, business_id: UUID) -> Portfolio:
    rows = await load_rows(connection, business_id)
    fields = {key: rows[0][key] for key in DRAFT_COLUMNS.split(", ")}
    first = rows[0]
    publication = None
    if first["published_at"] is not None:
        publication = PublicationStatus(
            slug=first["slug"],
            published_at=first["published_at"],
            discoverable=first.get("discoverable", False),
            has_unpublished_changes=(
                candidate_fingerprint(project(rows).candidate)
                != first["candidate_fingerprint"]
            ),
        )
    return Portfolio(
        **fields,
        contact=first.get("contact"),
        publication=publication,
        items=[
            PortfolioItem(
                product_id=r["selected_product"], image_id=r["selected_image"]
            )
            for r in rows
            if r["selected_product"] is not None
        ],
    )


async def initialize(connection: Connection, business_id: UUID):
    for _ in range(4):
        row = await service.one(
            connection,
            "INSERT INTO public.portfolios (business_id) VALUES (%s) "
            "ON CONFLICT DO NOTHING RETURNING id",
            (business_id,),
        )
        try:
            return await read(connection, business_id), row is not None
        except service.ProductError as exc:
            if exc.status != 404:
                raise
    raise service.ProductError(
        503, "SERVICE_UNAVAILABLE", "Portfolio setup is unavailable."
    )


async def validate_sources(
    connection: Connection, business_id: UUID, draft: PortfolioInput
):
    products = await service.many(
        connection,
        "SELECT id, status FROM public.products WHERE business_id = %s AND id = ANY(%s)",
        (business_id, [item.product_id for item in draft.items]),
    )
    images = await service.many(
        connection,
        "SELECT id, product_id, state FROM public.product_images "
        "WHERE business_id = %s AND id = ANY(%s)",
        (business_id, [item.image_id for item in draft.items if item.image_id]),
    )
    image_by_id = {image["id"]: image for image in images}
    if len(products) != len(draft.items) or any(
        item.image_id is not None and item.image_id not in image_by_id
        for item in draft.items
    ):
        raise service.missing()
    if any(product["status"] != "active" for product in products):
        raise service.invalid()
    for item in draft.items:
        if item.image_id is not None:
            image = image_by_id[item.image_id]
            if image["product_id"] != item.product_id or image["state"] != "ready":
                raise service.invalid()


async def update(connection: Connection, business_id: UUID, change: PortfolioUpdate):
    current = await read(connection, business_id)
    if current.revision != change.expected_revision:
        raise service.conflict(
            "PORTFOLIO_VERSION_CONFLICT",
            "This portfolio has changed. Review the saved draft.",
        )
    draft = change.portfolio
    if "contact" not in draft.model_fields_set:
        draft = draft.model_copy(update={"contact": current.contact})
    await validate_sources(connection, business_id, draft)
    if draft.model_dump() == current.model_dump(
        include=set(PortfolioInput.model_fields)
    ):
        return current
    await connection.execute(
        "DELETE FROM public.portfolio_items WHERE business_id = %s AND portfolio_id = %s",
        (business_id, current.id),
    )
    if draft.items:
        async with connection.cursor() as cursor:
            await cursor.executemany(
                "INSERT INTO public.portfolio_items "
                "(business_id, portfolio_id, product_id, image_id, position) "
                "VALUES (%s, %s, %s, %s, %s)",
                [
                    (business_id, current.id, item.product_id, item.image_id, rank)
                    for rank, item in enumerate(draft.items)
                ],
            )
    await connection.execute(
        "UPDATE public.portfolios SET title = %s, introduction = %s, "
        "cover_image_id = %s, contact = %s, revision = revision + 1 WHERE business_id = %s AND id = %s "
        "AND revision = %s",
        (
            draft.title,
            draft.introduction,
            draft.cover_image_id,
            serialize_contact(draft.contact),
            business_id,
            current.id,
            change.expected_revision,
        ),
    )
    return await read(connection, business_id)


def serialize_contact(contact: PortfolioContact | None) -> Jsonb | None:
    if contact is None:
        return None
    return Jsonb(contact.model_dump(exclude_none=True))


def project(rows: list[dict]) -> PortfolioPreview:
    if not rows:
        raise service.missing()
    first = rows[0]
    items: list[PreviewItem] = []
    issues: list[PreviewIssue] = []
    cover = None
    if first["title"] is None:
        issues.append(PreviewIssue(code="TITLE_REQUIRED"))
    if first["introduction"] is None:
        issues.append(PreviewIssue(code="INTRODUCTION_REQUIRED"))
    for row in rows:
        if row["product_id"] is None:
            continue
        image = None
        if row["image_id"] is None:
            issues.append(
                PreviewIssue(code="ITEM_IMAGE_REQUIRED", product_id=row["product_id"])
            )
        else:
            image = PreviewImage(
                **{field: row[field] for field in PreviewImage.model_fields}
            )
            if image.image_id == first["cover_image_id"]:
                cover = image
        items.append(
            PreviewItem(
                name=row["name"],
                description=row["description"],
                category=row["category"],
                craft_type=row["craft_type"],
                image=image,
            )
        )
    if not items:
        issues.append(PreviewIssue(code="PRODUCT_REQUIRED"))
    if cover is None:
        issues.append(PreviewIssue(code="COVER_REQUIRED"))
    return PortfolioPreview(
        revision=first["revision"],
        issues=issues,
        candidate=PreviewCandidate(
            title=first["title"],
            introduction=first["introduction"],
            business_name=first["business_name"],
            contact=first.get("contact"),
            items=items,
            cover_image=cover,
        ),
    )


def candidate_fingerprint(candidate: PreviewCandidate) -> bytes:
    return service.fingerprint(candidate.model_dump(mode="json"))


async def load_rows(connection: Connection, business_id: UUID) -> list[dict]:
    rows = await service.many(
        connection,
        """SELECT d.id, d.slug, d.title, d.introduction, d.contact, d.cover_image_id, d.revision,
                  d.created_at, d.updated_at, e.published_at, e.candidate_fingerprint,
                  e.approved_revision, e.approval_digest, e.discoverable,
                  s.product_id AS selected_product, s.image_id AS selected_image,
                  b.name AS business_name, p.id AS product_id, p.name, p.description,
                  p.category, p.craft_type, i.id AS image_id, i.width, i.height, i.alt_text,
                  i.object_key, i.byte_size
           FROM public.portfolios d JOIN public.business_profiles b ON b.id = d.business_id
           LEFT JOIN public.portfolio_publications e
             ON (e.business_id, e.portfolio_id) = (d.business_id, d.id)
           LEFT JOIN public.portfolio_items s
             ON (s.business_id, s.portfolio_id) = (d.business_id, d.id)
           LEFT JOIN public.products p
             ON (p.business_id, p.id) = (s.business_id, s.product_id) AND p.status = 'active'
           LEFT JOIN public.product_images i
             ON (i.business_id, i.product_id, i.id) = (s.business_id, s.product_id, s.image_id)
             AND i.state = 'ready' AND p.id IS NOT NULL
           WHERE d.business_id = %s ORDER BY s.position""",
        (business_id,),
    )
    if not rows:
        raise service.missing()
    return rows
