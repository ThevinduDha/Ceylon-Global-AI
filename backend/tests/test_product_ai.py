import asyncio
import hashlib
from contextlib import asynccontextmanager
from copy import deepcopy
from datetime import datetime, timedelta, timezone
from io import BytesIO
from uuid import UUID, uuid4

import httpx
import pytest
from fastapi.testclient import TestClient
from PIL import Image
from pydantic import ValidationError

from app.api.routes import product_ai, products
from app.core.admission import AdmissionError
from app.core.product_storage import StorageFailure
from app.main import create_app
from app.modules.products import analysis, service
from app.modules.products.preprocessing import VISION_VERSION, PreparedImage
from app.schemas.product import ProductInput
from app.schemas.product_ai import (
    REVIEW_VALUES,
    ModelSummary,
    ReviewRequest,
    Suggestions,
)

OWNER, OTHER = uuid4(), uuid4()
PRODUCT, OTHER_PRODUCT, SECOND_PRODUCT = uuid4(), uuid4(), uuid4()
PHOTO, OTHER_PHOTO, SECOND_PHOTO = uuid4(), uuid4(), uuid4()
URL = f"/me/products/{PRODUCT}/ai-analyses"
AUTH = {"Authorization": "Bearer fictional-owner"}
REQUEST = {
    "image_id": str(PHOTO),
    "expected_revision": 1,
    "locale": "en",
    "processing_notice_version": "fixture-v1",
    "external_processing_accepted": False,
}


def now():
    return datetime.now(timezone.utc)


def unknown():
    return {"value": None, "basis": "unknown", "reason_code": "insufficient_evidence"}


def suggestions():
    return {
        **{field: unknown() for field in REVIEW_VALUES},
        "category": {"value": "accessory", "basis": "visible", "reason_code": None},
        "colours": {"value": ["blue"], "basis": "visible", "reason_code": None},
        "materials": {"value": ["cotton"], "basis": "tentative", "reason_code": None},
        "image_quality": {"status": "usable", "flags": []},
    }


