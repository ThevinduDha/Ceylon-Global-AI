"""Private, offline one-request SmolVLM worker for the Windows CUDA runtime."""
# ruff: noqa: BLE001

import ctypes
import json
import os
import sys
from contextlib import contextmanager, redirect_stdout
from importlib.metadata import version
from io import BytesIO
from pathlib import Path
from time import perf_counter

MIB = 1024**2
RAM_MIN = 3072 * MIB
VRAM_MIN = 3072 * MIB
IMAGE_LIMIT = 2 * MIB
HEADER_LIMIT = 2048
STARTED = perf_counter()
PACKAGES = {
    "torch": "2.10.0+cu126",
    "transformers": "4.57.6",
    "huggingface-hub": "0.36.2",
    "safetensors": "0.7.0",
    "pillow": "13.0.0",
}


class WorkerError(Exception):
    def __init__(self, code):
        self.code = code
        super().__init__(code)


def mark(stage):
    if os.environ.get("CGAI_VISION_TIMING") == "1":
        print(
            f"VST {stage} {round((perf_counter() - STARTED) * 1000)}",
            file=sys.stderr,
            flush=True,
        )


def resource_reading(name, value):
    if os.environ.get("CGAI_VISION_TIMING") == "1":
        print(f"VSR {name} {value // MIB}", file=sys.stderr, flush=True)
    return value


def deny_network(_event, _args):
    # This worker is entirely offline, including loopback. Prevent Python
    # libraries from opening connections or resolving a network address.
    if _event in {
        "socket.connect",
        "socket.bind",
        "socket.sendto",
        "socket.sendmsg",
        "socket.getaddrinfo",
        "socket.gethostbyname",
        "socket.gethostbyaddr",
    }:
        raise PermissionError("Network access is disabled in the vision worker.")


@contextmanager
def vision_slot(name):
    if os.name != "nt":
        raise WorkerError("unavailable")
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.CreateMutexW.argtypes = (ctypes.c_void_p, ctypes.c_int, ctypes.c_wchar_p)
    kernel.CreateMutexW.restype = ctypes.c_void_p
    kernel.WaitForSingleObject.argtypes = (ctypes.c_void_p, ctypes.c_ulong)
    kernel.WaitForSingleObject.restype = ctypes.c_ulong
    kernel.ReleaseMutex.argtypes = kernel.CloseHandle.argtypes = (ctypes.c_void_p,)
    handle = kernel.CreateMutexW(None, False, name)
    if not handle:
        raise WorkerError("unavailable")
    try:
        wait = kernel.WaitForSingleObject(handle, 0)
        if wait == 258:
            raise WorkerError("busy")
        if wait not in (0, 128):  # Signaled or abandoned by an exited worker.
            raise WorkerError("unavailable")
        try:
            yield
        finally:
            kernel.ReleaseMutex(handle)
    finally:
        kernel.CloseHandle(handle)


def gpu_slot():
    return vision_slot("Local\\CeylonGlobalAIVisionGPU")


def available_ram():
    class Memory(ctypes.Structure):
        _fields_ = [
            ("size", ctypes.c_ulong),
            ("load", ctypes.c_ulong),
            *((f"value_{n}", ctypes.c_uint64) for n in range(7)),
        ]

    counters = Memory()
    counters.size = ctypes.sizeof(counters)
    if not ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(counters)):
        raise WorkerError("unavailable")
    return counters.value_1


def peak_ram():
    class Counters(ctypes.Structure):
        _fields_ = [
            ("size", ctypes.c_ulong),
            ("faults", ctypes.c_ulong),
            ("peak", ctypes.c_size_t),
            ("current", ctypes.c_size_t),
            *((f"value_{n}", ctypes.c_size_t) for n in range(6)),
        ]

    counters = Counters()
    counters.size = ctypes.sizeof(counters)
    process = ctypes.windll.kernel32.GetCurrentProcess
    process.restype = ctypes.c_void_p
    query = ctypes.windll.psapi.GetProcessMemoryInfo
    query.argtypes = (ctypes.c_void_p, ctypes.POINTER(Counters), ctypes.c_ulong)
    if not query(process(), ctypes.byref(counters), counters.size):
        raise WorkerError("unavailable")
    return round(counters.peak / MIB)


