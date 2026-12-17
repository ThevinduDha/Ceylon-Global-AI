import asyncio
from contextlib import nullcontext
from time import perf_counter
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest

from app.modules import export_llama as runtime
from app.modules.export_generation import (
    PROMPT_VERSION,
    FixturePrompt,
    GenerationRejected,
)

pytestmark = pytest.mark.anyio
PROMPT = FixturePrompt(PROMPT_VERSION, "Test system", '{"evidence":[]}', 256)


@pytest.fixture
def anyio_backend():
    return "asyncio"


async def test_unsupported_host_does_not_try_to_verify_or_start_a_worker(monkeypatch):
    verify = Mock()
    monkeypatch.setattr(runtime, "_windows", lambda: False)
    monkeypatch.setattr(runtime, "_verify_artifacts", verify)
    with pytest.raises(GenerationRejected, match="provider"):
        await runtime.LocalDraftProvider().draft(PROMPT, deadline=perf_counter() + 1)
    verify.assert_not_called()


async def test_low_ram_never_starts_a_worker(monkeypatch):
    provider = runtime.LocalDraftProvider()
    run = AsyncMock()
    monkeypatch.setattr(runtime, "_windows", lambda: True)
    monkeypatch.setattr(runtime, "_verify_artifacts", dict)
    monkeypatch.setattr(runtime, "vision_slot", lambda _: nullcontext())
    monkeypatch.setattr(runtime, "gpu_slot", nullcontext)
    monkeypatch.setattr(runtime, "available_ram", lambda: runtime.ENTRY_RAM - 1)
    monkeypatch.setattr(provider, "_run", run)
    with pytest.raises(GenerationRejected, match="resource"):
        await provider.draft(PROMPT, deadline=perf_counter() + 1)
    run.assert_not_awaited()


async def test_compact_grammar_uses_native_token_sequences_and_rejects_overflow(
    monkeypatch,
):
    fits = '{"text":"සිංහල தமிழ்"}'
    alternate = '{"text":"தமிழ் සිංහල"}'
    request = AsyncMock(side_effect=[{"tokens": [1, 2, 3]}, {"tokens": [1, 4, 3]}])
    client = object()
    monkeypatch.setattr(runtime, "_json_request", request)

    grammar = await runtime._compact_grammar(client, (fits, alternate), 4)
    assert grammar == "root ::= <[1]> <[2]> <[3]> | <[1]> <[4]> <[3]>"
    request.assert_any_await(
        client, "/tokenize", {"content": fits, "parse_special": False}
    )

    request.side_effect = None
    request.return_value = {"tokens": [1, 2, 3, 4]}
    with pytest.raises(GenerationRejected, match="budget"):
        await runtime._compact_grammar(client, (fits,), 4)


async def test_cancelled_loopback_request_kills_and_reaps_worker(monkeypatch):
    provider = runtime.LocalDraftProvider()
    process = SimpleNamespace(poll=lambda: None, kill=Mock(), wait=Mock())
    launch = Mock(return_value=process)
    entered = asyncio.Event()
    exited = asyncio.Event()

    async def generate(*_):
        entered.set()
        try:
            await asyncio.Future()
        finally:
            exited.set()

    monkeypatch.setattr(
        runtime, "os", SimpleNamespace(environ={"SystemRoot": "C:/Windows"})
    )
    monkeypatch.setattr(
        runtime,
        "subprocess",
        SimpleNamespace(Popen=launch, DEVNULL=-3, CREATE_NO_WINDOW=0),
    )
    monkeypatch.setattr(provider, "_generate", generate)
    monkeypatch.setattr(provider, "_observe", lambda _: None)
    running = asyncio.create_task(provider._run(PROMPT, {}))
    await asyncio.wait_for(entered.wait(), timeout=2)
    running.cancel()
    with pytest.raises(asyncio.CancelledError):
        await running
    assert exited.is_set()
    command = launch.call_args.args[0]
    assert (
        "--offline" in command and command[command.index("--host") + 1] == "127.0.0.1"
    )
    process.kill.assert_called_once_with()
    process.wait.assert_called_once_with(timeout=5)
