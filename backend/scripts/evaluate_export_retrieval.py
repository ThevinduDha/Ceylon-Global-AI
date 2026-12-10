"""Evaluate the local restricted-reader retrieval pilot without printing questions or passages."""

import argparse
import json
import sys
from collections import Counter
from contextlib import closing
from dataclasses import asdict
from statistics import mean
from time import perf_counter

import psycopg

from app.modules.embedding_store import connect_reader
from app.modules.evidence_etl import sha
from app.modules.export_embedding_worker import CpuRetrievalWorker
from app.modules.export_query import TERMINOLOGY_VERSION, ExportQuery
from app.modules.export_retrieval import (
    CHANNEL_LIMIT,
    MODEL,
    RRF_K,
    STRATEGY_VERSION,
    ExportRetriever,
    RetrievalStore,
    not_cancelled,
)
from app.modules.ingestion import ROOT, IngestionError
from app.modules.retrieval_evaluation import Evaluation, LexicalIndex, metrics, timings

FIXTURE = "backend/tests/fixtures/eur_lex_retrieval_judgments.json"
FIXTURE_SHA = "4198a12e7c9fe71eb6a3f6dfaa40d649ebbd7d08c2ff38f7c753a8d218f309c7"
IMPLEMENTATION = (
    "backend/app/modules/embedding_model.py",
    "backend/app/modules/embedding_store.py",
    "backend/app/modules/export_embedding_worker.py",
    "backend/app/modules/export_query.py",
    "backend/app/modules/export_retrieval.py",
    "backend/app/modules/knowledge_catalog.py",
    "backend/app/modules/knowledge_embeddings.py",
    "backend/app/modules/retrieval_evaluation.py",
    "backend/scripts/evaluate_export_retrieval.py",
)
VARIANTS = ("semantic", "historical_lexical", "expanded_lexical", "hybrid")


def file_digest(path: str) -> str:
    return sha((ROOT / path).read_bytes().replace(b"\r\n", b"\n"))


def freeze() -> str:
    manifest = "\n".join(f"{path}:{file_digest(path)}" for path in IMPLEMENTATION)
    return sha(f"{manifest}\n{FIXTURE_SHA}".encode())


def scores(result, baseline):
    candidates = result.candidates
    semantic = sorted(
        (candidate for candidate in candidates if candidate.semantic is not None),
        key=lambda candidate: candidate.semantic_rank,
    )
    lexical = sorted(
        (candidate for candidate in candidates if candidate.lexical_rank is not None),
        key=lambda candidate: candidate.lexical_rank,
    )
    return {
        "semantic": [
            (c.parent.judgment_key, c.semantic.cosine_similarity) for c in semantic
        ],
        "historical_lexical": baseline.rank(result.query.original),
        "expanded_lexical": [(c.parent.judgment_key, c.lexical_score) for c in lexical],
        "hybrid": [(c.parent.judgment_key, c.fusion_score) for c in candidates],
    }


def aggregate(rows, method):
    answerable = [row for row in rows if not row["out_of_corpus"]]
    records = [metrics(row[method], row["relevant"]) for row in answerable]
    return {
        "answerable": len(answerable),
        "success_at_5": sum(record["mrr@5"] > 0 for record in records),
        **{
            field: round(mean(record[field] for record in records), 6)
            for field in records[0]
        },
    }


def out_of_scope(rows, method):
    scope = [row[method] for row in rows if row["out_of_corpus"]]
    in_scope = [row[method] for row in rows if not row["out_of_corpus"]]

    def locations(rankings):
        return {loc for ranking in rankings for loc, _ in ranking[:5]}

    out_locs, in_locs = locations(scope), locations(in_scope)

    def interval(rankings, top_only=False):
        values = [
            score
            for ranking in rankings
            for _, score in ranking[: 1 if top_only else 5]
        ]
        return [round(min(values), 6), round(max(values), 6)] if values else None

    return {
        "queries": len(scope),
        "candidate_counts": dict(
            sorted(Counter(len(results) for results in scope).items())
        ),
        "top_score_range": interval(scope, top_only=True),
        "top_five_score_range": interval(scope),
        "answerable_top_score_range": interval(in_scope, top_only=True),
        "top_five_unique_locators": len(out_locs),
        "top_five_locators_shared_with_answerable": len(out_locs & in_locs),
    }


