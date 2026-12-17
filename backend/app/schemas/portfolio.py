import re
from datetime import datetime
from typing import Annotated, Literal
from urllib.parse import urlsplit
from uuid import UUID

from pydantic import Field, field_validator, model_validator

from app.schemas.product import (
    Category,
    Craft,
    Material,
    Revision,
    StrictModel,
    canonical_id,
    canonical_text,
)

_HOST = re.compile(r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}", re.ASCII)
_EMAIL_NAME = re.compile(r"[A-Za-z0-9_+-]+(?:\.[A-Za-z0-9_+-]+)*")
_SITE_PATH = re.compile(r"/[A-Za-z0-9._~/-]*")
_SOCIAL_PATH = re.compile(r"/[A-Za-z0-9_][A-Za-z0-9._-]{0,79}/?")
_SOCIAL_DOMAINS = {"facebook": "facebook.com", "instagram": "instagram.com"}
_NON_PROFILE_PAGES = {
    "accounts",
    "direct",
    "explore",
    "help",
    "login",
    "p",
    "privacy",
    "reel",
    "reels",
    "share",
    "sharer",
    "stories",
    "terms",
    "watch",
}


def _public_host(host: str) -> bool:
    return (
        len(host) <= 253
        and bool(_HOST.fullmatch(host))
        and host.rsplit(".", 1)[-1]
        not in {
            "local",
            "internal",
            "localhost",
            "onion",
        }
    )


class PortfolioContact(StrictModel):
    email: str | None = None
    website: str | None = None
    facebook: str | None = None
    instagram: str | None = None

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str | None) -> str | None:
        if value is None:
            return None
        text = value.strip()
        local, _, domain = text.partition("@")
        if (
            len(text) > 254
            or len(local) > 64
            or not _EMAIL_NAME.fullmatch(local)
            or not _public_host(domain.lower())
        ):
            raise ValueError("Invalid public business email.")
        return f"{local}@{domain.lower()}"

    @field_validator("website", "facebook", "instagram")
    @classmethod
    def normalize_link(cls, value: str | None, info) -> str | None:
        if value is None:
            return None
        text = value.strip()
        if (
            not 1 <= len(text) <= 400
            or not text.isascii()
            or any(
                ord(char) <= 32 or ord(char) == 127 or char in "\\?#" for char in text
            )
        ):
            raise ValueError("Invalid public business link.")
        link = urlsplit(text)
        host = link.netloc.lower()
        if link.scheme != "https" or not _public_host(host):
            raise ValueError("Use an HTTPS link with a public hostname.")
        platform = _SOCIAL_DOMAINS.get(info.field_name)
        if platform is not None:
            if (
                host not in {platform, f"www.{platform}"}
                or not _SOCIAL_PATH.fullmatch(link.path)
                or link.path.strip("/").lower() in _NON_PROFILE_PAGES
            ):
                raise ValueError("Use a direct business profile link.")
            return f"https://www.{platform}{link.path.rstrip('/')}"
        if link.path and not _SITE_PATH.fullmatch(link.path):
            raise ValueError("Use a plain HTTPS website or page link.")
        return f"https://{host}{link.path}"

    @model_validator(mode="after")
    def contains_contact(self):
        if not any((self.email, self.website, self.facebook, self.instagram)):
            raise ValueError("Omit an empty contact.")
        return self


class PortfolioDescriptionRequest(StrictModel):
    language: Literal["en", "si", "ta"]
    craft: Craft
    category: Category | None = None
    material: Material | None = None
    confirmed: Literal[True]

    @field_validator("confirmed", mode="before")
    @classmethod
    def require_confirmation(cls, value: object):
        if value is not True:
            raise ValueError("Confirm the selected portfolio facts.")
        return value


class PortfolioDescriptionDraft(StrictModel):
    language: Literal["en", "si", "ta"]
    description: Annotated[str, Field(min_length=1, max_length=480)]


class PortfolioItem(StrictModel):
    product_id: UUID
    image_id: UUID | None

    @field_validator("product_id", "image_id", mode="before")
    @classmethod
    def validate_id(cls, value):
        return canonical_id(value) if isinstance(value, str) else value


