"""Evaluate the development evidence decisions against the restricted local corpus."""

import argparse
import json
from collections import Counter
from contextlib import ExitStack, closing
from dataclasses import replace
from time import perf_counter

import psycopg

from app.modules.embedding_store import READER_LOGIN, connect_reader
from app.modules.evidence_etl import sha
from app.modules.export_embedding_worker import CpuRetrievalWorker
from app.modules.export_evidence import (
    DecisionTimings,
    EvidenceRequest,
    ExportEvidenceDecider,
)
from app.modules.export_retrieval import ExportRetriever, RetrievalStore
from app.modules.ingestion import ROOT, IngestionError
from app.modules.retrieval_evaluation import timings

FIXTURE = "backend/tests/fixtures/export_evidence_development_v1.json"
VERSION = "export-evidence-development-v1"
FREEZE = (
    FIXTURE,
    "backend/app/modules/export_references.py",
    "backend/app/modules/export_evidence_store.py",
    "backend/app/modules/export_evidence.py",
    "backend/scripts/evaluate_export_evidence.py",
)


def digest():
    payload = "\n".join(
        f"{name}:{sha((ROOT / name).read_bytes().replace(bytes((13, 10)), bytes((10,))))}"
        for name in FREEZE
    )
    return sha(payload.encode())


def resolved_key(resolved):
    ref = resolved.reference
    suffix = f"({ref.paragraph})" if ref.paragraph else ""
    suffix += f"({ref.subdivision})" if ref.subdivision else ""
    return f"{resolved.official_id}:{resolved.edition}:{ref.locator}{suffix}"


def compare(case, decision):
    package = decision.package
    wanted = sorted(case.get("resolved", []))
    actual = sorted(
        resolved_key(ref) for ref in package.references if ref.reference.locator
    )
    selects = sorted(
        {f"{item.official_id}:{item.locator}" for item in package.selected}
    )
    reasons = decision.limitations + decision.clarification
    supported = {"answered", "partial"}
    flags = {
        "status_correct": package.status == case["status"],
        "scope_correct": package.scope.state == case["scope"],
        "selection_correct": selects == sorted(case["selected"]),
        "language_correct": package.response_language == case["language"],
        "reason_correct": "reason" not in case or case["reason"] in reasons,
    }
    if "resolved" in case:
        flags.update(
            exact_correct=actual == wanted,
            document_correct=[key.split(":")[0] for key in actual]
            == [key.split(":")[0] for key in wanted],
            edition_correct=[key.split(":")[:2] for key in actual]
            == [key.split(":")[:2] for key in wanted],
        )
    return {
        **flags,
        "all_correct": all(flags.values()),
        "false_answerable": package.status in supported
        and case["status"] not in supported
        or package.status == "answered"
        and case["status"] == "partial",
        "false_abstention": case["status"] in supported
        and package.status not in supported
        or package.status == "partial"
        and case["status"] == "answered",
        "unexpected_selected": sorted(set(selects) - set(case["selected"])),
    }


class ObservedRetriever(ExportRetriever):
    last = None

    def retrieve(self, query, cancelled):
        self.last = super().retrieve(query, cancelled)
        return self.last


def verify_reader(connection):
    row = connection.execute(
        """
        SELECT current_user = %s AND session_user = %s AS role_ok,
            has_table_privilege('evidence.current_knowledge_evidence', 'SELECT') AS projection,
            has_table_privilege('evidence.knowledge_chunks', 'SELECT') AS raw_chunks,
            has_table_privilege('evidence.knowledge_embeddings', 'SELECT') AS raw_vectors
    """,
        (READER_LOGIN, READER_LOGIN),
    ).fetchone()
    return row == {
        "role_ok": True,
        "projection": True,
        "raw_chunks": False,
        "raw_vectors": False,
    }


