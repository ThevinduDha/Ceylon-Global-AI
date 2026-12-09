"""Local commands for Step 7.6 authorization, embeddings and retrieval."""

import argparse
import json
import math
import sys
from contextlib import closing
from dataclasses import asdict
from time import perf_counter
from uuid import NAMESPACE_URL, uuid5

import psycopg
from pydantic import ValidationError

from app.modules.embedding_model import INPUT_VERSION, MODELS, CpuEncoder, cached_model
from app.modules.embedding_store import (
    PgSearch,
    authorized_rows,
    connect_reader,
    encode_segments,
    generate,
    load,
    passage,
    permission_status,
    prepare,
    read_artifact,
)
from app.modules.evidence_etl import sha
from app.modules.ingestion import ROOT, IngestionError, LocalRuns
from app.modules.knowledge_embeddings import Language, SearchQuery, query_vector
from app.modules.retrieval_evaluation import (
    Evaluation,
    LexicalIndex,
    evaluate,
    peak_rss_mib,
)

FIXTURES = ROOT / "backend" / "tests" / "fixtures"


def parser() -> argparse.ArgumentParser:
    command = argparse.ArgumentParser(description=__doc__)
    children = command.add_subparsers(dest="command", required=True)
    children.add_parser(
        "models", help="Show pinned model metadata without loading weights."
    )
    children.add_parser("authorization", help="Inspect local source and edition gates.")
    for name, help_text in (
        ("download-model", "Download one reviewed model bundle from Hugging Face."),
        ("tokenize", "Measure authorized corpus token lengths locally."),
        ("generate", "Generate and stage an authorized vector artifact locally."),
        ("inspect", "Verify an authorized vector artifact against its inputs."),
        ("load", "Write one complete authorized artifact transactionally."),
        ("replay", "Verify an artifact matches stored rows without modifying them."),
        ("evaluate", "Measure local ranking of fictional or authorized passages."),
        ("search", "Search eligible embeddings through the restricted local reader."),
    ):
        child = children.add_parser(name, help=help_text)
        child.add_argument("--model", choices=MODELS, default="e5-small")
        if name == "generate":
            child.add_argument("--batch-size", type=int, choices=(1, 2), default=2)
        if name in ("inspect", "load", "replay"):
            child.add_argument("artifact_sha256")
        if name in ("tokenize", "evaluate"):
            child.add_argument(
                "--corpus", choices=("fictional", "eur-lex"), default="fictional"
            )
        if name == "evaluate":
            child.add_argument(
                "--split", choices=("development", "held-out"), default="development"
            )
            child.add_argument("--reference", metavar="ARTIFACT_SHA256")
        if name == "search":
            child.add_argument("query")
            child.add_argument("--language", choices=("en", "si", "ta"))
            child.add_argument("--top-k", type=int, default=5)
            child.add_argument("--jurisdiction", choices=("EU",))
    return command


def fictional() -> tuple[list[dict], Evaluation]:
    data = json.loads((FIXTURES / "fictional_retrieval.json").read_bytes())
    rows = [
        {
            "chunk_id": uuid5(NAMESPACE_URL, f"fictional-retrieval-v1:{key}"),
            "version_id": uuid5(NAMESPACE_URL, "fictional-retrieval-v1"),
            "title": title,
            "section": section,
            "text_content": text,
            "chunk_sha256": sha(text.encode()),
            "locator": key,
        }
        for key, (title, section, text) in data["passages"].items()
    ]
    return rows, Evaluation.model_validate(data["evaluation"])


def verify_reference(hits, query, reference, rows_by_id):
    query_norm = math.hypot(*query)
    best = {}
    spans = {}
    for span in reference:
        chunk_id = span["chunk_id"]
        vector = span["vector"]
        score = math.fsum(a * b for a, b in zip(query, vector, strict=True)) / (
            query_norm * math.hypot(*vector)
        )
        best[chunk_id] = max(score, best.get(chunk_id, -1.0))
        spans[chunk_id, span["segment"]] = span
    expected = sorted(best, key=lambda chunk: (-best[chunk], chunk))[:5]
    if [str(hit.chunk_id) for hit in hits] != expected:
        raise IngestionError(
            "validation", "Database ranking differed from the cosine reference."
        )
    for hit in hits:
        chunk_id = str(hit.chunk_id)
        row = rows_by_id[hit.chunk_id]
        span = spans[chunk_id, hit.segment]
        if (
            abs(hit.cosine_similarity - best[chunk_id]) > 1e-5
            or hit.version_id != row["version_id"]
            or hit.document_id != row["document_id"]
            or hit.edition != row["edition"]
            or hit.source_url != row["edition_url"]
            or hit.section != row["section"]
            or hit.page_number != row["page_number"]
            or hit.permission_revision != row["embedding_permission_revision"]
            or hit.input_sha256 != span["input_sha256"]
            or hit.passage != row["text_content"][span["start_char"] : span["end_char"]]
        ):
            raise IngestionError(
                "validation", "Database score or citation differed from its source."
            )


