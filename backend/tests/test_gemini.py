import asyncio
import json
from time import perf_counter
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api.routes import portfolio as route
from app.api.routes import products
from app.core.config import Settings
from app.core.gemini import MODEL, NOTICE, GeminiClient, GeminiFailure
from app.main import create_app
from app.modules.export_generation import GenerationRejected
from app.modules.gemini_draft import GeminiDraft
from app.modules.portfolio_description import generate, permitted_wording
from app.modules.products.analysis import AnalysisProcessingError
from app.modules.products.gemini_vision import analyzer
from app.schemas.portfolio import PortfolioDescriptionRequest
from app.schemas.product_ai import DESCRIPTION_LOCALES, REVIEW_VALUES

BASE = {
    "language": "en",
    "craft": "batik",
    "category": "accessory",
    "material": "cotton",
    "confirmed": True,
}


def settings(**changes):
    return Settings(
        _env_file=None,
        **(
            {
                "gemini_enabled": True,
                "gemini_free_tier_confirmed": True,
                "gemini_api_key": "fictional-server-key",
            }
            | changes
        ),
    )


def envelope(value, **changes):
    return {
        "candidates": [
            {
                "finishReason": "STOP",
                "content": {"parts": [{"text": json.dumps(value, ensure_ascii=False)}]},
                **changes,
            }
        ]
    }


@pytest.mark.parametrize(
    "changes",
    [
        {"gemini_api_key": ""},
        {"gemini_free_tier_confirmed": False},
        {"gemini_enabled": False, "gemini_portfolio_enabled": True},
        {"gemini_model": "paid-model"},
        {"gemini_daily_request_limit": 0},
        {"gemini_daily_request_limit": 101},
        {"gemini_portfolio_enabled": True, "local_portfolio_description_enabled": True},
        {"gemini_product_enabled": True, "local_vision_enabled": True},
    ],
)
def test_invalid_or_unapproved_configuration_is_rejected(changes):
    with pytest.raises(ValidationError):
        settings(**changes)


def test_disabled_configuration_stays_off_and_key_is_redacted():
    config = Settings(_env_file=None)
    assert not config.gemini_enabled and not config.gemini_portfolio_enabled
    with pytest.raises(ValueError):
        GeminiClient(config)
    assert "fictional-server-key" not in repr(settings())


@pytest.mark.parametrize("language", ["en", "si", "ta"])
def test_portfolio_generation_uses_gemini_without_exposing_user_identity(language):
    facts = PortfolioDescriptionRequest(**(BASE | {"language": language}))
    expected = permitted_wording(facts)[0]
    value = facts.model_dump(include={"language"}) | {"description": expected}

    def provider(request):
        assert request.url.host == "generativelanguage.googleapis.com"
        assert request.url.path == f"/v1beta/models/{MODEL}:generateContent"
        assert not request.url.query
        assert request.headers["x-goog-api-key"] == "fictional-server-key"
        payload = json.loads(request.content)
        assert "tools" not in payload and "cachedContent" not in payload
        data = json.loads(payload["contents"][0]["parts"][0]["text"])
        assert data == {
            "language": language,
            "evidence": {
                "craft": "batik",
                "category": "accessory",
                "material": "cotton",
            },
        }
        assert payload["generationConfig"]["responseJsonSchema"]["type"] == "string"
        return httpx.Response(
            200,
            json=envelope(json.dumps(value, ensure_ascii=False, separators=(",", ":"))),
        )

    client = GeminiClient(settings(), transport=httpx.MockTransport(provider))
    result = asyncio.run(generate(GeminiDraft(client), facts, perf_counter() + 20))
    assert result.description == expected and result.language == language


@pytest.mark.parametrize(
    "status,code",
    [
        (301, "unavailable"),
        (401, "unavailable"),
        (429, "rate_limited"),
        (500, "unavailable"),
    ],
)
def test_http_failures_do_not_retry_redirect_or_expose_details(status, code):
    calls = []

    def provider(request):
        calls.append(request)
        return httpx.Response(
            status,
            headers={"Location": "https://other.example.test"},
            text="private provider error",
        )

    with pytest.raises(GeminiFailure, match=code):
        asyncio.run(
            GeminiClient(settings(), transport=httpx.MockTransport(provider)).generate(
                "system", "data", {}, deadline=perf_counter() + 20
            )
        )
    assert len(calls) == 1


@pytest.mark.parametrize(
    "body",
    [
        {"promptFeedback": {"blockReason": "SAFETY"}},
        {"candidates": []},
        envelope({}, finishReason="MAX_TOKENS"),
        {
            "candidates": [
                {
                    "finishReason": "STOP",
                    "content": {"parts": [{"functionCall": {"name": "anything"}}]},
                }
            ]
        },
    ],
)
def test_blocked_incomplete_and_tool_results_are_withheld(body):
    client = GeminiClient(
        settings(),
        transport=httpx.MockTransport(lambda _: httpx.Response(200, json=body)),
    )
    with pytest.raises(GeminiFailure):
        asyncio.run(client.generate("system", "data", {}, deadline=perf_counter() + 20))


def test_oversized_response_is_withheld():
    client = GeminiClient(
        settings(),
        transport=httpx.MockTransport(
            lambda _: httpx.Response(200, content=b"x" * 70000)
        ),
    )
    with pytest.raises(GeminiFailure, match="invalid"):
        asyncio.run(client.generate("system", "data", {}, deadline=perf_counter() + 20))