def request():
    header = sys.stdin.buffer.readline(HEADER_LIMIT + 1)
    raw = sys.stdin.buffer.read(IMAGE_LIMIT + 1)
    try:
        metadata = json.loads(header)
        if (
            len(header) > HEADER_LIMIT
            or not header.endswith(b"\n")
            or not 12 <= len(raw) <= IMAGE_LIMIT
            or not isinstance(metadata, dict)
            or set(metadata) - {"prompt", "choices", "evaluation_edge"}
            or metadata.get("evaluation_edge", 512) not in (512, 1024)
            or not isinstance(metadata["prompt"], str)
            or not 1 <= len(metadata["prompt"]) <= 1000
            or metadata["choices"]
            != ["?ABCDE", "?ABCDEFGHIJKLMN", "?ABCDEFGHIJKLMN", "?ABCDEF"]
        ):
            raise ValueError()
    except (ValueError, TypeError, KeyError):
        raise WorkerError("invalid") from None
    return metadata, raw


def generate(model, processor, data, metadata, torch):
    tokenizer = processor.tokenizer
    alphabet = set("".join(metadata["choices"]) + ",")
    encoded = {
        char: tokenizer.encode(char, add_special_tokens=False) for char in alphabet
    }
    if any(len(tokens) != 1 for tokens in encoded.values()):
        raise WorkerError("unavailable")
    token_ids = {char: tokens[0] for char, tokens in encoded.items()}
    alphabet_by_id = {value: key for key, value in token_ids.items()}
    eos = tokenizer.eos_token_id
    if len(alphabet_by_id) != len(alphabet) or eos is None or eos in alphabet_by_id:
        raise WorkerError("unavailable")
    prefix = data["input_ids"].shape[1]
    unknown = token_ids["?"]

    def allowed_tokens(_batch, sequence):
        step = sequence.shape[0] - prefix
        if step >= 7:
            return [eos]
        if step % 2:
            return [token_ids[","]]
        if step and sequence[prefix].item() == unknown:
            return [unknown]
        tokens = [token_ids[code] for code in metadata["choices"][step // 2]]
        if step == 4:
            primary = sequence[prefix + 2].item()
            return (
                [unknown]
                if primary == unknown
                else [token for token in tokens if token != primary]
            )
        return tokens

    torch.cuda.synchronize()
    started = perf_counter()
    with torch.inference_mode():
        output = model.generate(
            **data,
            do_sample=False,
            num_beams=1,
            max_new_tokens=8,
            eos_token_id=eos,
            prefix_allowed_tokens_fn=allowed_tokens,
        )
    torch.cuda.synchronize()
    elapsed = perf_counter() - started
    tail = output[0, prefix:].tolist()
    complete = len(tail) == 8 and tail[-1] == eos
    codes = "".join(alphabet_by_id.get(token, "") for token in tail[:7])
    return {
        "codes": codes,
        "complete": complete,
        "input_tokens": prefix,
        "output_tokens": len(tail),
        "inference_ms": round(elapsed * 1000),
    }


def infer(path: Path, metadata, raw):
    edge = metadata.get("evaluation_edge", 512)
    host_min = RAM_MIN if edge == 512 else 4096 * MIB
    load_host_min = 2048 * MIB if edge == 512 else 2816 * MIB
    vram_min = VRAM_MIN if edge == 512 else 3584 * MIB
    # Check the host before importing ML libraries or allocating any GPU memory.
    if resource_reading("host_free", available_ram()) < host_min:
        raise WorkerError("resource")
    mark("host_admission")
    if any(version(name) != pinned for name, pinned in PACKAGES.items()):
        raise WorkerError("unavailable")
    # A credential-free Windows environment has no account name for Torch's
    # default cache lookup. Confine any library cache to this isolated venv.
    os.environ["TORCHINDUCTOR_CACHE_DIR"] = str(Path(sys.prefix) / "cgai-torch-cache")

    import torch

    mark("torch_import")
    from PIL import Image
    from transformers import AutoModelForImageTextToText, AutoProcessor

    mark("imports")
    if not torch.cuda.is_available() or torch.version.cuda != "12.6":
        raise WorkerError("unavailable")
    torch.set_num_threads(2)
    try:
        if resource_reading("gpu_free", torch.cuda.mem_get_info()[0]) < vram_min:
            raise WorkerError("resource")
        mark("cuda_admission")
        processor = AutoProcessor.from_pretrained(
            path, local_files_only=True, trust_remote_code=False, use_fast=False
        )
        with Image.open(BytesIO(raw), formats=("WEBP",)) as image:
            if (
                image.format != "WEBP"
                or image.mode != "RGB"
                or not 1 <= min(image.size) <= max(image.size) <= 1024
                or image.n_frames != 1
            ):
                raise WorkerError("invalid")
            image.load()
            messages = [
                {
                    "role": "user",
                    "content": [
                        {"type": "image"},
                        {"type": "text", "text": metadata["prompt"]},
                    ],
                }
            ]
            prompt = processor.apply_chat_template(
                messages, add_generation_prompt=True, tokenize=False
            )
            inputs = processor(
                text=prompt,
                images=[image],
                return_tensors="pt",
                images_kwargs={"size": {"longest_edge": edge}},
            )
        shape = list(inputs["pixel_values"].shape)
        allowed_tiles = (1,) if edge == 512 else (3, 5)
        if (
            len(shape) != 5
            or shape[0] != 1
            or shape[1] not in allowed_tiles
            or shape[2:] != [3, 512, 512]
        ):
            raise WorkerError("invalid")
        mark("processor")
        host_free = resource_reading("load_host_free", available_ram())
        gpu_free = resource_reading("load_gpu_free", torch.cuda.mem_get_info()[0])
        if host_free < load_host_min or gpu_free < vram_min:
            raise WorkerError("resource")
        mark("load_admission")
        torch.cuda.reset_peak_memory_stats()
        start = perf_counter()
        model = AutoModelForImageTextToText.from_pretrained(
            path,
            local_files_only=True,
            trust_remote_code=False,
            use_safetensors=True,
            dtype=torch.float16,
            attn_implementation="sdpa",
        ).eval()
        mark("model_init")
        model.to("cuda:0")
        torch.cuda.synchronize()
        mark("model_transfer")
        load_ms = round((perf_counter() - start) * 1000)
        inputs = {
            key: value.to(
                device="cuda:0",
                dtype=torch.float16 if value.is_floating_point() else value.dtype,
            )
            for key, value in inputs.items()
        }
        torch.cuda.synchronize()
        mark("input_transfer")
        output = generate(model, processor, inputs, metadata, torch)
        mark("generation")
        return output | {
            "tiles": shape[1],
            "pixel_shape": shape,
            "load_ms": load_ms,
            "peak_host_mib": peak_ram(),
            "peak_gpu_allocated_mib": round(torch.cuda.max_memory_allocated() / MIB),
            "peak_gpu_reserved_mib": round(torch.cuda.max_memory_reserved() / MIB),
        }
    except torch.cuda.OutOfMemoryError:
        raise WorkerError("oom") from None


def main():
    if len(sys.argv) != 2:
        return
    try:
        mark("started")
        sys.addaudithook(deny_network)
        with redirect_stdout(sys.stderr), gpu_slot():
            metadata, image = request()
            mark("request_in")
            result = infer(Path(sys.argv[1]), metadata, image)
    except WorkerError as error:
        result = {"error": error.code}
    except Exception:
        result = {"error": "unavailable"}
    response = json.dumps(result, separators=(",", ":"))
    mark("serialized")
    print(response, flush=True)
    mark("response_out")


if __name__ == "__main__":
    main()