class FixtureStore:
    def __init__(self):
        with Image.new("RGB", (320, 320), "blue") as photo, BytesIO() as buffer:
            photo.save(buffer, format="WEBP")
            self.bytes = buffer.getvalue()
        fields = ProductInput(
            name="Fictional scarf",
            category="apparel",
            craft_type="batik",
            production_cost="12.00",
            selling_price="25.00",
            currency="LKR",
        )
        self.products = {
            id_: dict(zip(service.INPUT, service.values(fields), strict=True))
            | {
                "id": id_,
                "business_id": owner,
                "status": "draft",
                "revision": 1,
                "created_at": now(),
                "updated_at": now(),
            }
            for id_, owner in (
                (PRODUCT, OWNER),
                (OTHER_PRODUCT, OTHER),
                (SECOND_PRODUCT, OWNER),
            )
        }
        self.photos = {
            id_: {
                "id": id_,
                "business_id": owner,
                "product_id": product,
                "state": "ready",
                "object_key": f"{owner}/{product}/{id_}.webp",
                "byte_size": len(self.bytes),
                "width": 320,
                "height": 320,
            }
            for id_, owner, product in (
                (PHOTO, OWNER, PRODUCT),
                (OTHER_PHOTO, OTHER, OTHER_PRODUCT),
                (SECOND_PHOTO, OWNER, SECOND_PRODUCT),
            )
        }
        self.rows = {}
        self.calls = 0
        self.downloads = 0
        self.fail_confirm = False
        self.fail_storage = False
        self.in_scope = False

    @asynccontextmanager
    async def scoped(self, request, *, lock=False):
        assert lock and not self.in_scope
        self.in_scope = True
        snapshot = deepcopy((self.products, self.rows))
        try:
            yield self, request.state.product_owner
        except BaseException:
            self.products, self.rows = snapshot
            raise
        finally:
            self.in_scope = False

    async def execute(self, sql, args):
        assert self.in_scope and "ANALYSIS_INTERRUPTED" in sql
        business, product = args
        for row in self.rows.values():
            if (
                (row["business_id"], row["product_id"]) == (business, product)
                and row["state"] == "running"
                and row["lease_expires_at"] <= now()
            ):
                row.update(
                    state="failed",
                    completed_at=now(),
                    failure_code="ANALYSIS_INTERRUPTED",
                )

    async def one(self, connection, query, args):
        assert connection is self and self.in_scope
        if query.startswith("SELECT") and "public.products" in query:
            business, product = args
            row = self.products.get(product)
            return deepcopy(row) if row and row["business_id"] == business else None
        if query.startswith("SELECT") and "FROM public.product_images" in query:
            business, product, photo = args
            row = self.photos.get(photo)
            if row and (row["business_id"], row["product_id"]) == (business, product):
                return {
                    key: row[key]
                    for key in (
                        "id",
                        "object_key",
                        "byte_size",
                        "width",
                        "height",
                        "state",
                    )
                }
            return None
        if query.startswith("SELECT") and analysis.TABLE in query:
            business, product, *value = args
            rows = [
                row
                for row in self.rows.values()
                if (row["business_id"], row["product_id"]) == (business, product)
            ]
            if "ORDER BY a.created_at DESC, a.id DESC" in query:
                revision, *profile = value
                for row in sorted(
                    rows, key=lambda row: (row["created_at"], row["id"]), reverse=True
                ):
                    photo = self.photos.get(row["image_id"])
                    if not photo or photo["state"] != "ready":
                        continue
                    if (
                        row["confirmed_revision"] or row["base_revision"]
                    ) != revision or not (
                        row["state"] == "succeeded"
                        or row["state"] == "running"
                        and row["lease_expires_at"] > now()
                    ):
                        continue
                    if profile:
                        model = dict(row["model"])
                        preparation = model.pop("image_preparation", {})
                        if (
                            model,
                            preparation.get("processor_profile"),
                            preparation.get("colour_profile"),
                        ) != (profile[0].obj, profile[1], profile[2]):
                            continue
                    return deepcopy(row)
                return None
            if not value:
                return next(
                    (deepcopy(row) for row in rows if row["state"] == "running"), None
                )
            key = next(
                (
                    field
                    for field in ("request_key", "confirm_key")
                    if f"AND {field} =" in query
                ),
                "id",
            )
            return next((deepcopy(row) for row in rows if row[key] == value[0]), None)
        if query.startswith("INSERT") and analysis.TABLE in query:
            columns = (
                "business_id",
                "product_id",
                "image_id",
                "base_revision",
                "image_sha256",
                "request_key",
                "request_fingerprint",
                "locale",
                "processing_notice_version",
                "external_processing_accepted",
                "model",
            )
            row = dict(zip(columns, args, strict=True))
            row["model"] = row["model"].obj
            row.update(
                id=uuid4(),
                state="running",
                created_at=now(),
                lease_expires_at=now() + timedelta(seconds=45),
                review_revision=0,
                review_decisions={},
                suggestions=None,
                description_locale=None,
                completed_at=None,
                confirmed_at=None,
                confirmed_revision=None,
                confirmed_values=None,
                confirm_key=None,
                failure_code=None,
            )
            self.rows[row["id"]] = row
            return deepcopy(row)
        if query.startswith("WITH instant"):
            state, code, result, language, _, _, _, _, _, id_ = args
            row = self.rows[id_]
            row.update(
                state=state,
                failure_code=code,
                completed_at=now(),
                suggestions=result.obj if result else None,
                description_locale=language,
            )
            return deepcopy(row)
        if query.startswith("UPDATE public.products"):
            *values, _, product = args
            row = self.products[product]
            row.update(zip(service.INPUT, values, strict=True))
            row["revision"] += 1
            return deepcopy(row)
        if "SET review_decisions" in query:
            row = self.rows[args[-1]]
            row.update(
                review_decisions=args[0].obj, review_revision=row["review_revision"] + 1
            )
            return deepcopy(row)
        if "SET confirmed_at" in query:
            if self.fail_confirm:
                raise RuntimeError("internal transactional fixture failure")
            revision, values, key, digest, _, _, id_ = args
            row = self.rows[id_]
            row.update(
                confirmed_at=now(),
                confirmed_revision=revision,
                confirmed_values=values.obj,
                confirm_key=key,
                confirm_fingerprint=digest,
            )
            return deepcopy(row)
        raise AssertionError(query)

    async def download(self, object_key, expected_bytes):
        assert not self.in_scope and object_key == self.photos[PHOTO]["object_key"]
        assert expected_bytes == len(self.bytes)
        self.downloads += 1
        if self.fail_storage:
            raise StorageFailure()
        return self.bytes

    async def analyze(self, image, locale):
        assert not self.in_scope and locale == "en"
        assert isinstance(image, PreparedImage) and image.version == VISION_VERSION
        assert image.original_sha256 == hashlib.sha256(self.bytes).digest()
        assert image.source.image_id == PHOTO and image.source.product_revision == 1
        assert image.size == (320, 320) and image.format == "image/webp"
        self.calls += 1
        return {"suggestions": suggestions(), "input_tokens": 25}


