"""One offline request for the development OpenCLIP profile."""
# ruff: noqa: BLE001

import json
import os
import sys
from contextlib import redirect_stdout
from importlib.metadata import version
from pathlib import Path
from runpy import run_path

SCRIPTS = Path(__file__).resolve().parent
PROTOCOL = run_path(str(SCRIPTS / "product_clip_protocol.py"))
SIDE = 224
DIMENSION = PROTOCOL["DIMENSION"]
INPUT_BYTES = SIDE * SIDE * 3
MEAN = (0.48145466, 0.4578275, 0.40821073)
STD = (0.26862954, 0.26130258, 0.27577711)
QUALIFICATION_PACKAGES = {
    "torch": "2.13.0+cu126",
    "transformers": "5.10.1",
    "huggingface-hub": "1.5.0",
    "tokenizers": "0.22.2",
    "safetensors": "0.8.0",
    "numpy": "2.3.5",
    "pillow": "13.0.0",
}


def projected(encoder, *args, candidate: bool, **kwargs):
    if candidate:
        return encoder(*args, return_dict=True, **kwargs).pooler_output
    return encoder(*args, **kwargs)


def infer(
    path: Path,
    raw: bytes,
    shared: dict,
    text: str | None = None,
    *,
    option: str | None = None,
) -> dict:
    mark = shared["mark"]
    measure = shared["resource_reading"]
    error = shared["WorkerError"]
    if measure("host_free", shared["available_ram"]()) < shared["RAM_MIN"]:
        raise error("resource")
    mark("host_admission")
    cpu = option == PROTOCOL["CPU_OPTION"]
    candidate = option is not None
    pins = QUALIFICATION_PACKAGES if candidate else shared["PACKAGES"]
    if cpu:
        pins = pins | {"torch": "2.13.0+cpu"}
    if any(version(name) != pin for name, pin in pins.items()):
        raise error("unavailable")
    os.environ["TORCHINDUCTOR_CACHE_DIR"] = str(Path(sys.prefix) / "cgai-torch-cache")

    import torch

    mark("torch_import")
    from transformers import CLIPModel

    mark("model_import")
    if candidate:
        from transformers import CLIPTokenizer as Tokenizer
    else:
        from transformers import CLIPTokenizerFast as Tokenizer

    mark("tokenizer_import")
    mark("imports")
    torch.set_num_threads(2)
    device = "cpu" if cpu else "cuda:0"
    if cpu:
        if torch.version.cuda is not None:
            raise error("unavailable")
    else:
        if torch.version.cuda != "12.6" or not torch.cuda.is_available():
            raise error("unavailable")
        if measure("load_gpu_free", torch.cuda.mem_get_info()[0]) < shared["VRAM_MIN"]:
            raise error("resource")
    host = measure("load_host_free", shared["available_ram"]())
    if host < 2048 * shared["MIB"]:
        raise error("resource")
    mark("load_admission")
    labels = run_path(str(SCRIPTS / "product_clip_labels.py"))
    groups = labels["CATEGORIES"] | labels["PATTERNS"]
    texts = (
        [text]
        if text is not None
        else [
            labels["TEMPLATE"].format(phrase)
            for group in groups.values()
            for phrase in group
        ]
    )
    try:
        mark("model_load_start")
        model, loading = CLIPModel.from_pretrained(
            path,
            local_files_only=True,
            trust_remote_code=False,
            use_safetensors=True,
            dtype=torch.float32,
            attn_implementation="sdpa",
            output_loading_info=True,
        )
        mark("model_loaded")
        if (
            any(loading.values())
            or model.config.projection_dim != DIMENSION
            or model.config.vision_config.image_size != SIDE
        ):
            raise error("unavailable")
        tokenizer = Tokenizer.from_pretrained(path, local_files_only=True)
        mark("model_init")
        model.eval().to(device)
        if not cpu:
            torch.cuda.synchronize()
        mark("model_transfer")
        chw = (
            torch.frombuffer(bytearray(raw), dtype=torch.uint8)
            .reshape(SIDE, SIDE, 3)
            .permute(2, 0, 1)
        )
        mean = torch.tensor(MEAN).view(3, 1, 1)
        std = torch.tensor(STD).view(3, 1, 1)
        image = ((chw.float() / 255 - mean) / std).unsqueeze(0).contiguous().to(device)
        mark("image_preprocessed")
        inputs = tokenizer(
            texts, padding=True, truncation=False, return_tensors="pt"
        ).to(device)
        tokens = inputs["input_ids"].shape[1]
        if not 1 <= tokens <= 77:
            raise error("invalid")
        mark("processor")
        with torch.inference_mode():
            image_vector = projected(
                model.get_image_features, image, candidate=candidate
            )
            if text is not None:
                torch.cuda.synchronize()
            if cpu or text is not None:
                mark("image_encoding")
            text_vectors = projected(
                model.get_text_features, candidate=candidate, **inputs
            )
            if text is not None:
                torch.cuda.synchronize()
            if cpu or text is not None:
                mark("text_encoding")
            if image_vector.shape != (1, DIMENSION) or text_vectors.shape != (
                len(texts),
                DIMENSION,
            ):
                raise error("invalid")
            normalize = torch.nn.functional.normalize
            image_vector = normalize(image_vector)
            text_vectors = normalize(text_vectors)
            vectors = torch.cat((image_vector, text_vectors))
            if not torch.isfinite(vectors).all() or not torch.allclose(
                vectors.norm(dim=-1),
                torch.ones(len(vectors), device=device),
                atol=1e-5,
                rtol=0,
            ):
                raise error("invalid")
            if text is not None:
                measure("peak_host", shared["peak_ram"]() * shared["MIB"])
                measure("peak_gpu_allocated", torch.cuda.max_memory_allocated())
                measure("peak_gpu_reserved", torch.cuda.max_memory_reserved())
                pair = {
                    "profile_id": PROTOCOL["PAIR_PROFILE"],
                    "visual": image_vector[0].tolist(),
                    "text": text_vectors[0].tolist(),
                }
                if candidate:
                    pair["qualification_runtime"] = PROTOCOL["QUALIFICATION_RUNTIME"]
                return pair
            prototypes = torch.stack(
                [
                    normalize(group.mean(dim=0), dim=0)
                    for group in text_vectors.split(
                        [len(group) for group in groups.values()]
                    )
                ]
            )
            scores = (image_vector @ prototypes.T)[0].clamp(-1, 1).tolist()
        mark("encoding")
        if candidate:
            measure("peak_host", shared["peak_ram"]() * shared["MIB"])
        if option == PROTOCOL["QUALIFICATION_OPTION"]:
            measure("peak_gpu_allocated", torch.cuda.max_memory_allocated())
            measure("peak_gpu_reserved", torch.cuda.max_memory_reserved())
        result = {
            "prompt_version": labels["VERSION"],
            "dimension": DIMENSION,
            "text_count": len(texts),
            "scores": dict(zip(groups, scores, strict=True)),
        }
        if cpu:
            result["runtime"] = PROTOCOL["CPU_RUNTIME"]
        return result
    except torch.cuda.OutOfMemoryError:
        raise error("oom") from None


