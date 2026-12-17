"""Hosted qualification transport tests with a controlled HTTP boundary."""

import asyncio
import json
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
from scripts.evaluate_export_generation import replay
from scripts.export_generation_openai import (
    ENDPOINT,
    MAX_RESPONSE_BYTES,
    MODEL,
    OpenAIDraftProvider,
)

pytestmark = pytest.mark.anyio


@pytest.fixture
def anyio_backend():
    return "asyncio"


KEY = SecretStr("fixture-transport-key")
PROMPT = FixturePrompt(PROMPT_VERSION, "Return JSON.", "{}", 256)


def completion(content="{}", **changes):
    return httpx.Response(
        200,
        json={
            "model": MODEL,
            "usage": {"prompt_tokens": 900, "completion_tokens": 12},
            "choices": [
                {"finish_reason": "stop", "message": {"content": content}} | changes
            ],
        },
    )


async def test_hosted_evaluator_sends_only_registered_fictional_inputs():
    calls = []

    def reply(request):
        assert str(request.url) == ENDPOINT
        assert request.headers["authorization"] == "Bearer fixture-transport-key"
        payload = json.loads(request.content)
        assert payload["model"] == MODEL and payload["store"] is False
        assert payload["max_completion_tokens"] == 256
        assert "tools" not in payload
        schema = payload["response_format"]["json_schema"]
        assert schema["strict"] is True
        assert schema["schema"] == GenerationDraft.model_json_schema()
        fixed, data = payload["messages"]
        assert fixed["role"] == "system" and data["role"] == "user"
        package = json.loads(data["content"])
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
        calls.append(package["language"])
        return completion()

    async with httpx.AsyncClient(transport=httpx.MockTransport(reply)) as client:
        report = await replay(lambda: OpenAIDraftProvider(client, KEY))
    assert sorted(calls) == ["en"] * 7 + ["si"] * 7 + ["ta"] * 7
    assert report["core"] == [0, 15]
    assert all(row["failure"] == "structure" for row in report["cases"])
    assert report["metrics"]["usage"]["input_tokens"] == {"n": 21, "max": 900}


@pytest.mark.parametrize(
    ("response", "reason"),
    [
        (httpx.Response(302, headers={"Location": "https://example.test"}), "provider"),
        (httpx.Response(503, content=b"private provider message"), "provider"),
        (completion(finish_reason="length"), "provider"),
        (completion(message={"refusal": "private reason"}), "provider"),
        (httpx.Response(200, content=b"x" * (MAX_RESPONSE_BYTES + 1)), "structure"),
    ],
)
async def test_transport_rejects_unsafe_responses_without_retry(response, reason):
    calls = []

    def reply(request):
        calls.append(request.url)
        return response

    async with httpx.AsyncClient(transport=httpx.MockTransport(reply)) as client:
        with pytest.raises(GenerationRejected, match=f"^{reason}$"):
            await OpenAIDraftProvider(client, KEY).draft(
                PROMPT, deadline=perf_counter() + 1
            )
    assert len(calls) == 1


async def test_transport_cancels_when_absolute_deadline_expires():
    cancelled = asyncio.Event()

    async def reply(_):
        try:
            await asyncio.Future()
        finally:
            cancelled.set()

    async with httpx.AsyncClient(transport=httpx.MockTransport(reply)) as client:
        with pytest.raises(TimeoutError):
            await OpenAIDraftProvider(client, KEY).draft(
                PROMPT, deadline=perf_counter() + 0.05
            )
    assert cancelled.is_set()
