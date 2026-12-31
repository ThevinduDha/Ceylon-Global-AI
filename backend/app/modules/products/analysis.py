"""Private product analysis lifecycle and review persistence."""

from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import get_args
from uuid import UUID

from psycopg.types.json import Jsonb
from pydantic import Field

from app.modules.products import service
from app.modules.products.preprocessing import (
    VISION_VERSION,
    ImageSnapshot,
    PreparedHybridImage,
    PreparedImage,
)
from app.schemas.product import ProductInput, StrictModel, TextileCategory, TextileCraft
from app.schemas.product_ai import (
    DESCRIPTION_LOCALES,
    Analysis,
    AnalysisRequest,
    ConfirmedAnalysis,
    ConfirmedValue,
    ConfirmRequest,
    FailureCode,
    Locale,
    ModelSummary,
    NoticeVersion,
    ReviewRequest,
    Suggestions,
)

TABLE = "product_ai.analyses"
SCOPE = "business_id = %s AND product_id = %s"
CATALOGUE_FIELDS = {
    "category": "category",
    "colours": "colours",
    "craft_type": "craft_type",
    "production_technique": "production_technique",
    "materials": "materials",
    "visual_description": "description",
}
FAILURES: dict[FailureCode, tuple[int, bool, str]] = {
    "IMAGE_UNAVAILABLE": (503, True, "The selected image is unavailable."),
    "IMAGE_INVALID": (422, False, "Select a usable product photo."),
    "ANALYSIS_TIMEOUT": (504, True, "Photo analysis timed out."),
    "ANALYSIS_INTERRUPTED": (503, True, "Photo analysis was interrupted."),
    "PROVIDER_RATE_LIMITED": (429, True, "Photo analysis is temporarily rate limited."),
    "PROVIDER_UNAVAILABLE": (503, True, "Photo analysis is temporarily unavailable."),
    "PROVIDER_REFUSED": (422, False, "The selected photo could not be analyzed."),
    "MODEL_OUTPUT_INVALID": (
        502,
        False,
        "Photo analysis did not return usable results.",
    ),
    "ANALYSIS_STALE": (409, False, "The product or selected photo changed."),
}


class AnalysisOutput(StrictModel):
    suggestions: Suggestions
    input_tokens: int | None = Field(default=None, ge=0, le=2_147_483_647)
    output_tokens: int | None = Field(default=None, ge=0, le=2_147_483_647)


@dataclass(frozen=True, slots=True)
class Analyzer:
    model: ModelSummary
    notice_version: NoticeVersion
    external: bool
    analyze: Callable[[PreparedImage, Locale], Awaitable[dict]]
    processor_profile: str | None = None
    prepare_input: Callable[[bytes, ImageSnapshot], PreparedImage] | None = None
    colour_profile: str | None = None

    def __post_init__(self) -> None:
        if self.model.preprocessing_version != VISION_VERSION:
            raise ValueError("Unsupported product analysis preprocessing version.")


class AnalysisProcessingError(Exception):
    def __init__(self, code: FailureCode):
        self.code = code
        super().__init__(code)


def stale(reason: str) -> service.ProductError:
    return service.conflict("ANALYSIS_STALE", reason)


def idempotency_conflict() -> service.ProductError:
    return service.conflict(
        "IDEMPOTENCY_CONFLICT", "This key was used for different input."
    )


def in_progress() -> service.ProductError:
    return service.conflict(
        "REQUEST_IN_PROGRESS", "A photo analysis is already running."
    )


async def expire(connection, business_id, product_id):
    await connection.execute(
        f"UPDATE {TABLE} SET state = 'failed', completed_at = clock_timestamp(), "
        "failure_code = 'ANALYSIS_INTERRUPTED' "
        f"WHERE {SCOPE} AND state = 'running' AND lease_expires_at <= clock_timestamp()",
        (business_id, product_id),
    )


async def find(connection, business_id, product_id, analysis_id):
    row = await service.one(
        connection,
        f"SELECT * FROM {TABLE} WHERE {SCOPE} AND id = %s",
        (business_id, product_id, analysis_id),
    )
    if row is None:
        raise service.missing()
    return row