def main():
    args = sys.argv[1:]
    option = (
        args.pop()
        if args
        and args[-1] in {PROTOCOL["CPU_OPTION"], PROTOCOL["QUALIFICATION_OPTION"]}
        else None
    )
    cpu = option == PROTOCOL["CPU_OPTION"]
    pair = len(args) == 2 and args[1] == PROTOCOL["PAIR_OPERATION"]
    if len(args) != 1 and (not pair or cpu):
        return
    shared = run_path(str(SCRIPTS / "local_vision_worker.py"))
    mark = shared["mark"]
    error = shared["WorkerError"]
    try:
        mark("started")
        sys.addaudithook(shared["deny_network"])
        slot = (
            shared["vision_slot"]("Local\\CeylonGlobalAIVisionCPU")
            if cpu
            else shared["gpu_slot"]()
        )
        with redirect_stdout(sys.stderr), slot:
            limit = PROTOCOL["TEXT_LIMIT"] if pair else 0
            raw = sys.stdin.buffer.read(INPUT_BYTES + limit + 1)
            if not INPUT_BYTES + int(pair) <= len(raw) <= INPUT_BYTES + limit:
                raise error("invalid")
            text = raw[INPUT_BYTES:].decode("utf-8") if pair else None
            mark("request_in")
            result = infer(
                Path(args[0]), raw[:INPUT_BYTES], shared, text, option=option
            )
    except error as exc:
        result = {"error": exc.code}
    except Exception:
        result = {"error": "unavailable"}
    mark("response_built")
    payload = json.dumps(result, separators=(",", ":"))
    mark("serialized")
    print(payload, flush=True)
    mark("response_out")


if __name__ == "__main__":
    main()
