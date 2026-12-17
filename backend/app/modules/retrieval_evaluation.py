"""Small, grouped retrieval evaluation against passage-level citation judgments."""

import ctypes
import math
import re
import sys
import unicodedata
from collections import Counter
from collections.abc import Callable
from statistics import mean, median
from time import perf_counter
from typing import Literal

from pydantic import BaseModel, model_validator

from app.modules.ingestion import IngestionError
from app.modules.knowledge_embeddings import Language

Split = Literal["development", "held-out"]
Ranked = list[tuple[str, float]]


class Need(BaseModel):
    id: str
    split: Split
    queries: dict[Language, str]
    relevant: list[str]
    out_of_corpus: bool = False

    @model_validator(mode="after")
    def check_labels(self):
        if (
            not re.fullmatch(r"[a-z0-9-]{1,60}", self.id)
            or set(self.queries) != {"en", "si", "ta"}
            or any(not text.strip() for text in self.queries.values())
            or len(set(self.relevant)) != len(self.relevant)
            or any(not locator.strip() for locator in self.relevant)
            or self.out_of_corpus == bool(self.relevant)
        ):
            raise ValueError(
                "Each need needs three translations and an explicit relevance judgment."
            )
        return self


class Evaluation(BaseModel):
    corpus: Literal["fictional", "eur-lex"]
    translation_review: Literal["draft-not-native-reviewed"]
    needs: list[Need]

    @model_validator(mode="after")
    def check_groups(self):
        if len({need.id for need in self.needs}) != len(self.needs) or {
            need.split for need in self.needs
        } != {"development", "held-out"}:
            raise ValueError(
                "Information needs must be unique and grouped in both splits."
            )
        return self


def tokenize(text: str) -> set[str]:
    text = unicodedata.normalize("NFKC", text).casefold()
    return set(
        "".join(
            char if unicodedata.category(char)[0] in "LMN" else " " for char in text
        ).split()
    )


class LexicalIndex:
    """Exact Unicode term baseline with inverse document frequency weighting."""

    def __init__(self, passages: list[tuple[str, str]]):
        self.passages = [(locator, tokenize(text)) for locator, text in passages]
        frequencies = Counter(term for _, terms in self.passages for term in terms)
        self.weights = {
            term: math.log1p((len(passages) - count + 0.5) / (count + 0.5))
            for term, count in frequencies.items()
        }

    def rank(self, query: str, *, limit: int | None = 5) -> Ranked:
        terms = tokenize(query)
        scores = [
            (locator, sum(self.weights[term] for term in sorted(terms & passage)))
            for locator, passage in self.passages
        ]
        return sorted(
            (row for row in scores if row[1] > 0), key=lambda row: (-row[1], row[0])
        )[:limit]


def metrics(ranked: Ranked, relevant: set[str]) -> dict[str, float]:
    if not relevant:
        raise IngestionError(
            "validation", "Answerable retrieval metrics require relevance judgments."
        )
    locators = [locator for locator, _ in ranked[:5]]
    result = {
        f"recall@{k}": len(set(locators[:k]) & relevant) / len(relevant)
        for k in (1, 3, 5)
    }
    result["mrr@5"] = next(
        (
            1 / rank
            for rank, locator in enumerate(locators, start=1)
            if locator in relevant
        ),
        0.0,
    )
    return result


def timings(samples: list[float]) -> dict[str, float]:
    ordered = sorted(samples)
    return {
        "p50": round(median(ordered), 3),
        "p95": round(ordered[math.ceil(len(ordered) * 0.95) - 1], 3),
    }


def evaluate(
    dataset: Evaluation,
    split: Split,
    available: set[str],
    semantic: Callable[[str, Language], tuple[Ranked, float, float]],
    lexical: LexicalIndex,
) -> dict:
    selected = [need for need in dataset.needs if need.split == split]
    if any(set(need.relevant) - available for need in selected):
        raise IngestionError(
            "validation", "Relevance judgments refer to missing corpus locators."
        )
    reports = []
    for need in selected:
        for language, query in need.queries.items():
            ranked, inference, retrieval = semantic(query, language)
            started = perf_counter()
            words = lexical.rank(query)
            reports.append(
                {
                    "id": need.id,
                    "language": language,
                    "out_of_corpus": need.out_of_corpus,
                    "semantic": ranked,
                    "lexical": words,
                    "inference_ms": inference,
                    "retrieval_ms": retrieval,
                    "lexical_ms": (perf_counter() - started) * 1000,
                    "relevant": set(need.relevant),
                }
            )

    def aggregate(rows: list[dict]) -> dict:
        answerable = [row for row in rows if not row["out_of_corpus"]]
        report = {
            "queries": len(rows),
            "answerable": len(answerable),
            "out_of_corpus": len(rows) - len(answerable),
            **{
                key: timings([row[key] for row in rows])
                for key in ("inference_ms", "retrieval_ms", "lexical_ms")
            },
        }
        for method in ("semantic", "lexical"):
            scores = [metrics(row[method], row["relevant"]) for row in answerable]
            report[method] = (
                {
                    key: round(mean(score[key] for score in scores), 4)
                    for key in scores[0]
                }
                if scores
                else {}
            )
            report[f"{method}_hits"] = {
                f"hit@{k}": sum(
                    bool({locator for locator, _ in row[method][:k]} & row["relevant"])
                    for row in answerable
                )
                for k in (1, 3, 5)
            }
        return report

    return {
        "corpus": dataset.corpus,
        "split": split,
        "information_needs": len(selected),
        "translation_review": dataset.translation_review,
        "overall": aggregate(reports),
        "by_language": {
            language: aggregate([row for row in reports if row["language"] == language])
            for language in ("en", "si", "ta")
        },
        "out_of_corpus_ranks": [
            {key: row[key] for key in ("id", "language", "semantic", "lexical")}
            for row in reports
            if row["out_of_corpus"]
        ],
        "answerable_top_scores": [
            {
                "id": row["id"],
                "language": row["language"],
                "top_similarity": row["semantic"][0][1] if row["semantic"] else None,
                "top_relevant": bool(
                    row["semantic"] and row["semantic"][0][0] in row["relevant"]
                ),
            }
            for row in reports
            if not row["out_of_corpus"]
        ],
    }


def peak_rss_mib() -> float:
    if sys.platform == "win32":

        class Counters(ctypes.Structure):
            _fields_ = [
                ("size", ctypes.c_ulong),
                ("faults", ctypes.c_ulong),
                ("peak_working_set", ctypes.c_size_t),
                ("working_set", ctypes.c_size_t),
                *((f"counter_{index}", ctypes.c_size_t) for index in range(6)),
            ]

        process = ctypes.windll.kernel32.GetCurrentProcess
        process.restype = ctypes.c_void_p
        counters = Counters()
        counters.size = ctypes.sizeof(counters)
        query = ctypes.windll.psapi.GetProcessMemoryInfo
        query.argtypes = [ctypes.c_void_p, ctypes.POINTER(Counters), ctypes.c_ulong]
        if not query(process(), ctypes.byref(counters), counters.size):
            raise OSError("Unable to read process memory counters.")
        return round(counters.peak_working_set / 1024**2, 1)

    import resource

    peak_rss = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    return round(peak_rss / (1024**2 if sys.platform == "darwin" else 1024), 1)
