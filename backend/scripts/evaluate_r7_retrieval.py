"""Compare R7 candidates with the restricted local reader without exporting source text."""

import argparse
import json
import sys
from collections import Counter
from contextlib import closing
from dataclasses import dataclass
from functools import partial
from pathlib import Path
from statistics import mean
from time import perf_counter
from typing import get_args

import psycopg

from app.modules.embedding_store import PINS, connect_reader
from app.modules.evidence_etl import sha
from app.modules.export_embedding_worker import CpuRetrievalWorker
from app.modules.export_evidence import (
    EvidenceRequest,
    ExportEvidenceDecider,
    assess_scope,
    resolve,
)
from app.modules.export_evidence_store import EvidenceIndex, EvidenceIntegrity
from app.modules.export_query import ExportQuery, plan_query
from app.modules.export_references import ReferenceLimit, parse_references
from app.modules.export_retrieval import (
    CHANNEL_LIMIT,
    MODEL,
    RRF_K,
    ExportRetriever,
    RetrievalStore,
    not_cancelled,
)
from app.modules.ingestion import ROOT, IngestionError
from app.modules.r7_evaluation import (
    Coverage,
    IndependentSuite,
    check_overlap,
    provision_metrics,
)
from app.modules.retrieval_evaluation import Evaluation, LexicalIndex, metrics, timings
from scripts.evaluate_export_retrieval import FIXTURE, FIXTURE_SHA, file_digest, freeze

FIXTURES = "backend/tests/fixtures"
DEVELOPMENT = f"{FIXTURES}/export_retrieval_r7_development_v1.json"
KNOWN_PROBES = (
    DEVELOPMENT,
    f"{FIXTURES}/export_refinement_probe_v1.json",
    f"{FIXTURES}/export_evidence_development_v1.json",
)
READ_ONLY = "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY"
QUALIFICATION_STATUS = "pending_external_review_and_release_gates"


@dataclass(frozen=True, repr=False)
class Case:
    id: str
    language: str
    question: str
    grades: dict[str, int]
    out_of_corpus: bool
    destination: str | None = None
    decision: str | None = None
    reasons: tuple[str, ...] = ()
    exhaustive: bool = False
    revoked: bool = False


def read(path):
    return json.loads((ROOT / path).read_bytes())


def historical():
    if file_digest(FIXTURE) != FIXTURE_SHA:
        raise ValueError("Frozen historical judgments changed.")
    return Evaluation.model_validate(read(FIXTURE))


def independent(path):
    data = path.read_bytes()
    suite = IndependentSuite.model_validate_json(data)
    fictional = Evaluation.model_validate(
        read(f"{FIXTURES}/fictional_retrieval.json")["evaluation"]
    )
    covered = historical().needs + fictional.needs
    examples = [case for fixture in KNOWN_PROBES for case in read(fixture)["cases"]]
    check_overlap(
        suite,
        [need.id for need in covered] + [case["id"] for case in examples],
        [text for need in covered for text in need.queries.values()]
        + [case["question"] for case in examples],
    )
    return suite, sha(data.replace(b"\r\n", b"\n"))


def implementation_digest(candidate):
    paths = [
        "backend/scripts/evaluate_r7_retrieval.py",
        "backend/app/modules/r7_evaluation.py",
        "backend/app/modules/export_references.py",
        "backend/app/modules/export_evidence.py",
        "backend/app/modules/export_evidence_store.py",
        "backend/app/modules/knowledge_text.py",
        "backend/requirements-embeddings.txt",
        "supabase/migrations/20261208160000_create_evidence_foundation.sql",
        "supabase/migrations/20261209160000_create_knowledge_vector_retrieval.sql",
    ]
    return sha(
        "\n".join(
            [
                str(candidate),
                freeze(),
                *(f"{path}:{file_digest(path)}" for path in paths),
            ]
        ).encode()
    )


def cases_for(split, locators):
    def grades(keys):
        if any(key not in locators for key in keys):
            raise ValueError("A scored locator is outside the verified projection.")
        return {locators[key]: 1 for key in keys}

    if split == "r7-development":
        return [
            Case(
                row["id"],
                row["language"],
                row["question"],
                grades(row["relevant"]),
                row.get("expected_decision") == "out_of_scope",
                row.get("destination"),
                row.get("expected_decision"),
                tuple(row.get("expected_reasons", [])),
            )
            for row in read(DEVELOPMENT)["cases"]
        ]
    return [
        Case(need.id, language, question, grades(need.relevant), need.out_of_corpus)
        for need in historical().needs
        if need.split == split
        for language, question in need.queries.items()
    ]