def evaluate(decider, cases):
    results = []
    sample_times = []
    for case in cases:
        request = EvidenceRequest(
            question=case["question"],
            target_jurisdiction=case.get("target_jurisdiction"),
        )
        retriever = decider.retriever
        retriever.last = None
        decision = decider.assess(request)
        sample_times.append((decision.timings, retriever.last is not None))
        top = (
            retriever.last.candidates[0].parent.judgment_key
            if retriever.last and retriever.last.candidates
            else None
        )
        repeated = decider.assess(request)
        deterministic = replace(decision, timings=DecisionTimings()) == replace(
            repeated, timings=DecisionTimings()
        )
        results.append(
            {
                "case": case["id"],
                "status": decision.package.status,
                "scope": decision.package.scope.state,
                "retrieval_mode": decision.retrieval_mode,
                "reason_codes": decision.limitations + decision.clarification,
                "retrieval_first": top
                if case["id"] == "known-mixed-article-nine"
                else None,
                "selected": sorted(
                    {
                        f"{item.official_id}:{item.locator}"
                        for item in decision.package.selected
                    }
                ),
                "budget_exhausted": decision.resource_limited,
                "deterministic": deterministic,
                **compare(case, decision),
            }
        )

    report = {"cases": results, "counts": {}, "per_language": {}, "latency_ms": {}}
    for key in (
        "all_correct",
        "status_correct",
        "scope_correct",
        "selection_correct",
        "reason_correct",
        "exact_correct",
        "document_correct",
        "edition_correct",
        "deterministic",
        "budget_exhausted",
    ):
        present = [row[key] for row in results if key in row]
        report["counts"][key] = [sum(present), len(present)]
    for status in (
        "clarification_required",
        "insufficient_evidence",
        "out_of_scope",
        "partial",
    ):
        present = [
            row["status"] == status
            for case, row in zip(cases, results, strict=True)
            if case["status"] == status
        ]
        report["counts"][status] = [sum(present), len(present)]
    for key in ("false_answerable", "false_abstention"):
        report["counts"][key] = [sum(row[key] for row in results), len(results)]
    report["counts"]["unexpected_selected_cases"] = [
        sum(bool(row["unexpected_selected"]) for row in results),
        len(results),
    ]
    report["counts"]["dependency_coverage_case"] = [
        sum(
            row["selection_correct"]
            for row in results
            if row["case"] == "dependency-covered"
        ),
        1,
    ]
    for language in sorted({case["language"] for case in cases}):
        present = [
            row["all_correct"]
            for case, row in zip(cases, results, strict=True)
            if case["language"] == language
        ]
        report["per_language"][language] = [sum(present), len(present)]
    for key in (
        "pipeline_ms",
        "total_ms",
        "snapshot_ms",
        "reference_ms",
        "applicability_ms",
        "dependency_ms",
        "selection_ms",
        "sufficiency_ms",
    ):
        samples = [
            getattr(t, key)
            for t, had_retrieval in sample_times[1:]
            if had_retrieval
            and (getattr(t, key) > 0 or key in {"pipeline_ms", "total_ms"})
        ]
        if samples:
            report["latency_ms"][key] = {
                **timings(samples),
                "max": round(max(samples), 3),
                "n": len(samples),
            }
    report["cold_request_ms"] = sample_times[0][0].pipeline_ms
    report["cold_decision_ms"] = sample_times[0][0].total_ms
    report["modes"] = Counter(row["retrieval_mode"] for row in results)
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--digest", action="store_true")
    parser.add_argument(
        "--warm-e5",
        action="store_true",
        help="Start the existing offline CPU worker once.",
    )
    args = parser.parse_args()
    if args.digest:
        print(digest())
        return 0
    fixture = json.loads((ROOT / FIXTURE).read_bytes())
    if fixture["version"] != VERSION:
        parser.error("Unrecognized development fixture.")
    try:
        with ExitStack() as stack:
            started = perf_counter()
            connection = stack.enter_context(closing(connect_reader()))
            connect_ms = (perf_counter() - started) * 1000
            if not verify_reader(connection):
                parser.error("Restricted reader verification failed.")
            worker = (
                stack.enter_context(closing(CpuRetrievalWorker()))
                if args.warm_e5
                else None
            )
            if worker:
                worker.start()
            decider = ExportEvidenceDecider(
                ObservedRetriever(RetrievalStore(connection), worker)
            )
            report = evaluate(decider, fixture["cases"])
            report.update(
                fixture=VERSION,
                digest=digest(),
                connection_ms=connect_ms,
                reader_verified=True,
                worker_load_ms=worker.load_ms if worker else None,
                worker_peak_mib=worker.peak_mib if worker else None,
            )
    except (IngestionError, OSError, psycopg.Error):
        print("Restricted local evidence evaluation could not complete.")
        return 1
    print(json.dumps(report, sort_keys=True))
    return int(
        any(
            not row["all_correct"] or not row["deterministic"]
            for row in report["cases"]
        )
    )


if __name__ == "__main__":
    raise SystemExit(main())