def run_evaluation(
    args, rows, dataset, encoder, model_load_ms, reader=None, reference=None
):
    rows_by_id = {row["chunk_id"]: row for row in rows}
    locators = {
        row["chunk_id"]: row["locator"]
        if reader is None
        else f"{row['official_id']}:{passage(row).locator}"
        for row in rows
    }
    lexical = LexicalIndex(
        [
            (
                locators[row["chunk_id"]],
                f"{row['title']} {row['section']} {row['text_content']}",
            )
            for row in rows
        ]
    )
    index = []
    if reader is None:
        stats, segments = prepare(rows, encoder)
        index = list(zip(segments, encode_segments(segments, encoder), strict=True))

    def semantic(query: str, language: Language):
        request = SearchQuery(text=query, language=language)
        started = perf_counter()
        vector = query_vector(request, encoder)
        inferred = perf_counter()
        if reader is None:
            best = {}
            for segment, other in index:
                chunk_id = segment.passage.chunk_id
                score = math.fsum(x * y for x, y in zip(vector, other, strict=True))
                best[chunk_id] = max(score, best.get(chunk_id, -1.0))
            ranked = [
                (locators[chunk_id], score)
                for chunk_id, score in sorted(
                    best.items(), key=lambda row: (-row[1], row[0])
                )[:5]
            ]
        else:
            hits = reader.rank(request, vector, encoder)
            if not hits or any(hit.chunk_id not in locators for hit in hits):
                raise IngestionError(
                    "validation",
                    "Retrieval is incomplete or the approved corpus changed.",
                )
            ranked = [(locators[hit.chunk_id], hit.cosine_similarity) for hit in hits]
        retrieved = perf_counter()
        if reference is not None:
            verify_reference(hits, vector, reference, rows_by_id)
        return ranked, (inferred - started) * 1000, (retrieved - inferred) * 1000

    report = evaluate(dataset, args.split, set(locators.values()), semantic, lexical)
    return report | {
        "model": asdict(encoder.profile),
        "runtime": encoder.runtime(),
        "model_load_ms": round(model_load_ms, 3),
        "peak_rss_mib": peak_rss_mib(),
        "settings": {"input_version": INPUT_VERSION, "top_k": 5},
        "reference_queries_verified": report["overall"]["queries"]
        if reference is not None
        else 0,
        **({"fixture_tokens": stats} if reader is None else {}),
    }


def execute(args):
    if args.command == "models":
        return {
            "initial_candidate": "e5-small",
            "input_version": INPUT_VERSION,
            "models": {name: asdict(profile) for name, profile in MODELS.items()},
        }
    if args.command == "authorization":
        with closing(LocalRuns.connect().connection) as connection:
            return permission_status(LocalRuns(connection))
    profile = MODELS[args.model]
    if args.command == "download-model":
        cached_model(profile, download=True)
        return {
            "model": profile.repository,
            "revision": profile.revision,
            "weight_bytes": profile.weight_bytes,
        }
    if args.command == "search":
        query = SearchQuery(
            text=args.query,
            language=args.language,
            top_k=args.top_k,
            jurisdiction=args.jurisdiction,
        )
        with closing(connect_reader()) as connection:
            encoder = CpuEncoder(profile)
            hits = PgSearch(connection).rank(
                query, query_vector(query, encoder), encoder
            )
        return {"hits": [hit.model_dump(mode="json") for hit in hits]}
    if getattr(args, "corpus", None) == "fictional":
        if getattr(args, "reference", None) is not None:
            raise IngestionError(
                "validation", "Choose the official corpus for artifact verification."
            )
        rows, dataset = fictional()
        started = perf_counter()
        encoder = CpuEncoder(profile)
        if args.command == "tokenize":
            return {"corpus": "fictional", **prepare(rows, encoder)[0]}
        return run_evaluation(
            args, rows, dataset, encoder, (perf_counter() - started) * 1000
        )

    runs = LocalRuns.connect()
    with closing(runs.connection):
        rows = authorized_rows(runs)
        started = perf_counter()
        encoder = CpuEncoder(profile)
        load_ms = (perf_counter() - started) * 1000
        if args.command == "tokenize":
            return {"corpus": "eur-lex", **prepare(rows, encoder)[0]}
        if args.command == "generate":
            return generate(runs, encoder, rows, args.batch_size) | {
                "model_load_ms": round(load_ms, 3),
                "total_seconds": round(perf_counter() - started, 3),
                "peak_rss_mib": peak_rss_mib(),
            }
        if args.command == "inspect":
            report = read_artifact(args.artifact_sha256, rows, encoder)
            return {
                "artifact_sha256": args.artifact_sha256,
                **{key: value for key, value in report.items() if key != "vectors"},
            }
        if args.command == "evaluate":
            dataset = Evaluation.model_validate_json(
                (FIXTURES / "eur_lex_retrieval_judgments.json").read_bytes()
            )
            reference = (
                read_artifact(args.reference, rows, encoder)["vectors"]
                if args.reference is not None
                else None
            )
            with closing(connect_reader()) as connection:
                report = run_evaluation(
                    args,
                    rows,
                    dataset,
                    encoder,
                    load_ms,
                    PgSearch(connection),
                    reference,
                )
            if rows != authorized_rows(runs):
                raise IngestionError(
                    "authorization", "Corpus authorization changed during evaluation."
                )
            return report
        return load(
            runs, encoder, rows, args.artifact_sha256, replay=args.command == "replay"
        )


def main() -> int:
    try:
        result = execute(parser().parse_args())
    except IngestionError as error:
        print(f"{error.code}: {error}", file=sys.stderr)
        return 3 if error.code == "authorization" else 1
    except (
        ImportError,
        KeyError,
        OSError,
        TypeError,
        RuntimeError,
        ValueError,
        ValidationError,
        psycopg.Error,
    ):
        print(
            "Local retrieval operation failed. Check the pinned runtime, model cache and loopback configuration.",
            file=sys.stderr,
        )
        return 1
    print(json.dumps(result, default=str, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
