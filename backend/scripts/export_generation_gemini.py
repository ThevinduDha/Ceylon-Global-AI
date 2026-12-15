"""Single-model Gemini transport for the private fictional qualification runner."""

import asyncio
import json
import re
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

MODEL = "gemini-3.5-flash-lite"
ENDPOINT = (
    f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent"
)
MAX_BODY_BYTES = 32_768


class GeminiDraftProvider:
    def __init__(self, client: httpx.AsyncClient, key: SecretStr):
        self._client = client
        self._key = key
        self.usage: tuple[int, int] | None = None
        self.model_version: str | None = None
        self.blocked_status: int | None = None
        self.requests = 0

    async def draft(self, prompt: FixturePrompt, *, deadline: float) -> bytes:
        self.usage = None
        self.model_version = None
        if self.blocked_status is not None:
            raise GenerationRejected("provider")
        timeout = min(WORKER_SECONDS, deadline - perf_counter())
        if timeout <= 0:
            raise GenerationRejected("timeout")
        if not 0 < prompt.output_tokens <= DEFAULT_BUDGET.output_tokens:
            raise GenerationRejected("budget")
        payload = {
            "systemInstruction": {"parts": [{"text": prompt.system}]},
            "contents": [{"role": "user", "parts": [{"text": prompt.data}]}],
            "generationConfig": {
                "candidateCount": 1,
                "maxOutputTokens": prompt.output_tokens,
                "thinkingConfig": {"thinkingLevel": "MINIMAL"},
                "responseMimeType": "application/json",
                "responseJsonSchema": GenerationDraft.model_json_schema(),
            },
        }
        body = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode()
        if len(body) > MAX_BODY_BYTES:
            raise GenerationRejected("budget")

        try:
            async with asyncio.timeout(timeout):
                self.requests += 1
                async with self._client.stream(
                    "POST",
                    ENDPOINT,
                    content=body,
                    headers={
                        "x-goog-api-key": self._key.get_secret_value(),
                        "Content-Type": "application/json",
                        "Accept-Encoding": "identity",
                    },
                    follow_redirects=False,
                ) as response:
                    if response.status_code in {400, 401, 403, 404, 429}:
                        self.blocked_status = response.status_code
                    if (
                        response.status_code != 200
                        or response.headers.get("Content-Encoding", "identity")
                        != "identity"
                    ):
                        raise GenerationRejected("provider")
                    raw = bytearray()
                    async for chunk in response.aiter_bytes(4096):
                        if len(raw) + len(chunk) > MAX_BODY_BYTES:
                            raise GenerationRejected("structure")
                        raw.extend(chunk)
        except httpx.TimeoutException:
            raise GenerationRejected("timeout") from None
        except httpx.HTTPError:
            raise GenerationRejected("provider") from None

        try:
            result = json.loads(raw)
            version = result["modelVersion"]
            if not re.fullmatch(MODEL.replace(".", r"\.") + r"(?:-\d{3})?", version):
                raise GenerationRejected("provider")
            self.model_version = version
            usage = result["usageMetadata"]
            counts = (usage["promptTokenCount"], usage.get("candidatesTokenCount", 0))
            if any(type(count) is not int or count < 0 for count in counts):
                raise GenerationRejected("structure")
            self.usage = counts
            if result.get("promptFeedback", {}).get("blockReason"):
                raise GenerationRejected("provider")
            (candidate,) = result["candidates"]
            if candidate["finishReason"] != "STOP":
                raise GenerationRejected("provider")
            parts = candidate["content"]["parts"]
            if any(part.keys() - {"text", "thoughtSignature"} for part in parts):
                raise GenerationRejected("structure")
            content = "".join(part["text"] for part in parts).encode("utf-8")
        except GenerationRejected:
            raise
        except (ValueError, TypeError, AttributeError, KeyError, RecursionError):
            raise GenerationRejected("structure") from None
        if not 0 < len(content) <= MAX_DRAFT_BYTES:
            raise GenerationRejected("structure")
        return content