@pytest.fixture
def api_fixture(monkeypatch):
    state = FixtureStore()
    app = create_app()
    app.state.product_analyzer = analysis.Analyzer(
        ModelSummary(
            provider="fixture",
            model_id="fictional",
            model_revision="v1",
            prompt_version="v1",
            schema_version="v1",
            preprocessing_version=VISION_VERSION,
        ),
        "fixture-v1",
        False,
        state.analyze,
    )

    async def identity(request):
        authorization = request.headers.get("Authorization")
        if authorization == AUTH["Authorization"]:
            return OWNER
        if authorization == "Bearer fictional-other":
            return OTHER
        raise AdmissionError(403 if authorization else 401)

    async def images(*args):
        return []

    monkeypatch.setattr(products, "admitted_identity", identity)
    monkeypatch.setattr(products, "scoped", state.scoped)
    monkeypatch.setattr(products, "storage", lambda request: state)
    monkeypatch.setattr(service, "one", state.one)
    monkeypatch.setattr(service, "ready_images", images)
    return app, state


def request_headers(key=None):
    return {**AUTH, "Idempotency-Key": str(key or uuid4())}


@pytest.mark.parametrize(
    ("category", "craft"),
    [("woodcraft", "wood_carving"), ("accessory", "jewellery_making")],
)
def test_non_textile_analysis_does_not_download_or_start_a_model(
    api_fixture, category, craft
):
    app, state = api_fixture
    state.products[PRODUCT].update(category=category, craft_type=craft)
    response = TestClient(app).post(URL, json=REQUEST, headers=request_headers())
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "ANALYSIS_OUTSIDE_PILOT"
    assert state.calls == state.downloads == 0
    assert not state.rows


@pytest.mark.parametrize(
    ("url", "auth", "changes", "status", "code"),
    [
        (URL, {}, {}, 401, "AUTH_REQUIRED"),
        (URL, {"Authorization": "Bearer fictional-otp"}, {}, 403, "FORBIDDEN"),
        (
            URL,
            {"Authorization": "Bearer fictional-other"},
            {},
            404,
            "RESOURCE_NOT_FOUND",
        ),
        (URL.replace(str(PRODUCT), str(uuid4())), AUTH, {}, 404, "RESOURCE_NOT_FOUND"),
        (URL, AUTH, {"image_id": str(uuid4())}, 404, "RESOURCE_NOT_FOUND"),
        (URL, AUTH, {"image_id": str(OTHER_PHOTO)}, 404, "RESOURCE_NOT_FOUND"),
        (URL, AUTH, {"image_id": str(SECOND_PHOTO)}, 404, "RESOURCE_NOT_FOUND"),
        (URL, AUTH, {"expected_revision": 2}, 409, "PRODUCT_VERSION_CONFLICT"),
        (URL, AUTH, {"expected_revision": True}, 422, "VALIDATION_ERROR"),
        (
            URL,
            AUTH,
            {"image_url": "https://example.test/photo"},
            422,
            "VALIDATION_ERROR",
        ),
        (
            URL,
            AUTH,
            {"processing_notice_version": "older"},
            409,
            "PROCESSING_NOTICE_CHANGED",
        ),
    ],
)
def test_request_is_gated_before_photo_access(
    api_fixture, url, auth, changes, status, code
):
    app, store = api_fixture
    with TestClient(app) as client:
        result = client.post(
            url,
            json={**REQUEST, **changes},
            headers={**auth, "Idempotency-Key": str(uuid4())},
        )
    assert (result.status_code, result.json()["error"]["code"]) == (status, code)
    assert not store.rows and store.downloads == 0


