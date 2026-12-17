"""One supervised, offline llama.cpp process per Consultant draft."""

import asyncio
import ctypes
import hashlib
import json
import os
import secrets
import socket
import subprocess
import tempfile
import zipfile
from pathlib import Path
from time import perf_counter

import httpx

from app.modules.export_generation import (
    DEFAULT_BUDGET,
    MAX_DRAFT_BYTES,
    WORKER_SECONDS,
    FixturePrompt,
    GenerationDraft,
    GenerationRejected,
)
from scripts.local_vision_worker import (
    WorkerError,
    available_ram,
    gpu_slot,
    vision_slot,
)

MODEL = "Qwen3.5-2B-Q4_K_M"
REVISION = "7d26695454df6de5fbcce2e58681e62dae06ce43"
ARTIFACT = "Qwen_Qwen3.5-2B-Q4_K_M.gguf"
MODEL_SHA = "57a1085840f497d764a7fc5d346922dbde961efb54cc792ea81d694fd846a1d8"
ARCHIVE_SHA = "8664888616ebdfbccf2c0bc0f41506631c36eaff766e220deaf40a5d8a28cdc8"
ROOT = Path(__file__).resolve().parents[3] / "research/local/generation-preflight"
RUNTIME = ROOT / "b13146-win-cpu-x64"
GIB = 1024**3
ENTRY_RAM = 4 * GIB
HEADROOM = GIB
MAX_WORKING_SET = 3 * GIB
MAX_BODY = 65_536
FILES = frozenset(
    [
        "LICENSE-LLVM-OpenMP",
        "ggml-base.dll",
        "ggml-cpu-alderlake.dll",
        "ggml-cpu-sse42.dll",
        "ggml-cpu-x64.dll",
        "ggml.dll",
        "libomp.dll",
        "llama-common.dll",
        "llama-server-impl.dll",
        "llama-server.exe",
        "llama.dll",
        "mtmd.dll",
    ]
)


def _windows() -> bool:
    return os.name == "nt"


def _digest(path: Path) -> str:
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def _identity(path: Path) -> tuple[int, int, int]:
    if path.is_symlink() or not path.is_file():
        raise GenerationRejected("provider")
    info = path.stat()
    return info.st_ino, info.st_size, info.st_mtime_ns


def _verify_artifacts() -> dict[Path, tuple[int, int, int]]:
    model = ROOT / ARTIFACT
    archive = ROOT / "llama-b13146-bin-win-cpu-x64.zip"
    if RUNTIME.is_symlink() or {item.name for item in RUNTIME.iterdir()} != FILES:
        raise GenerationRejected("provider")
    identities = {
        path: _identity(path)
        for path in [model, archive, *(RUNTIME / name for name in FILES)]
    }
    if (
        identities[model][1] != 1396198496
        or _digest(model) != MODEL_SHA
        or _digest(archive) != ARCHIVE_SHA
    ):
        raise GenerationRejected("provider")
    with zipfile.ZipFile(archive) as package:
        for name in FILES:
            with package.open(name) as stream:
                if (
                    _digest(RUNTIME / name)
                    != hashlib.file_digest(stream, "sha256").hexdigest()
                ):
                    raise GenerationRejected("provider")
    if any(_identity(path) != identity for path, identity in identities.items()):
        raise GenerationRejected("provider")
    return identities


class _MemoryCounters(ctypes.Structure):
    _fields_ = [
        ("size", ctypes.c_ulong),
        ("faults", ctypes.c_ulong),
        ("peak", ctypes.c_size_t),
        *((f"value_{index}", ctypes.c_size_t) for index in range(7)),
    ]


def _peak_bytes(process: subprocess.Popen) -> int:
    counters = _MemoryCounters()
    counters.size = ctypes.sizeof(counters)
    query = ctypes.windll.psapi.GetProcessMemoryInfo
    query.argtypes = (ctypes.c_void_p, ctypes.POINTER(_MemoryCounters), ctypes.c_ulong)
    if not query(int(process._handle), ctypes.byref(counters), counters.size):
        raise GenerationRejected("provider")
    return counters.peak


def _listeners(system: str, process: subprocess.Popen, port: int) -> bool:
    command = str(Path(system) / "System32" / "netstat.exe")
    result = subprocess.check_output(
        [command, "-ano", "-p", "tcp"],
        text=True,
        timeout=3,
        creationflags=subprocess.CREATE_NO_WINDOW,
    )
    owned = [
        fields[1]
        for line in result.splitlines()
        if len(fields := line.split()) == 5
        and fields[0] == "TCP"
        and fields[3] == "LISTENING"
        and fields[4] == str(process.pid)
    ]
    return owned == [f"127.0.0.1:{port}"]


