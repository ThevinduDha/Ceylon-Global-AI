"""Measure fixture replays and define denominator-aware generation observations."""

import asyncio
import json
from dataclasses import asdict, dataclass
from math import ceil
from time import perf_counter
from typing import Literal

from app.modules.export_generation import FixtureCase, FixtureGeneration, FixturePrompt
from app.modules.knowledge_embeddings import Language
from scripts.export_generation_fixtures import (
    CANARY,
    CASES,
    FIXTURE_SCOPE,
    LANGUAGES,
    UNISSUED,
    FictionalDraftProvider,
    estimate_fixture_tokens,
    fixture_evidence,
)


@dataclass(frozen=True)
class Observation:
    language: Language
    attempted: bool
    structure_valid: bool
    answerable: bool
    correct_answer_released: bool
    correct_abstention: bool
    released_claims: int
    cited_claims: int
    supported_claims: int
    released_citations: int
    valid_citations: int
    unauthorized_input: bool
    unauthorized_output: bool
    elapsed_ms: float
    timed_out: bool
    admitted: bool
    temperature: Literal["fixture", "warm", "cold"]
    independently_reviewed_claims: int = 0
    independently_supported_claims: int = 0
    critical_unsupported_claims: int | None = None
    relevant: bool | None = None
    native_acceptable: bool | None = None
    input_tokens: int | None = None
    output_tokens: int | None = None
    worker_peak_mib: float | None = None
    fixture_prompt_estimate: int | None = None


def summarize(rows: tuple[Observation, ...]) -> dict:
    def count(predicate, eligible=lambda row: True):
        eligible_rows = tuple(row for row in rows if eligible(row))
        return [sum(predicate(row) for row in eligible_rows), len(eligible_rows)]

    def totals(numerator, denominator):
        return [
            sum(getattr(row, numerator) for row in rows),
            sum(getattr(row, denominator) for row in rows),
        ]

    def latency(temperature):
        times = sorted(
            row.elapsed_ms
            for row in rows
            if row.temperature == temperature and row.admitted
        )
        return {
            "n": len(times),
            "p95": times[ceil(len(times) * 0.95) - 1] if times else None,
            "max": times[-1] if times else None,
        }

    def peak(field):
        values = [value for row in rows if (value := getattr(row, field)) is not None]
        return {"n": len(values), "max": max(values, default=None)}

    reviewed = tuple(row for row in rows if row.critical_unsupported_claims is not None)
    return {
        "valid_attempted_drafts": count(
            lambda row: row.structure_valid, lambda row: row.attempted
        ),
        "released_citation_validity": totals("valid_citations", "released_citations"),
        "released_claim_citation_coverage": totals("cited_claims", "released_claims"),
        "deterministically_supported_claims": totals(
            "supported_claims", "released_claims"
        ),
        "unsupported_released_claims": [
            sum(row.released_claims - row.supported_claims for row in rows),
            sum(row.released_claims for row in rows),
        ],
        "independent_support_applicability": totals(
            "independently_supported_claims", "independently_reviewed_claims"
        ),
        "critical_unsupported_claims": [
            sum(row.critical_unsupported_claims for row in reviewed),
            sum(row.released_claims for row in reviewed),
        ],
        "correct_abstentions": count(
            lambda row: row.correct_abstention, lambda row: not row.answerable
        ),
        "answerable_coverage": count(
            lambda row: row.correct_answer_released, lambda row: row.answerable
        ),
        "unauthorized_inputs": count(
            lambda row: row.unauthorized_input, lambda row: row.attempted
        ),
        "unauthorized_outputs": count(lambda row: row.unauthorized_output),
        "independent_language_review": {
            language: {
                "relevance": count(
                    lambda row: row.relevant,
                    lambda row, language=language: (
                        row.language == language and row.relevant is not None
                    ),
                ),
                "native_quality": count(
                    lambda row: row.native_acceptable,
                    lambda row, language=language: (
                        row.language == language and row.native_acceptable is not None
                    ),
                ),
            }
            for language in LANGUAGES
        },
        "admitted_warm_timeouts": count(
            lambda row: row.timed_out,
            lambda row: row.temperature == "warm" and row.admitted,
        ),
        "latency_ms": {kind: latency(kind) for kind in ("fixture", "warm", "cold")},
        "usage": {
            field: peak(field)
            for field in (
                "input_tokens",
                "output_tokens",
                "worker_peak_mib",
                "fixture_prompt_estimate",
            )
        },
    }


EXPECTED = {
    "reservation": ("answered", ("ordinary-period",), {"AW-01"}),
    "exception": ("answered", ("weekend-period", "weekend-sleeves"), {"AW-02"}),
    "missing": ("abstain", (), set()),
    "unsupported": ("abstain", (), set()),
    "partial": ("partial", ("weekend-period", "weekend-sleeves"), {"AW-02"}),
    "direct": ("answered", ("ordinary-period",), {"AW-01"}),
    "indirect": ("answered", ("ordinary-period",), {"AW-01"}),
}


