"""List opt-in editions using only the restricted publication reader."""

import json
from uuid import UUID

from pydantic import ValidationError

from app.core.profile_database import Connection
from app.modules.portfolio_publication import PROJECTION_VERSION
from app.modules.products.service import many
from app.schemas.portfolio import (
    DirectoryItem,
    DirectoryPage,
    DirectoryProduct,
    PublicPortfolio,
)
from app.schemas.product import Category, Craft

PAGE_SIZE = 12
MAX_PAGE = 50


async def directory_page(
    connection: Connection,
    query: str,
    category: Category | None,
    craft: Craft | None,
    page: int,
) -> DirectoryPage:
    rows = await many(
        connection,
        """SELECT p.slug, p.projection, p.asset_count,
                  ARRAY(SELECT a.asset_id FROM public.portfolio_publication_assets a
                        WHERE a.portfolio_id = p.portfolio_id) AS assets
           FROM public.portfolio_publications p
           WHERE p.discoverable AND p.projection_version = %s
             AND EXISTS (
                 SELECT FROM jsonb_array_elements(
                     CASE WHEN jsonb_typeof(p.projection -> 'items') = 'array'
                          THEN p.projection -> 'items' ELSE '[]'::jsonb END
                 ) AS item
                 WHERE (%s::text IS NULL OR item ->> 'category' = %s)
                   AND (%s::text IS NULL OR item ->> 'craft_type' = %s)
                   AND (strpos(lower(p.projection ->> 'business_name'), lower(%s)) > 0
                        OR strpos(replace(item ->> 'category', '_', ' '), lower(%s)) > 0
                        OR strpos(replace(item ->> 'craft_type', '_', ' '), lower(%s)) > 0)
             )
           ORDER BY lower(p.projection ->> 'business_name'), p.slug
           LIMIT %s OFFSET %s""",
        (
            PROJECTION_VERSION,
            category,
            category,
            craft,
            craft,
            query,
            query,
            query,
            PAGE_SIZE + 1,
            (page - 1) * PAGE_SIZE,
        ),
    )
    cards = [
        card for row in rows[:PAGE_SIZE] if (card := directory_item(row)) is not None
    ]
    return DirectoryPage(
        items=cards,
        next_page=page + 1 if page < MAX_PAGE and len(rows) > PAGE_SIZE else None,
    )


def directory_item(row: dict) -> DirectoryItem | None:
    try:
        edition = PublicPortfolio.model_validate_json(json.dumps(row["projection"]))
        expected_assets = {UUID(str(asset)) for asset in row["assets"]}
    except (ValidationError, TypeError, ValueError):
        return None
    if (
        edition.slug != row["slug"]
        or row["asset_count"] != len(expected_assets)
        or expected_assets != {item.image.asset_id for item in edition.items}
    ):
        return None
    summary = " ".join(edition.introduction.split()) or edition.introduction
    return DirectoryItem(
        slug=edition.slug,
        business_name=edition.business_name,
        introduction=summary if len(summary) <= 240 else summary[:239].rstrip() + "…",
        cover_image=edition.cover_image,
        products=[
            DirectoryProduct(name=item.name, category=item.category)
            for item in edition.items[:3]
        ],
        categories=sorted({item.category for item in edition.items}),
        crafts=sorted({item.craft_type for item in edition.items}),
    )