@pytest.mark.parametrize(
    ("scenario", "status", "code"),
    [
        ("disabled", 503, "SERVICE_UNAVAILABLE"),
        ("retired", 409, "IMAGE_NOT_READY"),
        ("archived", 409, "PRODUCT_NOT_EDITABLE"),
        ("storage", 503, "IMAGE_UNAVAILABLE"),
    ],
)
def test_unavailable_inputs_do_not_create_attempt(api_fixture, scenario, status, code):
    app, store = api_fixture
    if scenario == "disabled":
        del app.state.product_analyzer
    elif scenario == "retired":
        store.photos[PHOTO]["state"] = "retired"
    elif scenario == "archived":
        store.products[PRODUCT]["status"] = "archived"
    else:
        store.fail_storage = True
    with TestClient(app) as client:
        result = client.post(URL, json=REQUEST, headers=request_headers())
    assert (result.status_code, result.json()["error"]["code"]) == (status, code)
    assert not store.rows and store.calls == 0


def test_review_confirmation_replays_and_keeps_untouched_fields(api_fixture):
    app, store = api_fixture
    with TestClient(app) as client:
        key = request_headers()
        created = client.post(URL, json=REQUEST, headers=key)
        assert created.status_code == 201, created.text
        location = created.headers["Location"]
        assert created.json()["suggestions"]["pattern"]["value"] is None
        assert client.get(location, headers=AUTH).json() == created.json()
        assert client.get(URL, headers=AUTH).json() == {
            "latest_analysis": created.json()
        }
        assert client.post(URL, json=REQUEST, headers=key).status_code == 200
        assert (
            client.post(URL, json=REQUEST | {"locale": "ta"}, headers=key).json()[
                "error"
            ]["code"]
            == "IDEMPOTENCY_CONFLICT"
        )
        changes = {
            "expected_review_revision": 0,
            "decisions": {
                "category": {"action": "accept"},
                "colours": {"action": "correct", "value": ["green"]},
                "materials": {"action": "reject"},
            },
        }
        assert (
            client.put(
                location + "/review",
                json=changes,
                headers={"Authorization": "Bearer fictional-other"},
            ).status_code
            == 404
        )
        assert (
            client.put(
                location + "/review",
                json={
                    "expected_review_revision": 0,
                    "decisions": {"pattern": {"action": "accept"}},
                },
                headers=AUTH,
            ).status_code
            == 422
        )
        review = client.put(location + "/review", json=changes, headers=AUTH)
        assert review.status_code == 200 and review.json()["review_revision"] == 1
        assert client.get(URL, headers=AUTH).json() == {
            "latest_analysis": review.json()
        }
        assert store.products[PRODUCT]["revision"] == 1
        same = client.put(
            location + "/review",
            json=changes | {"expected_review_revision": 1},
            headers=AUTH,
        )
        assert same.json()["review_revision"] == 1
        assert (
            client.put(location + "/review", json=changes, headers=AUTH).json()[
                "error"
            ]["code"]
            == "REVIEW_VERSION_CONFLICT"
        )
        confirmation = {"expected_revision": 1, "expected_review_revision": 1}
        confirm_key = request_headers()
        confirmed = client.post(
            location + "/confirm", json=confirmation, headers=confirm_key
        )
        assert confirmed.status_code == 200, confirmed.text
        result = confirmed.json()
        assert result["analysis"]["review_state"] == "confirmed"
        recovered = client.get(URL, headers=AUTH)
        assert recovered.json() == {"latest_analysis": result["analysis"]}
        assert recovered.headers["Cache-Control"] == "private, no-store"
        assert (
            client.post(
                location + "/confirm",
                json={"expected_revision": 2, "expected_review_revision": 1},
                headers=request_headers(),
            ).json()["error"]["code"]
            == "ANALYSIS_NOT_REVIEWABLE"
        )
        assert (
            result["analysis"]["confirmed_values"]["colours"]["source"]
            == "user_provided"
        )
        assert (
            result["product"]["revision"] == 2
            and result["product"]["category"] == "accessory"
        )
        assert (
            result["product"]["colours"] == ["green"]
            and result["product"]["materials"] == []
        )
        assert (
            result["product"]["production_cost"] == "12.00"
            and result["product"]["selling_price"] == "25.00"
        )
        store.products[PRODUCT]["revision"] = 3
        assert client.get(URL, headers=AUTH).json() == {"latest_analysis": None}
        replay = client.post(
            location + "/confirm", json=confirmation, headers=confirm_key
        ).json()
        assert (
            replay["analysis"]["confirmed_revision"] == 2
            and replay["product"]["revision"] == 3
        )
        assert replay["analysis"]["review_state"] == "stale"
    assert store.downloads == store.calls == 1 and len(store.rows) == 1
    assert (
        next(iter(store.rows.values()))["image_sha256"]
        == hashlib.sha256(store.bytes).digest()
    )