async def image(connection, business_id, product_id, image_id):
    return await service.one(
        connection,
        "SELECT id, object_key, byte_size, width, height, state FROM public.product_images "
        f"WHERE {SCOPE} AND id = %s",
        (business_id, product_id, image_id),
    )


def require_textile_scope(product: dict) -> None:
    if product.get("category") not in get_args(TextileCategory) or product.get(
        "craft_type"
    ) not in get_args(TextileCraft):
        raise service.ProductError(
            422,
            "ANALYSIS_OUTSIDE_PILOT",
            "Automatic product intelligence currently supports handmade textiles only.",
        )


async def prepare(
    connection, business_id, product_id, request: AnalysisRequest, key, adapter
):
    product = await service.owned_product(connection, business_id, product_id)
    await expire(connection, business_id, product_id)
    prior = await service.one(
        connection,
        f"SELECT * FROM {TABLE} WHERE {SCOPE} AND request_key = %s",
        (business_id, product_id, key),
    )
    if prior is not None:
        if prior["request_fingerprint"] != service.fingerprint(request.model_dump()):
            raise idempotency_conflict()
        return product, prior, None

    service.check_revision(product, request.expected_revision)
    service.check_editable(product)
    photo = await image(connection, business_id, product_id, UUID(request.image_id))
    if photo is None:
        raise service.missing()
    if photo["state"] != "ready":
        raise service.conflict("IMAGE_NOT_READY", "Select a ready product photo.")
    if adapter is None:
        raise service.ProductError(
            503, "SERVICE_UNAVAILABLE", "Photo analysis is not enabled."
        )
    require_textile_scope(product)
    if request.processing_notice_version != adapter.notice_version:
        raise service.conflict(
            "PROCESSING_NOTICE_CHANGED", "Review the current photo processing notice."
        )
    if request.external_processing_accepted != adapter.external:
        if adapter.external:
            raise service.ProductError(
                422,
                "EXTERNAL_PROCESSING_CONSENT_REQUIRED",
                "Review and confirm the external photo processing notice.",
            )
        raise service.invalid()
    if await service.one(
        connection,
        f"SELECT id FROM {TABLE} WHERE {SCOPE} AND state = 'running'",
        (business_id, product_id),
    ):
        raise in_progress()
    return product, None, photo


async def claim(
    connection, business_id, product, photo, request, key, adapter, prepared
):
    model = adapter.model.model_dump()
    if adapter.processor_profile is not None:
        preparation = {
            "prepared_sha256": prepared.prepared_sha256.hex(),
            "processor_profile": adapter.processor_profile,
        }
        if isinstance(prepared, PreparedHybridImage):
            preparation["clip_sha256"] = prepared.clip.prepared_sha256.hex()
            if adapter.colour_profile is not None:
                preparation["colour_profile"] = adapter.colour_profile
        else:
            preparation["tiles"] = 1
        model["image_preparation"] = preparation
    return await service.one(
        connection,
        f"""INSERT INTO {TABLE} (business_id, product_id, image_id, base_revision, image_sha256,
              request_key, request_fingerprint, locale, processing_notice_version,
              external_processing_accepted, model)
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING *""",
        (
            business_id,
            product["id"],
            photo["id"],
            product["revision"],
            prepared.original_sha256,
            key,
            service.fingerprint(request.model_dump()),
            request.locale,
            request.processing_notice_version,
            request.external_processing_accepted,
            Jsonb(model),
        ),
    )


async def stale_reason(connection, business_id, product, row, adapter):
    if product["status"] == "archived":
        return "product_archived"
    photo = await image(connection, business_id, product["id"], row["image_id"])
    if photo is None or photo["state"] != "ready":
        return "image_not_ready"
    if product["revision"] != (row["confirmed_revision"] or row["base_revision"]):
        return "product_changed"
    if adapter is not None:
        saved_model = dict(row["model"])
        preparation = saved_model.pop("image_preparation", {})
        if (
            saved_model != adapter.model.model_dump()
            or preparation.get("processor_profile") != adapter.processor_profile
            or preparation.get("colour_profile") != adapter.colour_profile
        ):
            return "model_changed"
    return None


