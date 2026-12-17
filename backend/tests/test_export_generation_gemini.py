import asyncio
import json
import sys
from time import perf_counter

import httpx
import pytest
from pydantic import SecretStr

from app.modules.export_generation import (
    PROMPT_VERSION,
    FixturePrompt,
    GenerationDraft,
    GenerationRejected,
)
from scripts import evaluate_export_generation
from scripts.export_generation_gemini import (
    ENDPOINT,
    MAX_BODY_BYTES,
    MODEL,
    GeminiDraftProvider,
)

pytestmark = pytest.mark.anyio
KEY = SecretStr("fixture-key")
PROMPT = FixturePrompt(PROMPT_VERSION, "Trusted system message", "{}", 256)


@pytest.fixture
def anyio_backend():
    return "asyncio"


def completion(*, reason="STOP", parts=None):
    return httpx.Response(
        200,
        json={
            "modelVersion": MODEL,
            "usageMetadata": {"promptTokenCount": 250, "candidatesTokenCount": 30},
            "candidates": [
                {
                    "finishReason": reason,
                    "content": {
                        "parts": parts if parts is not None else [{"text": "{}"}]
                    },
                }
            ],
        },
    )


async def test_gemini_receives_the_r9_schema_and_only_registered_fictional_cases():
    languages = []

    def respond(request):
        assert str(request.url) == ENDPOINT
        assert not request.url.query
        assert request.headers["x-goog-api-key"] == KEY.get_secret_value()
        payload = json.loads(request.content)
        assert set(payload) == {"systemInstruction", "contents", "generationConfig"}
        config = payload["generationConfig"]
        assert config["responseJsonSchema"] == GenerationDraft.model_json_schema()
        assert config["candidateCount"] == 1 and config["maxOutputTokens"] == 256
        assert config["responseMimeType"] == "application/json"
        (message,) = payload["contents"]
        assert message["role"] == "user"
        package = json.loads(message["parts"][0]["text"])
        assert set(package) == {
            "request_id",
            "language",
            "question",
            "evidence",
            "limitations",
        }
        assert all(
            unit["act"] == "FICTION-AMBER-WEIR" for unit in package["evidence"]["units"]
        )
        languages.append(package["language"])
        return completion()

    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
        provider = GeminiDraftProvider(client, KEY)
        report = await evaluate_export_generation.replay(lambda: provider)
    assert sorted(languages) == ["en"] * 7 + ["si"] * 7 + ["ta"] * 7
    assert provider.requests == 21
    assert all(
        case["failure"] == "structure" and case["model_version"] == MODEL
        for case in report["cases"]
    )
    assert report["core"] == [0, 15]


@pytest.mark.parametrize("status", [400, 401, 403, 404, 429])
async def test_quota_eligibility_or_contract_error_stops_subsequent_requests(status):
    def respond(_):
        return httpx.Response(status, content=b"private provider diagnostic")

    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
        provider = GeminiDraftProvider(client, KEY)
        for _ in range(2):
            with pytest.raises(GenerationRejected, match="^provider$"):
                await provider.draft(PROMPT, deadline=perf_counter() + 1)
    assert provider.requests == 1
    assert provider.blocked_status == status


@pytest.mark.parametrize(
    "reply,reason",
    [
        (httpx.Response(302, headers={"Location": "https://example.test"}), "provider"),
        (completion(reason="MAX_TOKENS"), "provider"),
        (completion(parts=[{"functionCall": {"name": "unrequested"}}]), "structure"),
        (httpx.Response(200, content=b"x" * (MAX_BODY_BYTES + 1)), "structure"),
    ],
)
async def test_unsafe_gemini_result_is_withheld_without_retry(reply, reason):
    async with httpx.AsyncClient(
        transport=httpx.MockTransport(lambda _: reply)
    ) as client:
        provider = GeminiDraftProvider(client, KEY)
        with pytest.raises(GenerationRejected, match=f"^{reason}$"):
            await provider.draft(PROMPT, deadline=perf_counter() + 1)
    assert provider.requests == 1


async def test_request_deadline_cancels_provider_wait():
    exited = asyncio.Event()

    async def respond(_):
        try:
            await asyncio.Future()
        finally:
            exited.set()

    async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
        with pytest.raises(TimeoutError):
            await GeminiDraftProvider(client, KEY).draft(
                PROMPT, deadline=perf_counter() + 0.05
            )
    assert exited.is_set()


@pytest.mark.parametrize("mode", ["--gemini-free-fictional", "--openai-fictional"])
def test_evaluator_has_no_hosted_mode(monkeypatch, capsys, mode):
    monkeypatch.setattr(sys, "argv", ["evaluate_export_generation", mode])
    with pytest.raises(SystemExit, match="^2$"):
        evaluate_export_generation.main()
    assert "unrecognized arguments" in capsys.readouterr().err