def test_recovery_discloses_only_the_current_owned_attempt_and_never_mutates(
    api_fixture,
):
    app, store = api_fixture
    with TestClient(app) as client:
        assert client.get(URL).status_code == 401
        assert (
            client.get(
                URL, headers={"Authorization": "Bearer fictional-otp"}
            ).status_code
            == 403
        )
        assert (
            client.get(
                URL, headers={"Authorization": "Bearer fictional-other"}
            ).status_code
            == 404
        )
        assert client.get(
            URL.replace(str(PRODUCT), str(SECOND_PRODUCT)), headers=AUTH
        ).json() == {"latest_analysis": None}
        for _ in range(2):
            assert (
                client.post(URL, json=REQUEST, headers=request_headers()).status_code
                == 201
            )
        a, b = list(store.rows.values())
        b["created_at"] = a["created_at"]
        earlier, latest = sorted((a, b), key=lambda row: row["id"])

        def recovered():
            snapshot = deepcopy(
                (store.rows, store.products, store.calls, store.downloads)
            )
            response = client.get(URL, headers=AUTH)
            assert response.status_code == 200, response.text
            assert (
                store.rows,
                store.products,
                store.calls,
                store.downloads,
            ) == snapshot
            return response.json()["latest_analysis"]

        assert recovered()["id"] == str(latest["id"])
        latest.update(state="running", suggestions=None, completed_at=None)
        assert recovered()["state"] == "running"
        latest["lease_expires_at"] = now() - timedelta(seconds=1)
        assert recovered()["id"] == str(earlier["id"])
        latest.update(state="failed", failure_code="ANALYSIS_TIMEOUT")
        assert recovered()["id"] == str(earlier["id"])
        older_adapter = app.state.product_analyzer
        earlier["model"] = earlier["model"] | {"model_revision": "incompatible"}
        assert recovered() is None
        del app.state.product_analyzer
        assert recovered()["id"] == str(earlier["id"])
        app.state.product_analyzer = older_adapter
        earlier["model"] = older_adapter.model.model_dump()
        store.photos[PHOTO]["state"] = "retired"
        assert recovered() is None
        store.photos[PHOTO]["state"] = "ready"
        store.products[PRODUCT]["status"] = "archived"
        assert recovered() is None


def test_invalid_photo_fails_before_claim_and_before_analysis(api_fixture):
    app, store = api_fixture
    store.bytes = b"RIFF\x0c\x00\x00\x00WEBPVP8 \x00\x00\x00\x00"
    store.photos[PHOTO]["byte_size"] = len(store.bytes)
    with TestClient(app) as client:
        result = client.post(URL, json=REQUEST, headers=request_headers())
    assert (
        result.status_code == 422 and result.json()["error"]["code"] == "IMAGE_INVALID"
    )
    assert store.downloads == 1 and store.calls == 0 and not store.rows