def edition_key(parent):
    return f"{parent.edition}:{parent.locator}"


def exact_ranking(store, case, parents):
    started = perf_counter()
    try:
        references = parse_references(case.question)
    except ReferenceLimit:
        return [], ["REFERENCE_LIMIT"], (perf_counter() - started) * 1000
    scope = assess_scope(case.question, case.destination, references)
    ranking, issues = [], []
    if references and scope.state == "eu_level":
        with store.connection.transaction():
            store.connection.execute(READ_ONLY)
            index = EvidenceIndex.verified(store, started + 4, not_cancelled)
            if index.parents != parents:
                raise EvidenceIntegrity()
            resolved, unresolved = resolve(index, references, case.question)
        if not unresolved:
            ranking = list(
                dict.fromkeys(
                    f"{ref.edition}:{ref.reference.locator}"
                    for ref in resolved
                    if ref.parent_ids
                )
            )
        issues = sorted({item.reason for item in unresolved})
    elif references:
        issues = [scope.state]
    return ranking, issues, (perf_counter() - started) * 1000


def final_cases(suite):
    return [
        Case(
            row.id,
            row.language,
            row.question,
            {j.key: j.grade for j in row.judgments},
            "out-of-scope" in row.coverage or row.expected_decision == "out_of_scope",
            row.destination,
            row.expected_decision,
            tuple(row.expected_reasons),
            row.exhaustive,
            "revoked-grant" in row.coverage,
        )
        for need in suite.needs
        for row in need.cases
    ]


def rank_candidates(result, exact, *, candidate):
    ranked = result.candidates
    if candidate:
        # Keep the highest fused parent per provision. Its segment, score and
        # ranks still belong to that parent. Exact resolution is independently
        # verified and only promotes provision matches in the bounded union.
        exact_order = {key: rank for rank, key in enumerate(exact)}
        ranked = sorted(
            ranked, key=lambda c: exact_order.get(edition_key(c.parent), len(exact))
        )
        return list(dict.fromkeys(edition_key(item.parent) for item in ranked))
    return [edition_key(item.parent) for item in ranked]


def qualification_requirements(suite):
    cases = [case for need in suite.needs for case in need.cases]
    coverage = {tag for case in cases for tag in case.coverage}
    scored = {
        case.language for case in cases if any(j.grade > 0 for j in case.judgments)
    }
    return {
        "qualification_status": QUALIFICATION_STATUS,
        "needs": len(suite.needs),
        "cases_by_language": Counter(case.language for case in cases),
        "missing_coverage": sorted(set(get_args(Coverage)) - coverage),
        "missing_relevance_languages": sorted({"en", "si", "ta"} - scored),
    }


def summary(rows):
    methods = {name for row in rows for name in row["channels"]}
    report = {}
    for method in sorted(methods):
        groups = {
            language: [row for row in rows if row["language"] == language]
            for language in ("en", "si", "ta", "mixed")
        } | {"overall": rows}
        report[method] = {}
        for language, group in groups.items():
            scored = [
                row["channels"].get(method, {}).get("metrics", {}) for row in group
            ]
            fields = {
                field: [score[field] for score in scored if field in score]
                for field in sorted({field for score in scored for field in score})
            }
            counts = Counter(
                row["channels"][method]["count"]
                for row in group
                if row["negative_control"] and method in row["channels"]
            )
            report[method][language] = {
                "relevance_scored": len(fields.get("mrr@5", [])),
                "hits_at_5": sum(score.get("mrr@5", 0.0) > 0 for score in scored),
                "negative_control_candidate_counts": dict(sorted(counts.items())),
                "denominators": {
                    field: len(values) for field, values in fields.items()
                },
                **{field: round(mean(values), 6) for field, values in fields.items()},
            }
    return report


