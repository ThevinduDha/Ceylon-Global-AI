"""Deterministic knowledge inputs, token-bounded segments and typed retrieval."""

import re
from dataclasses import dataclass
from typing import Annotated, Literal, Protocol
from uuid import UUID

from pydantic import BaseModel, Field, StringConstraints

from app.modules.embedding_model import Encoder, validate_vector
from app.modules.evidence_etl import sha
from app.modules.ingestion import IngestionError

BATCH_SIZE = 2
MAX_K = 20
Language = Literal["en", "si", "ta"]


class SearchQuery(BaseModel):
    text: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)
    ]
    language: Language | None = None
    top_k: int = Field(default=5, ge=1, le=MAX_K, strict=True)
    jurisdiction: Literal["EU"] | None = None


class SearchHit(BaseModel):
    chunk_id: UUID
    version_id: UUID
    document_id: UUID
    edition: str
    title: str
    passage: str
    section: str | None
    page_number: int | None
    source_url: str
    language: str
    jurisdiction: str
    issuing_authority: str
    attribution: str
    license_url: str
    permission_revision: str
    model_revision: str
    input_version: str
    input_sha256: str
    segment: int
    cosine_similarity: float = Field(ge=-1, le=1, allow_inf_nan=False)


@dataclass(frozen=True)
class Passage:
    chunk_id: UUID
    version_id: UUID
    title: str
    locator: str
    text: str
    chunk_sha256: str


@dataclass(frozen=True)
class Segment:
    passage: Passage
    ordinal: int
    start: int
    end: int
    model_input: str
    token_count: int

    @property
    def input_sha256(self) -> str:
        return sha(self.model_input.encode("utf-8"))


def passage_input(passage: Passage, prefix: str, start: int, end: int) -> str:
    return f"{prefix}{passage.title}\n{passage.locator}\n{passage.text[start:end]}"


def segment_passage(passage: Passage, encoder: Encoder) -> tuple[int, list[Segment]]:
    if (
        not passage.text.strip()
        or sha(passage.text.encode("utf-8")) != passage.chunk_sha256
    ):
        raise IngestionError("validation", "Authoritative chunk content hash mismatch.")
    prefix = encoder.profile.passage_prefix
    limit = encoder.profile.max_tokens
    original_size = encoder.token_count(
        passage_input(passage, prefix, 0, len(passage.text))
    )
    result: list[Segment] = []
    # Prefer paragraphs, sentences, then word boundaries. The last fallback
    # preserves every character even for a long unbroken string.
    separators = (r"\n\s*\n", r"(?<=[.!?。！？])\s+", r"\s+")

    def split(start: int, end: int) -> None:
        model_input = passage_input(passage, prefix, start, end)
        tokens = encoder.token_count(model_input)
        if tokens <= limit:
            result.append(
                Segment(passage, len(result), start, end, model_input, tokens)
            )
            return
        if end - start <= 1:
            raise IngestionError(
                "validation", "Embedding context exceeds the model token limit."
            )
        middle = (start + end) // 2
        cut = middle
        for pattern in separators:
            positions = (
                start + match.end()
                for match in re.finditer(pattern, passage.text[start:end])
            )
            candidate = min(
                (position for position in positions if start < position < end),
                key=lambda position: abs(position - middle),
                default=None,
            )
            if candidate is not None and abs(candidate - middle) <= (end - start) // 4:
                cut = candidate
                break
        split(start, cut)
        split(cut, end)

    split(0, len(passage.text))
    return original_size, result


class QueryTokenLimit(IngestionError):
    pass


def query_vector(query: SearchQuery, encoder: Encoder) -> list[float]:
    model_input = encoder.profile.query_prefix + query.text
    if encoder.token_count(model_input) > encoder.profile.max_tokens:
        raise QueryTokenLimit("validation", "The query exceeds the model token limit.")
    vectors = encoder.encode([model_input])
    if len(vectors) != 1:
        raise IngestionError(
            "validation", "The encoder returned the wrong query count."
        )
    validate_vector(vectors[0], encoder.profile.dimension)
    return vectors[0]


class SearchRepository(Protocol):
    def rank(
        self, query: SearchQuery, vector: list[float], encoder: Encoder
    ) -> list[SearchHit]: ...


@dataclass
class KnowledgeSearch:
    encoder: Encoder
    repository: SearchRepository

    def search(self, query: SearchQuery) -> list[SearchHit]:
        return self.repository.rank(
            query, query_vector(query, self.encoder), self.encoder
        )