class PortfolioInput(StrictModel):
    title: str | None
    introduction: str | None
    cover_image_id: UUID | None
    items: list[PortfolioItem] = Field(max_length=12)
    contact: PortfolioContact | None = Field(
        default=None, exclude_if=lambda value: value is None
    )

    @field_validator("cover_image_id", mode="before")
    @classmethod
    def validate_id(cls, value):
        return canonical_id(value) if isinstance(value, str) else value

    @field_validator("title", "introduction")
    @classmethod
    def normalize_copy(cls, value, info):
        multiline = info.field_name == "introduction"
        return canonical_text(value, 1500 if multiline else 120, multiline=multiline)

    @model_validator(mode="after")
    def validate_selection(self):
        if len({item.product_id for item in self.items}) != len(self.items):
            raise ValueError("Select each product at most once.")
        if self.cover_image_id is not None and self.cover_image_id not in {
            item.image_id for item in self.items
        }:
            raise ValueError("The cover must be a selected image.")
        return self


class PortfolioUpdate(StrictModel):
    portfolio: PortfolioInput
    expected_revision: Revision


Slug = Annotated[str, Field(pattern=r"^artisan-[0-9a-f]{16}$")]
ApprovalToken = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{75}$")]


class PortfolioRevision(StrictModel):
    expected_revision: Revision


class PortfolioPublish(PortfolioRevision):
    approval_token: ApprovalToken


class PortfolioDiscovery(PortfolioRevision):
    discoverable: bool


class PublicationStatus(StrictModel):
    slug: Slug
    published_at: datetime
    has_unpublished_changes: bool
    discoverable: bool = False


class Portfolio(PortfolioInput):
    id: UUID
    revision: Revision
    created_at: datetime
    updated_at: datetime
    publication: PublicationStatus | None = None


class PreviewImage(StrictModel):
    product_id: UUID
    image_id: UUID
    width: int
    height: int
    alt_text: str | None


class PreviewItem(StrictModel):
    name: str
    description: str | None
    category: Category
    craft_type: Craft
    image: PreviewImage | None


class PreviewCandidate(StrictModel):
    title: str | None
    introduction: str | None
    business_name: str
    cover_image: PreviewImage | None
    items: list[PreviewItem]
    contact: PortfolioContact | None = Field(
        default=None, exclude_if=lambda value: value is None
    )


class PreviewIssue(StrictModel):
    code: Literal[
        "TITLE_REQUIRED",
        "INTRODUCTION_REQUIRED",
        "PRODUCT_REQUIRED",
        "ITEM_IMAGE_REQUIRED",
        "COVER_REQUIRED",
    ]
    product_id: UUID | None = None


class PortfolioPreview(StrictModel):
    revision: Revision
    candidate: PreviewCandidate
    issues: list[PreviewIssue]
    approval_token: ApprovalToken | None = None
    expires_at: datetime | None = None


ImageEdge = Annotated[int, Field(ge=1, le=1920)]


class PublicImage(StrictModel):
    asset_id: UUID
    width: ImageEdge
    height: ImageEdge
    alt_text: str | None = Field(max_length=160)


class PublicItem(StrictModel):
    name: str = Field(min_length=1, max_length=120)
    description: str | None = Field(max_length=2000)
    category: Category
    craft_type: Craft
    image: PublicImage


class PublicPortfolio(StrictModel):
    slug: Slug
    title: str = Field(min_length=1, max_length=120)
    introduction: str = Field(min_length=1, max_length=1500)
    business_name: str = Field(min_length=1, max_length=100)
    cover_image: PublicImage
    items: list[PublicItem] = Field(min_length=1, max_length=12)
    contact: PortfolioContact | None = Field(
        default=None, exclude_if=lambda value: value is None
    )

    @model_validator(mode="after")
    def check_assets(self):
        images = {item.image.asset_id: item.image for item in self.items}
        if (
            len(images) != len(self.items)
            or images.get(self.cover_image.asset_id) != self.cover_image
        ):
            raise ValueError("Invalid published image selection.")
        return self


class DirectoryProduct(StrictModel):
    name: str = Field(min_length=1, max_length=120)
    category: Category


class DirectoryItem(StrictModel):
    slug: Slug
    business_name: str = Field(min_length=1, max_length=100)
    introduction: str = Field(min_length=1, max_length=240)
    cover_image: PublicImage
    products: list[DirectoryProduct] = Field(min_length=1, max_length=3)
    categories: list[Category] = Field(min_length=1, max_length=12)
    crafts: list[Craft] = Field(min_length=1, max_length=12)


class DirectoryPage(StrictModel):
    items: list[DirectoryItem] = Field(max_length=12)
    next_page: int | None = Field(ge=2, le=50)