def evaluate(store, worker, split, candidate, suite=None):
    with store.connection.transaction():
        store.connection.execute(READ_ONLY)
        parents = EvidenceIndex.verified(
            store, perf_counter() + 4, not_cancelled
        ).parents
    locators = {p.judgment_key: edition_key(p) for p in parents.values()}
    lexical = LexicalIndex(
        [
            (edition_key(p), f"{p.title} {p.section} {p.text_content}")
            for p in sorted(parents.values(), key=lambda item: item.identity)
        ]
    )
    cases = final_cases(suite) if suite else cases_for(split, locators)
    retriever = ExportRetriever(
        store, worker, planner=partial(plan_query, r7_terminology=candidate)
    )
    decider = ExportEvidenceDecider(ExportRetriever(store, None))
    rows = []
    retrieval_samples, exact_samples = [], []
    for case in cases:
        expected = {key for key, grade in case.grades.items() if grade > 0}
        row = {
            "id": case.id,
            "language": case.language,
            "out_of_corpus": case.out_of_corpus,
            "negative_control": not expected,
            "expected_grades": case.grades,
            "channels": {},
        }
        rows.append(row)
        if case.revoked:
            row["mode"] = "requires_controlled_revocation_replay"
            continue
        if set(case.grades) - set(locators.values()):
            raise ValueError(
                "Independent judgments refer to missing authorized provisions."
            )
        started = perf_counter()
        result = retriever.retrieve(
            ExportQuery(
                question=case.question,
                response_language=(None if case.language == "mixed" else case.language),
                jurisdiction=case.destination or "EU",
            )
        )
        if "rights_unavailable" in result.issues:
            raise EvidenceIntegrity()
        retrieval_ms = (perf_counter() - started) * 1000
        exact, issues, exact_ms = exact_ranking(store, case, parents)
        exact_samples.append(exact_ms)
        fusion_started = perf_counter()
        hybrid = (
            rank_candidates(result, exact, candidate=candidate)
            if result.mode == "hybrid"
            else []
        )
        candidate_ms = exact_ms + (perf_counter() - fusion_started) * 1000
        if result.mode in {"hybrid", "lexical", "semantic"}:
            retrieval_samples.append(retrieval_ms + (candidate_ms if candidate else 0))
        diagnostics_started = perf_counter()
        rankings = {
            name: [] for name in ("exact", "unicode_lexical", "expanded_lexical")
        }
        rankings["exact"] = exact
        if worker:
            rankings.update(e5=[], hybrid=hybrid)
        if any(
            parents.get(item.parent.identity) != item.parent
            for item in result.candidates
        ):
            raise ValueError(
                "A parent outside the verified projection entered the report."
            )
        if result.lexical_available:
            rankings["unicode_lexical"] = [
                key
                for key, _ in lexical.rank(
                    result.query.original, limit=None if suite else 5
                )
            ]
            rankings["expanded_lexical"] = [
                edition_key(item.parent)
                for item in sorted(
                    (c for c in result.candidates if c.lexical_rank is not None),
                    key=lambda item: item.lexical_rank,
                )
            ]
        if result.semantic_available:
            rankings["e5"] = [
                edition_key(item.parent)
                for item in sorted(
                    (c for c in result.candidates if c.semantic_rank is not None),
                    key=lambda item: item.semantic_rank,
                )
            ]
        diagnostics_ms = (perf_counter() - diagnostics_started) * 1000
        row.update(
            mode=result.mode,
            issues=result.issues,
            exact_issues=issues,
            alias_count=len(result.query.aliases),
            script=result.query.script,
            retrieval_ms=round(retrieval_ms, 3),
            candidate_ms=round(candidate_ms, 3) if candidate else None,
            diagnostics_ms=round(diagnostics_ms, 3),
            exact_ms=round(exact_ms, 3),
        )
        for method, ranking in rankings.items():
            if set(ranking) - set(locators.values()):
                raise ValueError(
                    "An unverified edition or provision entered the report."
                )
            scored_order = list(dict.fromkeys(ranking)) if suite else ranking
            details = {
                "count": len(ranking),
                "unique_provisions": len(set(ranking)),
                "top_5": scored_order[:5],
                "expected_ranks": {
                    key: scored_order.index(key) + 1 if key in scored_order else None
                    for key in sorted(expected)
                },
            }
            if suite:
                details["metrics"] = provision_metrics(
                    scored_order, case.grades, exhaustive=case.exhaustive
                )
            elif expected:
                details["metrics"] = metrics([(key, 0.0) for key in ranking], expected)
            row["channels"][method] = details
        if case.decision:
            decision = decider.assess(
                EvidenceRequest(
                    question=case.question, target_jurisdiction=case.destination
                )
            )
            reasons = (*decision.clarification, *decision.limitations)
            row["supported_lexical_decision"] = {
                "status": decision.package.status,
                "reasons": reasons,
                "expected_status": case.decision,
                "expected_reasons": case.reasons,
                "internal_selected_count": len(decision.package.selected),
                "matched": decision.package.status == case.decision
                and set(case.reasons).issubset(reasons),
            }

    return {
        "split": split,
        "strategy": "r7-provision-candidate" if candidate else "v2-baseline",
        "implementation_sha256": implementation_digest(candidate),
        "corpus_pins": {
            key: {"parents": pin.count, "content_sha256": pin.chunks_sha256}
            for key, pin in PINS.items()
        },
        "channel_limit": CHANNEL_LIMIT,
        "rrf_k": RRF_K,
        "model_revision": MODEL.revision,
        "runtime": worker.runtime if worker else None,
        "cold_worker_ms": worker.load_ms if worker else None,
        "peak_worker_mib": worker.peak_mib if worker else None,
        "modes": dict(Counter(row["mode"] for row in rows)),
        "warm_retrieval_ms": latency(retrieval_samples),
        "exact_ms": latency(exact_samples),
        "summary": summary(rows),
        "rows": rows,
    }


