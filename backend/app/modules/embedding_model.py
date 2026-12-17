"""Pinned, offline CPU inference for the reviewed dense embedding candidates."""

import hashlib
import math
import os
from collections.abc import Sequence
from dataclasses import dataclass
from importlib.metadata import version
from pathlib import Path
from typing import Protocol

from app.modules.ingestion import ROOT, IngestionError

INPUT_VERSION = "title-locator-span-v1"
NORM_TOLERANCE = 1e-4
REPLAY_TOLERANCE = 1e-5
MODEL_FILES = (
    "config.json",
    "tokenizer.json",
    "tokenizer_config.json",
    "model.safetensors",
)
E5_SMALL_METADATA = {
    "config.json": (
        655,
        "69137736cab8b8903a07fe8afaafdda25aac55415a12a55d1bffa9f581abf959",
    ),
    "tokenizer.json": (
        17082730,
        "0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39",
    ),
    "tokenizer_config.json": (
        443,
        "a1d6bc8734a6f635dc158508bef000f8e2e5a759c7d92f984b2c86e5ff53425b",
    ),
}


@dataclass(frozen=True)
class ModelProfile:
    repository: str
    revision: str
    license: str
    dimension: int
    max_tokens: int
    weight_bytes: int
    weight_sha256: str | None
    query_prefix: str = ""
    passage_prefix: str = ""
    pooling: str = "attention-mask-mean"
    normalization: str = "l2"


MODELS = {
    "e5-small": ModelProfile(
        "intfloat/multilingual-e5-small",
        "614241f622f53c4eeff9890bdc4f31cfecc418b3",
        "MIT",
        384,
        512,
        470641600,
        "1a55775f53449dac10a2bcbc312469fac40b96d53198c407081a831f81c98477",
        "query: ",
        "passage: ",
    ),
    "e5-base": ModelProfile(
        "intfloat/multilingual-e5-base",
        "d128750597153bb5987e10b1c3493a34e5a4502a",
        "MIT",
        768,
        512,
        1112201288,
        "a18a44fad1d0b46ded15928144138cff1135d5cc8233bdd90be5f18822de09a7",
        "query: ",
        "passage: ",
    ),
    "minilm": ModelProfile(
        "sentence-transformers/all-MiniLM-L6-v2",
        "1110a243fdf4706b3f48f1d95db1a4f5529b4d41",
        "Apache-2.0",
        384,
        256,
        90868376,
        "53aa51172d142c89d9012cce15ae4d6cc0ca6895895114379cacb4fab128d9db",
    ),
    "bge-m3": ModelProfile(
        "BAAI/bge-m3",
        "5617a9f61b028005a4858fdac845db406aefb181",
        "MIT",
        1024,
        8192,
        2271145830,
        None,
        pooling="cls",
    ),
}


class Encoder(Protocol):
    profile: ModelProfile

    def token_count(self, text: str) -> int: ...
    def encode(self, texts: Sequence[str]) -> list[list[float]]: ...
    def runtime(self) -> dict[str, str]: ...


def validate_vector(values: Sequence[float], dimension: int) -> None:
    if len(values) != dimension or any(
        type(value) not in (float, int)
        or abs(value) > 1 + NORM_TOLERANCE
        or not math.isfinite(value)
        for value in values
    ):
        raise IngestionError("validation", "Invalid embedding dimension or value.")
    norm = math.hypot(*values)
    if abs(norm - 1) > NORM_TOLERANCE:
        raise IngestionError("validation", "Embedding must be a nonzero unit vector.")


def cached_model(profile: ModelProfile, *, download: bool = False) -> Path:
    if profile not in MODELS.values() or profile.weight_sha256 is None:
        raise IngestionError("validation", "Model has no reviewed safetensors bundle.")

    from huggingface_hub import snapshot_download

    # Set a fixed cache root and reject configuration that puts it in the checkout.
    cache = (Path.home() / ".cache" / "cgai-embeddings").resolve()
    if cache.is_relative_to(ROOT):
        raise IngestionError("storage", "Embedding model cache must be outside Git.")
    path = Path(
        snapshot_download(
            profile.repository,
            revision=profile.revision,
            cache_dir=cache,
            endpoint="https://huggingface.co",
            token=False,
            allow_patterns=MODEL_FILES,
            local_files_only=not download,
            max_workers=2,
        )
    )
    if not all((path / name).is_file() for name in MODEL_FILES):
        raise IngestionError("storage", "The pinned model snapshot is incomplete.")
    artifacts = {"model.safetensors": (profile.weight_bytes, profile.weight_sha256)}
    if profile == MODELS["e5-small"]:
        if {member.name for member in path.iterdir()} != set(MODEL_FILES):
            raise IngestionError(
                "storage", "The pinned embedding snapshot has unexpected files."
            )
        artifacts.update(E5_SMALL_METADATA)
    for name, (length, expected) in artifacts.items():
        member = path / name
        integrity_error = "A pinned embedding artifact failed integrity verification."
        if member.stat().st_size != length:
            raise IngestionError("storage", integrity_error)
        digest = hashlib.sha256()
        with member.open("rb") as stream:
            for block in iter(lambda: stream.read(1024 * 1024), b""):
                digest.update(block)
        if digest.hexdigest() != expected:
            raise IngestionError("storage", integrity_error)
    return path


class CpuEncoder:
    def __init__(self, profile: ModelProfile):
        # Import only for explicit CLI inference. FastAPI and ordinary CI stay light.
        os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")
        import torch
        from transformers import AutoModel, AutoTokenizer

        path = cached_model(profile)
        torch.set_num_threads(2)
        self.profile = profile
        self.torch = torch
        self.tokenizer = AutoTokenizer.from_pretrained(
            path, local_files_only=True, trust_remote_code=False, use_fast=True
        )
        self.model = (
            AutoModel.from_pretrained(
                path,
                local_files_only=True,
                trust_remote_code=False,
                use_safetensors=True,
            )
            .to("cpu")
            .eval()
        )
        if (
            self.model.config.hidden_size != profile.dimension
            or self.model.config.max_position_embeddings < profile.max_tokens
            or self.tokenizer.model_max_length < profile.max_tokens
            or not self.tokenizer.is_fast
        ):
            raise IngestionError(
                "validation", "Model configuration differs from the pinned profile."
            )

    def token_count(self, text: str) -> int:
        return len(self.tokenizer(text, truncation=False, verbose=False)["input_ids"])

    def encode(self, texts: Sequence[str]) -> list[list[float]]:
        if not 1 <= len(texts) <= 4 or any(
            self.token_count(text) > self.profile.max_tokens for text in texts
        ):
            raise IngestionError(
                "validation", "Embedding batch exceeds its token or item limit."
            )
        batch = self.tokenizer(
            list(texts), padding=True, truncation=False, return_tensors="pt"
        )
        with self.torch.inference_mode():
            hidden = self.model(**batch).last_hidden_state
            mask = batch["attention_mask"].unsqueeze(-1)
            mean = (hidden * mask).sum(dim=1) / mask.sum(dim=1)
            vectors = self.torch.nn.functional.normalize(mean, p=2, dim=1).tolist()
        for vector in vectors:
            validate_vector(vector, self.profile.dimension)
        return vectors

    def runtime(self) -> dict[str, str]:
        return {"device": "cpu"} | {
            name: version(name)
            for name in (
                "torch",
                "transformers",
                "tokenizers",
                "safetensors",
                "huggingface-hub",
                "numpy",
            )
        }