def evaluate(store, worker, split):
    if file_digest(FIXTURE) != FIXTURE_SHA:
        raise IngestionError(
            "validation", "Frozen judgments failed integrity verification."
        )
    dataset = Evaluation.model_validate_json((ROOT / FIXTURE).read_bytes())
    with store.connection.transaction():
        store.connection.execute(
            "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY"
        )
        parents = store.parents(perf_counter() + 4, not_cancelled)
    available = {parent.judgment_key for parent in parents.values()}
    baseline = LexicalIndex(
        [
            (
                parent.judgment_key,
                f"{parent.title} {parent.section} {parent.text_content}",
            )
            for parent in sorted(
                parents.values(), key=lambda item: (item.version_id, item.chunk_id)
            )
        ]
    )
    retriever = ExportRetriever(store, worker)
    rows = []
    samples = []
    for need in (need for need in dataset.needs if need.split == split):
        relevant = set(need.relevant)
        if relevant - available:
            raise IngestionError(
                "validation", "Judgments refer to missing authorized locators."
            )
        for language, question in need.queries.items():
            result = retriever.retrieve(
                ExportQuery(question=question, response_language=language)
            )
            if result.mode != "hybrid":
                raise IngestionError(
                    "validation",
                    f"Evaluation retrieval mode {result.mode}: {result.issues}",
                )
            samples.append(asdict(result.timings))
            rows.append(
                {
                    "language": language,
                    "out_of_corpus": need.out_of_corpus,
                    "relevant": relevant,
                    **scores(result, baseline),
                }
            )
    report = {
        "split": split,
        "samples": len(samples),
        "parent_count": len(parents),
        "edition_count": len({parent.version_id for parent in parents.values()}),
        "fixture_sha256": FIXTURE_SHA,
        "implementation_sha256": freeze(),
        "strategy": STRATEGY_VERSION,
        "terminology": TERMINOLOGY_VERSION,
        "settings": {
            "channel_limit": CHANNEL_LIMIT,
            "rrf_k": RRF_K,
            "revision": MODEL.revision,
        },
        "variants": {
            method: {
                language: aggregate(
                    [row for row in rows if row["language"] == language], method
                )
                for language in ("en", "si", "ta")
            }
            | {
                "overall": aggregate(rows, method),
                "out_of_scope": out_of_scope(rows, method),
            }
            for method in VARIANTS
        },
        "warm_ms": {
            field: timings([sample[field] for sample in samples])
            for field in samples[0]
        },
        "cold_worker_ms": round(worker.load_ms, 3),
        "peak_worker_mib": worker.peak_mib,
        "runtime": worker.runtime,
    }
    if split == "development":
        report["mixed_replay"] = mixed_replay(retriever)
    return report


def mixed_replay(retriever):
    question = "EU textile fibre composition තන්තු වර්ග 1007/2011 Article 9?"
    first = retriever.retrieve(ExportQuery(question=question))
    second = retriever.retrieve(ExportQuery(question=f"  {question}  "))
    order = [item.parent.identity for item in first.candidates]
    if (
        first.mode != second.mode
        or first.mode != "hybrid"
        or order != [item.parent.identity for item in second.candidates]
        or len(order) != len(set(order))
        or any(
            a.fusion_score != b.fusion_score
            for a, b in zip(first.candidates, second.candidates, strict=True)
        )
    ):
        raise IngestionError(
            "validation", "Equivalent mixed-language retrieval was inconsistent."
        )
    return {
        "requests": 2,
        "script": first.query.script,
        "response_language": first.query.response_language,
        "unique_parents": len(order),
        "winning_semantic_segments": dict(
            Counter(
                candidate.semantic.segment
                for candidate in first.candidates
                if candidate.semantic
            )
        ),
        "top_locator": first.candidates[0].parent.judgment_key,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("split", choices=("development", "held-out", "digest"))
    parser.add_argument("--freeze", metavar="SHA256")
    args = parser.parse_args()
    if args.split == "digest":
        print(freeze())
        return 0
    if args.split == "held-out" and args.freeze != freeze():
        parser.error(
            "Held-out evaluation requires the matching recorded implementation freeze."
        )
    try:
        with (
            closing(CpuRetrievalWorker()) as worker,
            closing(connect_reader()) as connection,
        ):
            worker.start()
            report = evaluate(RetrievalStore(connection), worker, args.split)
    except IngestionError as error:
        print(f"{error.code}: {error}", file=sys.stderr)
        return 1
    except (OSError, psycopg.Error, ValueError):
        print("Local evaluation could not complete.", file=sys.stderr)
        return 1
    print(json.dumps(report, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
