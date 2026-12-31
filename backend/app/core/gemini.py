"""Opt-in, bounded Gemini transport. No paid tools, retries or provider switching."""

import asyncio
import base64
import json
from datetime import datetime, timezone
from time import perf_counter

import httpx

MODEL = "gemini-3.5-flash-lite"
NOTICE = "gemini-photo-v1"
MAX_RESPONSE = 65_536


class GeminiFailure(Exception):
    def __init__(self, code: str):
        self.code = code
        super().__init__(code)


class GeminiClient:
    def __init__(self, config, *, transport: httpx.AsyncBaseTransport | None = None):
        if (
            not config.gemini_enabled
            or not config.gemini_free_tier_confirmed
            or not config.gemini_api_key.get_secret_value().strip()
        ):
            raise ValueError(
                "Gemini is not configured for an approved free-tier project."
            )
        self._key = config.gemini_api_key.get_secret_value().strip()
        self.model = config.gemini_model
        self._transport = transport
        self._limit = config.gemini_daily_request_limit
        self._day = ""
        self._requests = 0
        self._lock = asyncio.Lock()

    async def generate(
        self,
        system: str,
        text: str,
        schema: dict,
        *,
        deadline: float,
        image: bytes | None = None,
        max_tokens: int = 2048,
    ) -> bytes:
        seconds = min(24.0, deadline - perf_counter())
        if seconds <= 0:
            raise GeminiFailure("timeout")
        if (
            len(text.encode()) > 65_536
            or len(system.encode()) > 8192
            or not 1 <= max_tokens <= 4096
        ):
            raise GeminiFailure("invalid")
        parts = [{"text": text}]
        if image is not None:
            if (
                not 12 <= len(image) <= 2_097_152
                or image[:4] != b"RIFF"
                or image[8:12] != b"WEBP"
            ):
                raise GeminiFailure("invalid")
            parts.append(
                {
                    "inlineData": {
                        "mimeType": "image/webp",
                        "data": base64.b64encode(image).decode("ascii"),
                    }
                }
            )
        async with self._lock:
            today = datetime.now(timezone.utc).date().isoformat()
            if today != self._day:
                self._day, self._requests = today, 0
            if self._requests >= self._limit:
                raise GeminiFailure("rate_limited")
            self._requests += 1
        payload = {
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": [{"role": "user", "parts": parts}],
            "generationConfig": {
                "responseMimeType": "application/json",
                "responseJsonSchema": schema,
                "maxOutputTokens": max_tokens,
                "candidateCount": 1,
                "thinkingConfig": {"thinkingLevel": "MINIMAL"},
            },
        }
        try:
            async with (
                asyncio.timeout(seconds),
                httpx.AsyncClient(
                    timeout=httpx.Timeout(seconds, connect=min(5.0, seconds)),
                    trust_env=False,
                    follow_redirects=False,
                    transport=self._transport,
                ) as client,
                client.stream(
                    "POST",
                    f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent",
                    headers={
                        "x-goog-api-key": self._key,
                        "Accept-Encoding": "identity",
                    },
                    json=payload,
                ) as response,
            ):
                if response.status_code != 200:
                    raise GeminiFailure(
                        "rate_limited" if response.status_code == 429 else "unavailable"
                    )
                if response.headers.get("Content-Encoding", "identity") != "identity":
                    raise GeminiFailure("invalid")
                raw = bytearray()
                async for chunk in response.aiter_bytes(chunk_size=4096):
                    raw.extend(chunk)
                    if len(raw) > MAX_RESPONSE:
                        raise GeminiFailure("invalid")
            body = json.loads(raw)
            if body.get("promptFeedback", {}).get("blockReason"):
                raise GeminiFailure("refused")
            candidates = body.get("candidates", [])
            if len(candidates) != 1 or candidates[0].get("finishReason") != "STOP":
                raise GeminiFailure("invalid")
            output = candidates[0]["content"]["parts"]
            if not output or any(
                set(part) - {"text", "thoughtSignature"}
                or not isinstance(part.get("text"), str)
                for part in output
            ):
                raise GeminiFailure("invalid")
            result = "".join(part["text"] for part in output).encode("utf-8")
            if not 0 < len(result) <= 32_768:
                raise GeminiFailure("invalid")
            json.loads(result)
            return result
        except TimeoutError:
            raise GeminiFailure("timeout") from None
        except httpx.HTTPError:
            raise GeminiFailure("unavailable") from None
        except (ValueError, TypeError, KeyError, IndexError, AttributeError):
            raise GeminiFailure("invalid") from None
