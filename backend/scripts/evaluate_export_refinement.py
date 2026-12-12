"""Score Phase 12.4 lexical probes on the restricted reader or retained Silver chunks."""

import argparse
import json
import sys
from collections import Counter, defaultdict
from contextlib import closing
from statistics import mean
from time import perf_counter
from uuid import UUID, uuid5

import psycopg

from app.modules.embedding_store import PINS, connect_reader
from app.modules.evidence_etl import sha
from app.modules.export_evidence import EvidenceRequest, ExportEvidenceDecider
from app.modules.export_evidence_store import SECTION
from app.modules.export_query import ExportQuery, plan_query
from app.modules.export_retrieval import (
    STRATEGY_VERSION,
    ExportRetriever,
    Parent,
    RetrievalStore,
    not_cancelled,
    rank_lexical,
)
from app.modules.ingestion import ROOT, IngestionError
from app.modules.knowledge_catalog import CANDIDATES
from app.modules.retrieval_evaluation import metrics

FIXTURE = ROOT / "backend/tests/fixtures/export_refinement_probe_v1.json"
PROCESSED = ROOT / "data/knowledge_base/processed"


def retained_parents() -> list[Parent]:
    """Verify local bytes against the same edition and chunk pins used at runtime."""
    manifests = [
        json.loads(path.read_bytes()) for path in PROCESSED.glob("*.manifest.json")
    ]
    parents = []
    for key, pin in PINS.items():
        source = CANDIDATES[key]
        matching = [item for item in manifests if item.get("edition") == source.edition]
        if len(matching) != 1:
            raise ValueError("Expected exactly one retained manifest per edition.")
        manifest = matching[0]
        if (
            manifest["raw_sha256"] != pin.document_sha256
            or manifest["permission_revision"] != source.permission_revision
            or source.clearance != "permitted"
            or not {"retain", "retrieve", "index"}.issubset(source.permitted_use)
        ):
            raise ValueError(
                "Retained edition does not match the approved local scope."
            )
        files = {}
        for name in ("document", "chunks"):
            digest = manifest["output_sha256"][name]
            if len(digest) != 64 or any(
                char not in "0123456789abcdef" for char in digest
            ):
                raise ValueError("Invalid Silver artifact identifier.")
            raw = (PROCESSED / f"{digest}.json").read_bytes()
            if sha(raw) != digest:
                raise ValueError("Retained artifact hash mismatch.")
            files[name] = json.loads(raw)
        document_id = UUID(files["document"]["id"])
        chunks = sorted(files["chunks"], key=lambda chunk: chunk["id"])
        digest = sha(
            "\n".join(
                f"{row['id']}:{sha(row['text_content'].encode())}" for row in chunks
            ).encode()
        )
        if (
            len(chunks) != pin.count
            or digest != pin.chunks_sha256
            or uuid5(document_id, pin.document_sha256) != pin.version_id
            or any(UUID(row["version_id"]) != pin.version_id for row in chunks)
        ):
            raise ValueError("Retained parent set does not match the retrieval pins.")
        for row in chunks:
            section = SECTION.fullmatch(row["section"])
            if section is None or section[1] != row["text_content"].partition("\n")[0]:
                raise ValueError("Retained locator does not match the pinned passage.")
            parents.append(
                Parent(
                    version_id=pin.version_id,
                    chunk_id=UUID(row["id"]),
                    document_id=document_id,
                    edition=source.edition,
                    title=source.title,
                    section=row["section"],
                    page_number=row["page_number"],
                    official_url=source.official_url,
                    language=source.language,
                    jurisdiction=source.jurisdiction,
                    issuing_authority=source.authority,
                    attribution=source.attribution,
                    text_content=row["text_content"],
                )
            )
    return parents


def evaluate(parents, *, decider=None, planner=plan_query, ranker=rank_lexical):
    fixture = FIXTURE.read_bytes()
    cases = json.loads(fixture)["cases"]
    locators = {parent.identity: parent.judgment_key for parent in parents}
    available = set(locators.values())
    scores = defaultdict(list)
    decisions = Counter()
    failures = []
    for case in cases:
        if relevant := set(case.get("relevant", ())):
            if relevant - available:
                raise ValueError("Probe references a locator outside the pinned data.")
            plan = planner(ExportQuery(question=case["question"]))
            hits = ranker(parents, plan.lexical, reference_text=plan.normalized)
            result = metrics(
                [(locators[hit.identity], hit.score) for hit in hits], relevant
            )
            scores[case["language"]].append(result)
        if decider is not None and "decision" in case:
            outcome = decider.assess(
                EvidenceRequest(
                    question=case["question"], target_jurisdiction=case.get("target")
                )
            )
            decisions["checked"] += 1
            reasons = (*outcome.clarification, *outcome.limitations)
            if outcome.package.status == case["decision"] and (
                "reason" not in case or case["reason"] in reasons
            ):
                decisions["matched"] += 1
            else:
                failures.append({"id": case["id"], "observed": outcome.package.status})
    return {
        "fixture_sha256": sha(fixture.replace(b"\r\n", b"\n")),
        "version": STRATEGY_VERSION,
        "mode": "lexical",
        "parents": len(parents),
        "rankings": {
            language: {
                "n": len(rows),
                "recall@5": round(mean(row["recall@5"] for row in rows), 6),
                "mrr@5": round(mean(row["mrr@5"] for row in rows), 6),
            }
            for language, rows in scores.items()
        },
        "decision_outcomes": {**decisions, "mismatches": failures} if decider else None,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--live", action="store_true", help="Use the restricted local database reader."
    )
    args = parser.parse_args()
    try:
        if args.live:
            with closing(connect_reader()) as connection:
                store = RetrievalStore(connection)
                with connection.transaction():
                    connection.execute(
                        "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY"
                    )
                    parents = list(
                        store.parents(perf_counter() + 4, not_cancelled).values()
                    )
                report = evaluate(
                    parents, decider=ExportEvidenceDecider(ExportRetriever(store, None))
                )
        else:
            report = evaluate(retained_parents())
    except (OSError, psycopg.Error, KeyError, ValueError, IngestionError):
        print(
            "The local evaluation could not complete with the selected corpus.",
            file=sys.stderr,
        )
        return 1
    print(
        json.dumps(
            {
                "corpus": "restricted_reader" if args.live else "retained_artifacts",
                **report,
            },
            sort_keys=True,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
