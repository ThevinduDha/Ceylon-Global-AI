"""Read-only acceptance of the exact reviewed local corpus without any AI worker."""

import argparse
import json
import subprocess
from contextlib import closing

import psycopg

from app.core.config import Settings
from app.modules.embedding_store import connect_reader
from app.modules.export_evidence import EvidenceRequest, ExportEvidenceDecider
from app.modules.export_retrieval import ExportRetriever, RetrievalStore
from app.modules.ingestion import IngestionError
from scripts.prepare_demo_ingestion import require_local_demo


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--local-demo", action="store_true", required=True)
    parser.parse_args()
    require_local_demo()
    settings = Settings()
    if any(
        (
            settings.gemini_enabled,
            settings.local_vision_enabled,
            settings.local_portfolio_description_enabled,
            settings.local_consultant_article1_enabled,
        )
    ):
        raise RuntimeError(
            "This acceptance requires AI integrations to remain disabled."
        )
    with closing(connect_reader(settings.retrieval_db_password)) as connection:
        retriever = ExportRetriever(RetrievalStore(connection), None)
        decision = ExportEvidenceDecider(retriever).assess(
            EvidenceRequest(
                question="What does Regulation 1007/2011 Article 1 cover?",
                response_language="en",
                target_jurisdiction="EU",
            ),
            None,
        )
    if (
        decision.package.status != "answered"
        or decision.retrieval_mode != "lexical"
        or decision.retrieval_issues != ("semantic_unavailable",)
        or len(decision.package.selected) != 1
        or decision.package.selected[0].locator != "Article 1"
    ):
        raise RuntimeError(
            "Qualified lexical evidence unavailable; no answer fabricated."
        )
    source = decision.package.selected[0]
    print(
        json.dumps(
            {
                "result": "passed",
                "mode": "lexical",
                "generation_delivered": False,
                "model_requests": 0,
                "selected_reference": {
                    "edition": source.edition,
                    "locator": source.locator,
                    "url": source.edition_url,
                    "license": source.license_url,
                    "content_sha256": source.content_sha256,
                },
            }
        )
    )


if __name__ == "__main__":
    try:
        main()
    except (
        OSError,
        RuntimeError,
        ValueError,
        KeyError,
        IndexError,
        IngestionError,
        psycopg.Error,
        subprocess.SubprocessError,
    ):
        raise SystemExit(
            "Local lexical acceptance did not complete; private diagnostics withheld."
        ) from None
