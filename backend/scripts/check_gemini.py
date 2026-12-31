"""Explicit opt-in live check using synthetic text and an optional synthetic image."""

import argparse
import asyncio
import json
from time import perf_counter

from app.core.config import Settings
from app.core.gemini import GeminiClient, GeminiFailure


async def check(include_image: bool):
    config = Settings()
    client = GeminiClient(config)
    image = None
    if include_image:
        from scripts.evaluate_local_vision import fixture

        image = fixture("checked-fabric")
    output = await client.generate(
        "Return only the requested JSON verification object. No factual assessment is requested.",
        "Set transport_ok to true. This is a synthetic application connectivity test.",
        {
            "type": "object",
            "properties": {"transport_ok": {"type": "boolean"}},
            "required": ["transport_ok"],
            "additionalProperties": False,
        },
        deadline=perf_counter() + 24,
        image=image,
        max_tokens=256,
    )
    if json.loads(output) != {"transport_ok": True}:
        raise GeminiFailure("invalid")
    print(
        "PASS Gemini structured transport"
        + (" with a synthetic image" if image else " with synthetic text")
        + "; this is not a model-quality qualification."
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--live",
        action="store_true",
        help="Explicitly allow one Gemini API request using the configured free-tier key.",
    )
    parser.add_argument("--include-synthetic-image", action="store_true")
    args = parser.parse_args()
    if not args.live:
        print(
            "SKIPPED: add --live to authorize one network request. No API call was made."
        )
        return
    try:
        asyncio.run(check(args.include_synthetic_image))
    except (ValueError, GeminiFailure):
        raise SystemExit(
            "Gemini check unavailable. Verify the server-only key, free-tier project, model access and quota. No provider response or credential was logged."
        ) from None


if __name__ == "__main__":
    main()