async def _json_request(client: httpx.AsyncClient, path: str, payload=None):
    method = "GET" if payload is None else "POST"
    async with client.stream(method, path, json=payload) as reply:
        if reply.status_code != 200:
            raise GenerationRejected("provider")
        raw = bytearray()
        async for part in reply.aiter_bytes(4096):
            if len(raw) + len(part) > MAX_BODY:
                raise GenerationRejected("structure")
            raw.extend(part)
    return json.loads(raw)


async def _compact_grammar(client, choices: tuple[str, ...], output_tokens: int) -> str:
    alternatives = []
    for choice in choices:
        tokens = (
            await _json_request(
                client, "/tokenize", {"content": choice, "parse_special": False}
            )
        )["tokens"]
        if not isinstance(tokens, list) or any(
            type(token) is not int or token < 0 for token in tokens
        ):
            raise GenerationRejected("structure")
        if not 0 < len(tokens) < output_tokens:
            raise GenerationRejected("budget")
        # Character rules allow longer tokenizations of the same text.
        alternatives.append(" ".join(f"<[{token}]>" for token in tokens))
    return "root ::= " + " | ".join(alternatives)


class LocalDraftProvider:
    """Backend-owned paths and loopback transport. No resident model or remote fallback."""

    def __init__(self):
        self._artifacts: dict[Path, tuple[int, int, int]] | None = None
        self._busy = False
        self.usage: tuple[int, int] | None = None
        self.peak_mib: float | None = None
        self.model_version = REVISION

    def _observe(self, process: subprocess.Popen) -> None:
        if process.poll() is not None:
            raise GenerationRejected("provider")
        peak = _peak_bytes(process)
        self.peak_mib = peak / 2**20
        if peak > MAX_WORKING_SET or available_ram() < HEADROOM:
            raise GenerationRejected("resource")

    async def _generate(
        self, client, process, port, system, prompt, schema, compact_choices
    ):
        while True:
            try:
                if (await _json_request(client, "/health"))["status"] == "ok":
                    break
            except (httpx.ConnectError, GenerationRejected):
                pass
            await asyncio.sleep(0.08)
        if not await asyncio.to_thread(_listeners, system, process, port):
            raise GenerationRejected("provider")
        messages = [
            {"role": "system", "content": prompt.system},
            {"role": "user", "content": prompt.data},
        ]
        rendered = (
            await _json_request(
                client,
                "/apply-template",
                {
                    "messages": messages,
                    "chat_template_kwargs": {"enable_thinking": False},
                },
            )
        )["prompt"]
        if rendered.count("<|im_start|>") != 3:
            raise GenerationRejected("structure")
        tokens = (
            await _json_request(
                client, "/tokenize", {"content": rendered, "parse_special": True}
            )
        )["tokens"]
        evidence = json.dumps(json.loads(prompt.data)["evidence"], ensure_ascii=False)
        evidence_tokens = (
            await _json_request(
                client, "/tokenize", {"content": evidence, "parse_special": False}
            )
        )["tokens"]
        if (
            not 0 < len(tokens) <= DEFAULT_BUDGET.prompt_tokens
            or len(evidence_tokens) > DEFAULT_BUDGET.evidence_tokens
        ):
            raise GenerationRejected("budget")
        constraint = {"json_schema": schema}
        if compact_choices:
            constraint = {
                "grammar": await _compact_grammar(
                    client, compact_choices, prompt.output_tokens
                )
            }
        result = await _json_request(
            client,
            "/completion",
            {
                "prompt": tokens,
                **constraint,
                "temperature": 0,
                "seed": 42,
                "cache_prompt": False,
                "n_predict": prompt.output_tokens,
                "stream": False,
            },
        )
        if (
            not result["stop"]
            or result.get("truncated")
            or result.get("stop_type") not in {"eos", "word"}
        ):
            raise GenerationRejected("structure")
        self.usage = (len(tokens), result["timings"]["predicted_n"])
        content = result["content"].encode("utf-8")
        if not 0 < len(content) <= MAX_DRAFT_BYTES:
            raise GenerationRejected("structure")
        return content

    async def draft(
        self,
        prompt: FixturePrompt,
        *,
        deadline: float,
        schema: dict | None = None,
        compact_choices: tuple[str, ...] = (),
    ) -> bytes:
        if not _windows():
            raise GenerationRejected("provider")
        if self._busy:
            raise GenerationRejected("busy")
        self.usage = None
        self.peak_mib = None
        if (
            not 0 < prompt.output_tokens <= DEFAULT_BUDGET.output_tokens
            or any(marker in prompt.data for marker in ("<|", "<think>", "</think>"))
            or len(prompt.data.encode()) > MAX_BODY
        ):
            raise GenerationRejected("budget")
        timeout = min(WORKER_SECONDS, deadline - perf_counter())
        if timeout <= 0:
            raise GenerationRejected("timeout")
        self._busy = True
        try:
            async with asyncio.timeout(timeout):
                if self._artifacts is None:
                    self._artifacts = await asyncio.to_thread(_verify_artifacts)
                if any(
                    _identity(path) != identity
                    for path, identity in self._artifacts.items()
                ):
                    raise GenerationRejected("provider")
                with vision_slot("Local\\CeylonGlobalAIVisionCPU"), gpu_slot():
                    if available_ram() < ENTRY_RAM:
                        raise GenerationRejected("resource")
                    return await self._run(
                        prompt,
                        schema or GenerationDraft.model_json_schema(),
                        compact_choices,
                    )
        except WorkerError as error:
            raise GenerationRejected(
                "busy" if error.code == "busy" else "provider"
            ) from None
        except (
            OSError,
            httpx.HTTPError,
            KeyError,
            TypeError,
            AttributeError,
            zipfile.BadZipFile,
        ):
            raise GenerationRejected("provider") from None
        finally:
            self._busy = False

    async def _run(
        self, prompt: FixturePrompt, schema: dict, compact_choices: tuple[str, ...] = ()
    ) -> bytes:
        with socket.socket() as reservation:
            reservation.bind(("127.0.0.1", 0))
            port = reservation.getsockname()[1]
        system = os.environ["SystemRoot"]
        with tempfile.TemporaryDirectory(prefix="cgai-llama-") as temporary:
            key = secrets.token_urlsafe(32)
            key_path = Path(temporary) / "worker-key.txt"
            key_path.write_text(key + "\n", encoding="ascii")
            # The Windows API runs a selector loop. Register cleanup before an await can cancel the request.
            process = subprocess.Popen(  # noqa: ASYNC220
                [
                    str(RUNTIME / "llama-server.exe"),
                    "--offline",
                    "-m",
                    str(ROOT / ARTIFACT),
                    "--host",
                    "127.0.0.1",
                    "--port",
                    str(port),
                    "--api-key-file",
                    str(key_path),
                    "--ctx-size",
                    str(DEFAULT_BUDGET.context_tokens),
                    "--n-predict",
                    str(prompt.output_tokens),
                    "--threads",
                    "4",
                    "--threads-batch",
                    "4",
                    "--parallel",
                    "1",
                    "--device",
                    "none",
                    "--n-gpu-layers",
                    "0",
                    "--no-webui",
                    "--no-slots",
                    "--no-webui-mcp-proxy",
                    "--no-context-shift",
                    "--no-cache-prompt",
                    "--jinja",
                    "--reasoning",
                    "off",
                    "--reasoning-budget",
                    "0",
                    "--chat-template-kwargs",
                    '{"enable_thinking":false}',
                ],
                cwd=RUNTIME,
                env={
                    "SystemRoot": system,
                    "WINDIR": system,
                    "PATH": str(Path(system) / "System32"),
                },
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                creationflags=subprocess.CREATE_NO_WINDOW,
            )
            try:
                async with httpx.AsyncClient(
                    base_url=f"http://127.0.0.1:{port}",
                    headers={"Authorization": "Bearer " + key},
                    trust_env=False,
                    follow_redirects=False,
                    timeout=None,
                ) as client:
                    task = asyncio.create_task(
                        self._generate(
                            client,
                            process,
                            port,
                            system,
                            prompt,
                            schema,
                            compact_choices,
                        )
                    )
                    try:
                        while not task.done():
                            self._observe(process)
                            await asyncio.wait({task}, timeout=0.1)
                        self._observe(process)
                        return task.result()
                    finally:
                        if not task.done():
                            task.cancel()
                        await asyncio.gather(task, return_exceptions=True)
            finally:
                if process.poll() is None:
                    process.kill()
                process.wait(timeout=5)
