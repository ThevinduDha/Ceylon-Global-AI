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
SIDE = 224
DIMENSION = 512
INPUT_BYTES = SIDE * SIDE * 3
MEAN = (0.48145466, 0.4578275, 0.40821073)
STD = (0.26862954, 0.26130258, 0.27577711)


def infer(path: Path, raw: bytes, shared: dict) -> dict:
    mark = shared["mark"]
    measure = shared["resource_reading"]
    error = shared["WorkerError"]
    if measure("host_free", shared["available_ram"]()) < shared["RAM_MIN"]:
        raise error("resource")
    mark("host_admission")
    if any(version(name) != pin for name, pin in shared["PACKAGES"].items()):
        raise error("unavailable")
    os.environ["TORCHINDUCTOR_CACHE_DIR"] = str(Path(sys.prefix) / "cgai-torch-cache")

    import torch

    mark("torch_import")
    from transformers import CLIPModel, CLIPTokenizerFast

    mark("imports")
    if torch.version.cuda != "12.6" or not torch.cuda.is_available():
        raise error("unavailable")
    torch.set_num_threads(2)
    gpu = measure("load_gpu_free", torch.cuda.mem_get_info()[0])
    host = measure("load_host_free", shared["available_ram"]())
    if gpu < shared["VRAM_MIN"] or host < 2048 * shared["MIB"]:
        raise error("resource")
    mark("load_admission")
    labels = run_path(str(SCRIPTS / "product_clip_labels.py"))
    groups = labels["CATEGORIES"] | labels["PATTERNS"]
    texts = [
        labels["TEMPLATE"].format(phrase)
        for group in groups.values()
        for phrase in group
    ]
    try:
        model, loading = CLIPModel.from_pretrained(
            path,
            local_files_only=True,
            trust_remote_code=False,
            use_safetensors=True,
            dtype=torch.float32,
            attn_implementation="sdpa",
            output_loading_info=True,
        )
        if (
            any(loading.values())
            or model.config.projection_dim != DIMENSION
            or model.config.vision_config.image_size != SIDE
        ):
            raise error("unavailable")
        tokenizer = CLIPTokenizerFast.from_pretrained(path, local_files_only=True)
        mark("model_init")
        model.eval().to("cuda:0")
        torch.cuda.synchronize()
        mark("model_transfer")
        chw = (
            torch.frombuffer(bytearray(raw), dtype=torch.uint8)
            .reshape(SIDE, SIDE, 3)
            .permute(2, 0, 1)
        )
        mean = torch.tensor(MEAN).view(3, 1, 1)
        std = torch.tensor(STD).view(3, 1, 1)
        image = (
            ((chw.float() / 255 - mean) / std).unsqueeze(0).contiguous().to("cuda:0")
        )
        inputs = tokenizer(texts, padding=True, return_tensors="pt").to("cuda:0")
        tokens = inputs["input_ids"].shape[1]
        if not 1 <= tokens <= 77:
            raise error("unavailable")
        mark("processor")
        with torch.inference_mode():
            image_vector = model.get_image_features(image)
            text_vectors = model.get_text_features(**inputs)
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
                torch.ones(len(vectors), device="cuda:0"),
                atol=1e-5,
                rtol=0,
            ):
                raise error("invalid")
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
        return {
            "prompt_version": labels["VERSION"],
            "dimension": DIMENSION,
            "text_count": len(texts),
            "scores": dict(zip(groups, scores, strict=True)),
        }
    except torch.cuda.OutOfMemoryError:
        raise error("oom") from None


def main():
    if len(sys.argv) != 2:
        return
    shared = run_path(str(SCRIPTS / "local_vision_worker.py"))
    mark = shared["mark"]
    error = shared["WorkerError"]
    try:
        mark("started")
        sys.addaudithook(shared["deny_network"])
        with redirect_stdout(sys.stderr), shared["gpu_slot"]():
            raw = sys.stdin.buffer.read(INPUT_BYTES + 1)
            if len(raw) != INPUT_BYTES:
                raise error("invalid")
            mark("request_in")
            result = infer(Path(sys.argv[1]), raw, shared)
    except error as exc:
        result = {"error": exc.code}
    except Exception:
        result = {"error": "unavailable"}
    mark("serialized")
    print(json.dumps(result, separators=(",", ":")), flush=True)
    mark("response_out")


if __name__ == "__main__":
    main()