async def present(connection, business_id, product, row, adapter):
    actions = []
    review_state = "unavailable"
    reason = None
    failure = None
    if row["state"] == "succeeded":
        reason = await stale_reason(connection, business_id, product, row, adapter)
        if reason:
            review_state = "stale"
        elif row["confirmed_at"] is not None:
            review_state = "confirmed"
        else:
            review_state = "current"
            actions = ["review", "confirm"]
    elif row["failure_code"] is not None:
        code = row["failure_code"]
        failure = {"code": code, "retryable": FAILURES[code][1]}
        if (
            adapter is not None
            and failure["retryable"]
            and not await stale_reason(connection, business_id, product, row, adapter)
        ):
            actions = ["retry"]
    return Analysis.model_validate(
        {
            **row,
            "model": {
                name: value
                for name, value in row["model"].items()
                if name in ModelSummary.model_fields
            },
            "review_state": review_state,
            "stale_reason": reason,
            "failure": failure,
            "allowed_actions": actions,
        },
        extra="ignore",
    )


async def finish(
    connection,
    business_id,
    product_id,
    analysis_id,
    adapter,
    output,
    failure,
    latency_ms,
):
    product = await service.owned_product(connection, business_id, product_id)
    await expire(connection, business_id, product_id)
    row = await find(connection, business_id, product_id, analysis_id)
    if row["state"] != "running":
        return await present(connection, business_id, product, row, adapter)
    if await stale_reason(connection, business_id, product, row, adapter):
        failure = "ANALYSIS_STALE"
    if failure is not None:
        output = None
    description = output.suggestions.visual_description.value if output else None
    # Treat expiry at the UPDATE itself as an interruption, even if the lease
    # was live during the immediately preceding authorization checks.
    saved = await service.one(
        connection,
        f"""WITH instant AS (SELECT clock_timestamp() AS at)
            UPDATE {TABLE} AS a SET
              state = CASE WHEN at >= lease_expires_at THEN 'failed' ELSE %s END,
              completed_at = at,
              failure_code = CASE WHEN at >= lease_expires_at THEN 'ANALYSIS_INTERRUPTED' ELSE %s END,
              suggestions = CASE WHEN at < lease_expires_at THEN %s::jsonb END,
              description_locale = CASE WHEN at < lease_expires_at THEN %s END,
              latency_ms = %s, input_tokens = %s, output_tokens = %s
            FROM instant WHERE {SCOPE} AND id = %s AND state = 'running' RETURNING a.*""",
        (
            "failed" if failure else "succeeded",
            failure,
            Jsonb(output.suggestions.model_dump()) if output else None,
            DESCRIPTION_LOCALES.get(description),
            latency_ms,
            output.input_tokens if output else None,
            output.output_tokens if output else None,
            business_id,
            product_id,
            analysis_id,
        ),
    )
    return await present(connection, business_id, product, saved, adapter)


async def read(connection, business_id, product_id, analysis_id, adapter):
    product = await service.owned_product(connection, business_id, product_id)
    await expire(connection, business_id, product_id)
    row = await find(connection, business_id, product_id, analysis_id)
    return await present(connection, business_id, product, row, adapter)


async def recover(connection, business_id, product_id, adapter) -> Analysis | None:
    product = await service.owned_product(connection, business_id, product_id)
    if product["status"] == "archived":
        return None

    model_filter = ""
    params = (business_id, product_id, product["revision"])
    if adapter is not None:
        model_filter = """
          AND a.model - 'image_preparation' = %s
          AND (a.model #>> '{image_preparation,processor_profile}') IS NOT DISTINCT FROM %s
          AND (a.model #>> '{image_preparation,colour_profile}') IS NOT DISTINCT FROM %s"""
        params += (
            Jsonb(adapter.model.model_dump()),
            adapter.processor_profile,
            adapter.colour_profile,
        )

    row = await service.one(
        connection,
        f"""SELECT a.* FROM {TABLE} a
        JOIN public.product_images i ON (i.business_id, i.product_id, i.id) =
                                       (a.business_id, a.product_id, a.image_id)
        WHERE a.business_id = %s AND a.product_id = %s AND i.state = 'ready'
          AND coalesce(a.confirmed_revision, a.base_revision) = %s
          AND (a.state = 'succeeded' OR
               (a.state = 'running' AND a.lease_expires_at > statement_timestamp()))
          {model_filter}
        ORDER BY a.created_at DESC, a.id DESC LIMIT 1""",
        params,
    )
    if row is None:
        return None
    result = await present(connection, business_id, product, row, adapter)
    return None if result.review_state == "stale" else result