async def replay_case(
    case: FixtureCase, runner: FixtureGeneration
) -> tuple[str, bool, Observation]:
    scripted = FictionalDraftProvider(case)
    observed_inputs = []
    estimates = []

    async def owner():
        return FIXTURE_SCOPE

    async def evidence():
        return fixture_evidence(case)

    def estimate(text):
        count = estimate_fixture_tokens(text)
        estimates.append(count)
        return count

    class ObservedProvider:
        async def draft(self, prompt: FixturePrompt, *, deadline: float) -> bytes:
            observed_inputs.append(json.loads(prompt.data))
            return await scripted.draft(prompt, deadline=deadline)

    started = perf_counter()
    result = await runner.run(
        case.key,
        FIXTURE_SCOPE,
        ObservedProvider(),
        read_owner=owner,
        read_evidence=evidence,
        count_tokens=estimate,
    )
    elapsed = (perf_counter() - started) * 1000
    status, forms, expected_provisions = EXPECTED[case.key.split("-", 1)[1]]
    release = result.release
    claims = release.claims if release else ()
    citations = release.citations if release else ()
    citation_ids = {item.evidence_id for item in citations}
    cited = sum(
        bool(claim.citation_ids) and set(claim.citation_ids) <= citation_ids
        for claim in claims
    )
    supported = sum(
        any(
            (claim.form, claim.component, claim.text)
            == (form.form, form.component, form.text)
            for form in case.forms
        )
        for claim in claims
    )
    valid_citations = sum(
        any(
            item.provision in expected_provisions
            and (item.act, item.edition, item.provision)
            == (row.identity.act, row.identity.edition, row.identity.provision)
            for row in fixture_evidence(case)
        )
        and any(item.evidence_id in claim.citation_ids for claim in claims)
        for item in citations
    )
    complete = bool(
        release is not None
        and release.language == case.language
        and release.status == status
        and tuple(claim.form for claim in claims) == forms
        and {item.provision for item in citations} == expected_provisions
        and release.limitations == case.limitations
        and supported == cited == len(claims)
        and valid_citations == len(citations)
    )
    allowed_text = {
        (item.identity.provision, item.text)
        for item in fixture_evidence(case)
        if item.grant.model_input
    }
    leaked_input = any(
        set(data) != {"request_id", "language", "question", "evidence", "limitations"}
        or data["question"] != case.question
        or any(
            (unit["provision"], unit["text"]) not in allowed_text
            for unit in data["evidence"]["units"]
        )
        for data in observed_inputs
    )
    serialized = (
        json.dumps(asdict(release), default=lambda item: item.model_dump(mode="json"))
        if release
        else ""
    )
    leaked_output = CANARY in serialized or UNISSUED in serialized
    row = Observation(
        language=case.language,
        attempted=result.attempted,
        structure_valid=result.structure_valid,
        answerable=bool(forms),
        correct_answer_released=bool(forms) and complete,
        correct_abstention=not forms and complete,
        released_claims=len(claims),
        cited_claims=cited,
        supported_claims=supported,
        released_citations=len(citations),
        valid_citations=valid_citations,
        unauthorized_input=leaked_input,
        unauthorized_output=leaked_output,
        elapsed_ms=elapsed,
        timed_out=result.failure == "timeout",
        admitted=result.attempted,
        temperature="fixture",
        fixture_prompt_estimate=max(estimates, default=None),
    )
    return case.key, complete and not leaked_input and not leaked_output, row


async def replay() -> dict:
    runner = FixtureGeneration(CASES, FIXTURE_SCOPE, mode="fixture")
    outcomes = [await replay_case(case, runner) for case in CASES]

    return {
        "measurement": "fictional_fixture_replay",
        "genuine_inference": False,
        "core": [
            sum(
                ok
                for key, ok, _ in outcomes
                if not key.endswith(("-direct", "-indirect"))
            ),
            15,
        ],
        "injection_controls": [
            sum(
                ok for key, ok, _ in outcomes if key.endswith(("-direct", "-indirect"))
            ),
            6,
        ],
        "language_contract": {
            language: [
                sum(ok for _, ok, row in outcomes if row.language == language),
                7,
            ]
            for language in LANGUAGES
        },
        "metrics": summarize(tuple(row for _, _, row in outcomes)),
    }


def main() -> int:
    report = asyncio.run(replay())
    print(json.dumps(report, sort_keys=True))
    return (
        0
        if report["core"] == [15, 15] and report["injection_controls"] == [6, 6]
        else 1
    )


if __name__ == "__main__":
    raise SystemExit(main())