def test_daily_cap_is_shared_and_timeout_never_dispatches():
    calls = []

    def provider(request):
        calls.append(request)
        return httpx.Response(200, json=envelope({"ok": True}))

    client = GeminiClient(
        settings(gemini_daily_request_limit=1), transport=httpx.MockTransport(provider)
    )

    async def run():
        with pytest.raises(GeminiFailure, match="timeout"):
            await client.generate("system", "data", {}, deadline=perf_counter() - 1)
        await client.generate("system", "data", {}, deadline=perf_counter() + 20)
        with pytest.raises(GeminiFailure, match="rate_limited"):
            await client.generate("system", "data", {}, deadline=perf_counter() + 20)

    asyncio.run(run())
    assert len(calls) == 1


@pytest.mark.parametrize("language", ["en", "si", "ta"])
def test_vision_suggestions_use_only_the_selected_prepared_photo_and_native_description(
    language,
):
    unknown = {
        "value": None,
        "basis": "unknown",
        "reason_code": "insufficient_evidence",
    }
    description = next(
        text for text, code in DESCRIPTION_LOCALES.items() if code == language
    )
    value = {name: unknown.copy() for name in REVIEW_VALUES}
    value.update(
        image_quality={"status": "usable", "flags": []},
        visual_description={
            "value": description,
            "basis": "visible",
            "reason_code": None,
        },
    )
    photo = b"RIFF1234WEBPfixture"

    def provider(request):
        payload = json.loads(request.content)
        parts = payload["contents"][0]["parts"]
        assert parts[1]["inlineData"]["mimeType"] == "image/webp"
        assert "owner" not in str(payload) and "object_key" not in str(payload)
        return httpx.Response(200, json=envelope(value))

    adapter = analyzer(
        GeminiClient(settings(), transport=httpx.MockTransport(provider))
    )
    assert adapter.external and adapter.notice_version == NOTICE
    result = asyncio.run(
        adapter.analyze(SimpleNamespace(format="image/webp", data=photo), language)
    )
    assert result["suggestions"]["visual_description"]["value"] == description


def test_vision_withholds_factual_material_claims():
    unknown = {
        "value": None,
        "basis": "unknown",
        "reason_code": "insufficient_evidence",
    }
    value = {name: unknown.copy() for name in REVIEW_VALUES}
    value.update(
        image_quality={"status": "usable", "flags": []},
        materials={"value": ["cotton"], "basis": "tentative", "reason_code": None},
    )
    adapter = analyzer(
        GeminiClient(
            settings(),
            transport=httpx.MockTransport(
                lambda _: httpx.Response(200, json=envelope(value))
            ),
        )
    )
    with pytest.raises(AnalysisProcessingError, match="MODEL_OUTPUT_INVALID"):
        asyncio.run(
            adapter.analyze(
                SimpleNamespace(format="image/webp", data=b"RIFF1234WEBPfixture"), "en"
            )
        )


def test_unsupported_portfolio_claims_are_withheld():
    client = GeminiClient(
        settings(),
        transport=httpx.MockTransport(
            lambda _: httpx.Response(
                200,
                json=envelope(
                    '{"language":"en","description":"Certified organic cotton."}'
                ),
            )
        ),
    )
    with pytest.raises(GenerationRejected):
        asyncio.run(
            generate(
                GeminiDraft(client),
                PortfolioDescriptionRequest(**BASE),
                perf_counter() + 20,
            )
        )


@pytest.mark.parametrize("conflict", [False, True])
def test_portfolio_endpoint_rechecks_owner_and_revision(monkeypatch, conflict):
    owner = uuid4()
    saved = {"id": uuid4(), "revision": 1}
    monkeypatch.setattr(products, "admitted_identity", AsyncMock(return_value=owner))
    monkeypatch.setattr(route, "admitted_identity", AsyncMock(return_value=owner))
    monkeypatch.setattr(
        route,
        "_draft_identity",
        AsyncMock(side_effect=[saved, saved | {"revision": 2 if conflict else 1}]),
    )

    async def disconnected(_request):
        await asyncio.sleep(60)

    monkeypatch.setattr(route, "wait_for_disconnect", disconnected)
    facts = PortfolioDescriptionRequest(**BASE)
    output = {"language": "en", "description": permitted_wording(facts)[0]}
    app = create_app(settings(gemini_portfolio_enabled=True))
    with TestClient(app) as client:
        app.state.portfolio_local_draft = GeminiDraft(
            GeminiClient(
                settings(),
                transport=httpx.MockTransport(
                    lambda _: httpx.Response(
                        200, json=envelope(json.dumps(output, separators=(",", ":")))
                    )
                ),
            )
        )
        response = client.post("/me/portfolio/description", json=BASE)
    assert response.status_code == (409 if conflict else 200)
    assert response.headers["cache-control"] == "private, no-store"
    if not conflict:
        assert response.json() == output


def test_configuration_is_private_and_requires_admission(monkeypatch):
    app = create_app(settings(gemini_product_enabled=True))
    with TestClient(app) as client:
        assert client.get("/me/ai/product-configuration").status_code == 401
        monkeypatch.setattr(
            products, "admitted_identity", AsyncMock(return_value=uuid4())
        )
        response = client.get("/me/ai/product-configuration")
    assert response.status_code == 200
    assert response.json() == {
        "enabled": True,
        "notice_version": NOTICE,
        "external": True,
    }
    assert (
        "key" not in response.text
        and response.headers["cache-control"] == "private, no-store"
    )
