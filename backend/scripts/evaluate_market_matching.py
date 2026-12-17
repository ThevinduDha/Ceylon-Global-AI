"""Read-only evaluation of the frozen fictional matching judgments."""

import asyncio
import hashlib
import json
import sys
from collections import Counter
from math import fsum, log2
from uuid import UUID

from app.core.config import BACKEND_DIR, Settings
from app.core.profile_database import LocalMarketDatabase, open_local_profile_pool
from app.modules import market_intelligence as market
from app.modules import market_matching as matching
from app.schemas.market_intelligence import MatchRequest

FIXTURE = BACKEND_DIR / "tests" / "fixtures" / "market_matching_evaluation.json"


def metrics(
    ids: list[str], judgments: dict[str, int], k: int
) -> dict[str, float] | None:
    relevant = sum(grade > 0 for grade in judgments.values())
    if not relevant:
        return None
    grades = [judgments[listing] for listing in ids[:k]]
    hits = sum(grade > 0 for grade in grades)

    def dcg(values: list[int]) -> float:
        return fsum(
            (2**grade - 1) / log2(rank + 1) for rank, grade in enumerate(values, 1)
        )

    ideal = sorted(judgments.values(), reverse=True)[:k]
    return {
        "recall": hits / relevant,
        "precision": hits / k,
        "mrr": next((1 / rank for rank, grade in enumerate(grades, 1) if grade), 0.0),
        "ndcg": dcg(grades) / dcg(ideal),
    }


async def evaluate() -> dict:
    frozen = json.loads(FIXTURE.read_text(encoding="utf-8"))
    if frozen["version"] != "fictional-market-matching-judgments-v1":
        raise ValueError("Unexpected evaluation version")
    k = frozen["k"]
    results = []
    violations = Counter()
    used_listings: set[str] = set()
    settings = Settings()
    async with open_local_profile_pool(
        LocalMarketDatabase(settings.market_db_password)
    ) as pool:
        for case in frozen["cases"]:
            request = MatchRequest.model_validate(case["scope"] | {"limit": k})
            context = market.ProductContext(
                UUID(int=1),
                1,
                market.SUBTYPES[request.comparison_type],
                request.comparison_type,
                "owner_selected",
            )
            if request.evidence_mode != "synthetic_demo":
                raise ValueError("Evaluation requires the frozen fictional mode")
            cohort = await market.retrieve(pool, market.Scope.current(request, context))
            checked_at = await market.recheck_rights(pool, cohort)
            ordered = sorted(cohort.candidates, key=lambda row: row.listing_id)
            digest = hashlib.sha256()
            for candidate in ordered:
                digest.update(candidate.model_dump_json().encode("utf-8") + b"\n")
            actual = [(str(row.listing_id), str(row.observation_id)) for row in ordered]
            expected = [
                (listing, observation) for listing, observation, _ in case["judgments"]
            ]
            if (
                not cohort.complete
                or actual != expected
                or digest.hexdigest() != case["cohort_sha256"]
            ):
                raise ValueError(f"{case['case']} no longer matches the frozen cohort")
            judgments = {listing: grade for listing, _, grade in case["judgments"]}
            if used_listings.intersection(judgments):
                raise ValueError("Evaluation cohorts overlap")
            used_listings.update(judgments)
            brief = case["brief"]
            product = matching.MatchProduct(
                context,
                matching.Attributes(
                    production_technique=brief["technique"],
                    pattern=brief["preferred_pattern"],
                    colours=(brief["colour"],),
                    materials=tuple(brief["materials"]),
                ),
            )
            report = matching.rank(cohort, product, request, checked_at)
            items = [item for group in report.groups for item in group.items]
            ranked = [str(item.listing_id) for item in items]
            baseline = sorted(
                cohort.candidates,
                key=lambda row: (-row.observed_at.timestamp(), row.listing_id),
            )[:k]
            baseline_ids = [str(row.listing_id) for row in baseline]
            checks = {
                "out_of_cohort": sum(listing not in judgments for listing in ranked),
                "duplicate": len(ranked) - len(set(ranked)),
                "incorrect_scope": sum(
                    item.evidence_mode != request.evidence_mode
                    or item.target_market != request.target_market
                    or item.comparison_type != request.comparison_type
                    for item in items
                ),
            }
            violations.update(checks)
            if any(checks.values()):
                raise ValueError(f"{case['case']} eligibility violations {checks}")
            results.append(
                {
                    "case": case["case"],
                    "split": case["split"],
                    "eligible": len(judgments),
                    "relevant": sum(grade > 0 for grade in judgments.values()),
                    "eligibility_violations": checks,
                    "structured": metrics(ranked, judgments, k),
                    "baseline": metrics(baseline_ids, judgments, k),
                }
            )
    aggregate = {}
    for split in ("development", "holdout", "all"):
        scoped = [case for case in results if split == "all" or case["split"] == split]
        measured = [case for case in scoped if case["relevant"]]
        aggregate[split] = {
            "queries_measured": len(measured),
            "queries_without_relevance": len(scoped) - len(measured),
            **{
                method: {
                    metric: fsum(case[method][metric] for case in measured)
                    / len(measured)
                    for metric in ("recall", "precision", "mrr", "ndcg")
                }
                if measured
                else None
                for method in ("structured", "baseline")
            },
        }
    return {
        "k": k,
        "ranking_version": matching.RANKING_VERSION,
        "cases": results,
        "aggregate": aggregate,
        "eligibility_violations": dict(violations),
    }


if __name__ == "__main__":
    if sys.platform == "win32":
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    print(json.dumps(asyncio.run(evaluate()), indent=2))