async def require_reviewable(connection, business_id, product, row, revision, adapter):
    if row["state"] != "succeeded" or row["confirmed_at"] is not None:
        raise service.conflict(
            "ANALYSIS_NOT_REVIEWABLE", "This analysis cannot be reviewed."
        )
    if await stale_reason(connection, business_id, product, row, adapter):
        raise stale("Refresh the product and start a new analysis.")
    if revision != row["review_revision"]:
        raise service.conflict(
            "REVIEW_VERSION_CONFLICT", "Refresh the current review and try again."
        )


async def review(
    connection, business_id, product_id, analysis_id, request: ReviewRequest, adapter
):
    product = await service.owned_product(connection, business_id, product_id)
    row = await find(connection, business_id, product_id, analysis_id)
    await require_reviewable(
        connection, business_id, product, row, request.expected_review_revision, adapter
    )
    decisions = request.model_dump()["decisions"]
    for name, decision in decisions.items():
        if decision["action"] == "accept" and row["suggestions"][name]["value"] is None:
            raise service.invalid()
    if decisions != row["review_decisions"]:
        row = await service.one(
            connection,
            f"UPDATE {TABLE} SET review_decisions = %s, review_revision = review_revision + 1 "
            f"WHERE {SCOPE} AND id = %s RETURNING *",
            (Jsonb(decisions), business_id, product_id, analysis_id),
        )
    return await present(connection, business_id, product, row, adapter)


async def confirm(
    connection,
    business_id,
    product_id,
    analysis_id,
    request: ConfirmRequest,
    key,
    adapter,
):
    product = await service.owned_product(connection, business_id, product_id)
    row = await find(connection, business_id, product_id, analysis_id)
    digest = service.fingerprint(
        {"analysis_id": str(analysis_id), **request.model_dump()}
    )
    prior = await service.one(
        connection,
        f"SELECT id, confirm_fingerprint FROM {TABLE} WHERE {SCOPE} AND confirm_key = %s",
        (business_id, product_id, key),
    )
    if prior is not None:
        if prior["confirm_fingerprint"] != digest:
            raise idempotency_conflict()
        return ConfirmedAnalysis(
            analysis=await present(connection, business_id, product, row, adapter),
            product=await service.detail(connection, business_id, product),
        )
    service.check_revision(product, request.expected_revision)
    service.check_editable(product)
    await require_reviewable(
        connection, business_id, product, row, request.expected_review_revision, adapter
    )
    confirmed = {}
    fields = service.input_dict(product)
    for name, decision in row["review_decisions"].items():
        action = decision["action"]
        if action == "reject":
            continue
        value = (
            decision["value"]
            if action == "correct"
            else row["suggestions"][name]["value"]
        )
        confirmed[name] = ConfirmedValue(
            source="user_provided" if action == "correct" else "suggestion", value=value
        ).model_dump()
        if name in CATALOGUE_FIELDS:
            fields[CATALOGUE_FIELDS[name]] = value
    result = await service.replace(
        connection,
        business_id,
        product,
        ProductInput.model_validate(fields),
        request.expected_revision,
    )
    row = await service.one(
        connection,
        f"UPDATE {TABLE} SET confirmed_at = clock_timestamp(), confirmed_revision = %s, "
        f"confirmed_values = %s, confirm_key = %s, confirm_fingerprint = %s WHERE {SCOPE} AND id = %s RETURNING *",
        (
            result.revision,
            Jsonb(confirmed),
            key,
            digest,
            business_id,
            product_id,
            analysis_id,
        ),
    )
    product = {**product, "revision": result.revision}
    return ConfirmedAnalysis(
        analysis=await present(connection, business_id, product, row, adapter),
        product=result,
    )
