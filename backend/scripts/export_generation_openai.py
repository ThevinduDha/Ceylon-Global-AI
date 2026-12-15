"""Bounded OpenAI transport for the private R9 fictional evaluation only."""

import asyncio
import json
from time import perf_counter

import httpx
from pydantic import SecretStr

from app.modules.export_generation import (
    DEFAULT_BUDGET,
    MAX_DRAFT_BYTES,
    WORKER_SECONDS,
    FixturePrompt,
    GenerationDraft,
    GenerationRejected,
)

MODEL = "gpt-5.4-mini-2026-03-17"
ENDPOINT = "https://api.openai.com/v1/chat/completions"
MAX_REQUEST_BYTES = 4096
MAX_RESPONSE_BYTES = 32_768


class OpenAIDraftProvider:
    def __init__(self, client: httpx.AsyncClient, key: SecretStr):
        self._client = client
        self._key = key
        self.usage: tuple[int, int] | None = None

    async def draft(self, prompt: FixturePrompt, *, deadline: float) -> bytes:
        self.usage = None
        timeout = min(WORKER_SECONDS, deadline - perf_counter())
        if timeout <= 0:
            raise GenerationRejected("timeout")
        if not 0 < prompt.output_tokens <= DEFAULT_BUDGET.output_tokens:
            raise GenerationRejected("budget")
        payload = json.dumps(
            {
                "model": MODEL,
                "store": False,
                "reasoning_effort": "none",
                "max_completion_tokens": prompt.output_tokens,
                "messages": [
                    {"role": "system", "content": prompt.system},
                    {"role": "user", "content": prompt.data},
                ],
                "response_format": {
                    "type": "json_schema",
                    "json_schema": {
                        "name": "export_generation_draft_v1",
                        "strict": True,
                        "schema": GenerationDraft.model_json_schema(),
                    },
                },
            },
            separators=(",", ":"),
            ensure_ascii=False,
        ).encode("utf-8")
        if len(payload) > MAX_REQUEST_BYTES:
            raise GenerationRejected("budget")

        try:
            async with asyncio.timeout(timeout):
                async with self._client.stream(
                    "POST",
                    ENDPOINT,
                    content=payload,
                    headers={
                        "Authorization": "Bearer " + self._key.get_secret_value(),
                        "Content-Type": "application/json",
                        "Accept-Encoding": "identity",
                    },
                    follow_redirects=False,
                ) as response:
                    if (
                        response.status_code != 200
                        or response.headers.get("Content-Encoding", "identity")
                        != "identity"
                    ):
                        raise GenerationRejected("provider")
                    raw = bytearray()
                    async for chunk in response.aiter_bytes(4096):
                        if len(raw) + len(chunk) > MAX_RESPONSE_BYTES:
                            raise GenerationRejected("structure")
                        raw.extend(chunk)
        except httpx.TimeoutException:
            raise GenerationRejected("timeout") from None
        except httpx.HTTPError:
            raise GenerationRejected("provider") from None

        try:
            body = json.loads(raw)
            if body["model"] != MODEL:
                raise GenerationRejected("provider")
            usage = body["usage"]
            counts = (usage["prompt_tokens"], usage["completion_tokens"])
            if any(type(count) is not int or count < 0 for count in counts):
                raise GenerationRejected("structure")
            self.usage = counts
            (choice,) = body["choices"]
            message = choice["message"]
            if choice["finish_reason"] != "stop" or message.get("refusal"):
                raise GenerationRejected("provider")
            content = message["content"].encode("utf-8")
        except GenerationRejected:
            raise
        except (ValueError, TypeError, AttributeError, KeyError, RecursionError):
            raise GenerationRejected("structure") from None
        if not 0 < len(content) <= MAX_DRAFT_BYTES:
            raise GenerationRejected("structure")
        return content
