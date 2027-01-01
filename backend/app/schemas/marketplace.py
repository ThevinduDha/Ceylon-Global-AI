"""Public marketplace projections and sandbox order contracts."""

from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.portfolio import PublicImage, Slug
from app.schemas.product import Category, Craft, Material, SellingUnit

Currency = Literal["LKR", "USD"]
Availability = Literal["in_stock", "made_to_order"]
PaymentStatus = Literal["pending", "verified", "cancelled", "failed", "chargeback"]
OrderStatus = Literal["placed", "processing", "fulfilled", "cancelled"]


class Offer(BaseModel):
    selling_unit: SellingUnit | None = None
    volume: str | None = None
    volume_unit: Literal["ml", "l"] | None = None
    gallery_id: UUID
    asset_id: UUID
    slug: Slug
    revision: int
    price: str
    currency: Currency
    availability: Availability
    minimum_quantity: int
    lead_time_days: int | None
    materials: list[Material]
    length: str | None
    width: str | None
    height: str | None
    dimension_unit: Literal["cm", "in"] | None
    weight: str | None
    weight_unit: Literal["g", "kg"] | None
    craft_type: Craft


class Approval(BaseModel):
    model_config = ConfigDict(extra="forbid")
    revision: Annotated[int, Field(strict=True, ge=1)]
    enabled: Annotated[bool, Field(strict=True)]
    available_quantity: Annotated[int, Field(strict=True, ge=1, le=100000)] | None = (
        None
    )


class Purchase(BaseModel):
    model_config = ConfigDict(extra="forbid")
    asset_id: UUID
    revision: Annotated[int, Field(strict=True, ge=1)]
    price: Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=2)]
    currency: Currency
    quantity: Annotated[int, Field(strict=True, ge=1, le=100000)]
    request_key: UUID


class Fulfilment(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: Literal["processing", "fulfilled"]


class SimulationOutcome(BaseModel):
    model_config = ConfigDict(extra="forbid")
    outcome: Literal["success", "failed", "cancelled"]


class Snapshot(BaseModel):
    selling_unit: SellingUnit | None = None
    volume: str | None = None
    volume_unit: Literal["ml", "l"] | None = None
    name: str
    business_name: str
    slug: Slug
    description: str | None
    category: Category
    craft_type: Craft
    image: PublicImage


class Order(BaseModel):
    reference: UUID
    snapshot: Snapshot
    unit_price: str
    quantity: int
    total: str
    currency: Currency
    payment_status: PaymentStatus
    order_status: OrderStatus
    sandbox: Literal[True]
    payment_mode: Literal["provider", "simulation"] = "provider"
    created_at: datetime
    updated_at: datetime
    provider_reference: str | None


class PublicOffer(BaseModel):
    offer: Offer | None


class ProviderCheckout(BaseModel):
    url: Literal["https://sandbox.payhere.lk/pay/checkout"]
    fields: dict[str, str]


class OrderCreated(BaseModel):
    order: Order
    checkout: ProviderCheckout | None


class Orders(BaseModel):
    orders: list[Order]


class BuyerOrders(Orders):
    provider_enabled: bool
    simulation_enabled: bool = False


class Monitoring(BaseModel):
    counts: dict[PaymentStatus, int]
    totals: dict[Currency, str]
    recent: list[Order]
    provider_enabled: bool
    simulation_enabled: bool = False