def test_changed_product_is_rechecked_after_preparation(api_fixture, monkeypatch):
    app, store = api_fixture
    prepare_image = product_ai.prepare_image

    def prepare_and_edit(data, snapshot):
        assert not store.in_scope
        result = prepare_image(data, snapshot)
        store.products[PRODUCT]["revision"] += 1
        return result

    monkeypatch.setattr(product_ai, "prepare_image", prepare_and_edit)
    with TestClient(app) as client:
        result = client.post(URL, json=REQUEST, headers=request_headers())
    assert (
        result.status_code == 409
        and result.json()["error"]["code"] == "PRODUCT_VERSION_CONFLICT"
    )
    assert store.downloads == 1 and store.calls == 0 and not store.rows


@pytest.mark.parametrize("changed", ["revision", "archive", "image", "model"])
def test_stale_analysis_cannot_be_reviewed_or_confirmed(api_fixture, changed):
    app, store = api_fixture
    with TestClient(app) as client:
        location = client.post(URL, json=REQUEST, headers=request_headers()).headers[
            "Location"
        ]
        if changed == "revision":
            store.products[PRODUCT]["revision"] = 2
        elif changed == "archive":
            store.products[PRODUCT]["status"] = "archived"
        elif changed == "image":
            store.photos[PHOTO]["state"] = "retired"
        else:
            old = app.state.product_analyzer
            app.state.product_analyzer = analysis.Analyzer(
                old.model.model_copy(update={"model_revision": "v2"}),
                old.notice_version,
                False,
                old.analyze,
            )
        assert client.get(location, headers=AUTH).json()["review_state"] == "stale"
        review = client.put(
            location + "/review",
            json={"expected_review_revision": 0, "decisions": {}},
            headers=AUTH,
        )
        assert review.status_code == 409
        confirmation = client.post(
            location + "/confirm",
            json={"expected_revision": 1, "expected_review_revision": 0},
            headers=request_headers(),
        )
        assert confirmation.status_code == 409
        assert next(iter(store.rows.values()))["confirmed_at"] is None


def test_confirmation_rolls_back_and_review_only_keeps_revision(api_fixture):
    app, store = api_fixture
    with TestClient(app) as client:
        location = client.post(URL, json=REQUEST, headers=request_headers()).headers[
            "Location"
        ]
        changes = {
            "expected_review_revision": 0,
            "decisions": {"category": {"action": "accept"}},
        }
        client.put(location + "/review", json=changes, headers=AUTH)
        store.fail_confirm = True
        failed = client.post(
            location + "/confirm",
            json={"expected_revision": 1, "expected_review_revision": 1},
            headers=request_headers(),
        )
        assert failed.status_code == 500 and "transactional" not in failed.text
        assert (
            store.products[PRODUCT]["revision"] == 1
            and store.products[PRODUCT]["category"] == "apparel"
        )
        store.fail_confirm = False
        client.put(
            location + "/review",
            json={"expected_review_revision": 1, "decisions": {}},
            headers=AUTH,
        )
        confirmed = client.post(
            location + "/confirm",
            json={"expected_revision": 1, "expected_review_revision": 2},
            headers=request_headers(),
        ).json()
        assert (
            confirmed["analysis"]["confirmed_revision"]
            == confirmed["product"]["revision"]
            == 1
        )


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("category", "shoes"),
        ("colours", ["maroon"]),
        ("materials", ["cotton", "cotton"]),
        ("pattern", "Made in Europe"),
        ("visual_description", "Genuine 100% silk for $50."),
    ],
)
def test_invalid_owner_corrections_are_rejected(field, value):
    with pytest.raises(ValidationError):
        ReviewRequest.model_validate(
            {
                "expected_review_revision": 0,
                "decisions": {field: {"action": "correct", "value": value}},
            }
        )