def latency(samples):
    return (
        {"n": len(samples), **timings(samples), "max": round(max(samples), 3)}
        if samples
        else None
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "split",
        choices=(
            "development",
            "held-out",
            "r7-development",
            "validate",
            "independent",
        ),
    )
    parser.add_argument("--candidate", action="store_true")
    parser.add_argument(
        "--cpu", action="store_true", help="Start the retained offline CPU E5 worker."
    )
    parser.add_argument("--suite", type=Path)
    parser.add_argument("--dataset-sha256")
    parser.add_argument("--implementation-sha256")
    args = parser.parse_args()
    suite = None
    try:
        if args.split in {"validate", "independent"}:
            if args.suite is None:
                parser.error("Provide the private reviewer-approved --suite.")
            suite, digest = independent(args.suite)
            implementation = implementation_digest(args.candidate)
            requirements = qualification_requirements(suite)
            if args.split == "validate":
                print(
                    json.dumps(
                        {
                            "dataset_sha256": digest,
                            "implementation_sha256": implementation,
                            **requirements,
                        }
                    )
                )
                return 0
            if (digest, implementation) != (
                args.dataset_sha256,
                args.implementation_sha256,
            ):
                parser.error(
                    "Independent scoring requires both recorded freeze digests."
                )
            if (
                not args.cpu
                or requirements["missing_coverage"]
                or requirements["missing_relevance_languages"]
            ):
                parser.error(
                    "Independent scoring requires CPU retrieval, complete coverage and relevance judgments in EN, SI and TA."
                )
        with (
            closing(connect_reader()) as connection,
            closing(CpuRetrievalWorker()) as worker,
        ):
            if args.cpu:
                worker.start()
            report = evaluate(
                RetrievalStore(connection),
                worker if args.cpu else None,
                args.split,
                args.candidate,
                suite,
            )
        report["dataset_sha256"] = (
            digest
            if suite
            else file_digest(DEVELOPMENT if args.split == "r7-development" else FIXTURE)
        )
        if suite:
            report.update(requirements)
            report["controlled_replay_pending"] = [
                row["id"]
                for row in report["rows"]
                if row["mode"] == "requires_controlled_revocation_replay"
            ]
        print(json.dumps(report, sort_keys=True))
        return int(
            args.cpu
            and any(
                row["mode"] not in {"hybrid", "requires_controlled_revocation_replay"}
                and row["issues"] != ("unsupported_jurisdiction",)
                for row in report["rows"]
            )
        )
    except (
        EvidenceIntegrity,
        IngestionError,
        KeyError,
        OSError,
        psycopg.Error,
        ValueError,
    ):
        print(
            "R7 evaluation could not validate the suite or complete the restricted local run.",
            file=sys.stderr,
        )
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