@pytest.mark.parametrize(
    "update",
    [
        {"price": 50},
        {
            "category": {
                "value": "accessory",
                "basis": "unknown",
                "reason_code": "not_visible",
            }
        },
        {"materials": {"value": ["cotton"], "basis": "visible", "reason_code": None}},
        {"colours": {"value": [], "basis": "visible", "reason_code": None}},
        {
            "visual_description": {
                "value": "Authentic Sri Lankan silk, 50 cm, export certified.",
                "basis": "visible",
                "reason_code": None,
            }
        },
    ],
)
def test_untrusted_model_fields_fail_closed(update):
    with pytest.raises(ValidationError):
        Suggestions.model_validate(suggestions() | update)


def test_invalid_provider_output_is_sanitized_and_replays_as_failed(api_fixture):
    app, store = api_fixture
    original = app.state.product_analyzer

    async def invalid(data, locale):
        return {"suggestions": suggestions() | {"price": "untrusted content"}}

    app.state.product_analyzer = analysis.Analyzer(
        original.model, original.notice_version, False, invalid
    )
    with TestClient(app) as client:
        headers = request_headers()
        result = client.post(URL, json=REQUEST, headers=headers)
        assert result.status_code == 502 and "untrusted content" not in result.text
        assert result.json()["error"]["code"] == "MODEL_OUTPUT_INVALID"
        replay = client.post(URL, json=REQUEST, headers=headers)
        assert replay.status_code == 200 and replay.json()["state"] == "failed"
        assert replay.json()["id"] == result.json()["error"]["analysis_id"]
        assert "suggestions" not in replay.json()
    assert len(store.rows) == 1


@pytest.mark.parametrize("expired", [False, True])
def test_running_request_replays_and_completion_discards_late_output(
    api_fixture, expired
):
    app, store = api_fixture

    async def exercise():
        began = asyncio.Event()
        release = asyncio.Event()
        original = app.state.product_analyzer

        async def gated(data, locale):
            began.set()
            await release.wait()
            return await original.analyze(data, locale)

        app.state.product_analyzer = analysis.Analyzer(
            original.model, original.notice_version, False, gated
        )
        async with (
            app.router.lifespan_context(app),
            httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app), base_url="http://test"
            ) as client,
        ):
            key = request_headers()
            running = asyncio.create_task(client.post(URL, json=REQUEST, headers=key))
            try:
                await asyncio.wait_for(began.wait(), timeout=5)
                duplicate = await client.post(URL, json=REQUEST, headers=key)
                assert (
                    duplicate.status_code == 202
                    and duplicate.headers["Retry-After"] == "2"
                )
                conflict = await client.post(
                    URL, json=REQUEST, headers=request_headers()
                )
                assert conflict.json()["error"]["code"] == "REQUEST_IN_PROGRESS"
                capacity = await client.post(
                    URL.replace(str(PRODUCT), str(SECOND_PRODUCT)),
                    json=REQUEST | {"image_id": str(SECOND_PHOTO)},
                    headers=request_headers(),
                )
                assert capacity.status_code == 429
                if expired:
                    store.rows[UUID(duplicate.json()["id"])]["lease_expires_at"] = now()
                else:
                    store.photos[PHOTO]["state"] = "retired"
            finally:
                release.set()
            result = await running
            assert result.status_code == (503 if expired else 409) and result.json()[
                "error"
            ]["code"] == ("ANALYSIS_INTERRUPTED" if expired else "ANALYSIS_STALE")
            stored = await client.get(duplicate.headers["Location"], headers=AUTH)
            assert (
                stored.json()["state"] == "failed"
                and "suggestions" not in stored.json()
            )

    asyncio.run(exercise())


def test_external_processing_requires_acknowledgement_before_photo_read(api_fixture):
    app, store = api_fixture
    original = app.state.product_analyzer
    app.state.product_analyzer = analysis.Analyzer(
        original.model, original.notice_version, True, original.analyze
    )
    with TestClient(app) as client:
        result = client.post(URL, json=REQUEST, headers=request_headers())
    assert result.status_code == 422
    assert result.json()["error"]["code"] == "EXTERNAL_PROCESSING_CONSENT_REQUIRED"
    assert store.downloads == store.calls == 0 and not store.rows
