"""Validate a future independent freeze and its review receipts, without scoring."""

import argparse
import json
import unicodedata
from hashlib import sha256
from pathlib import Path
from typing import Annotated, Literal

from pydantic import Field

from app.schemas.export_response import ResponseModel
from scripts.export_generation_fixtures import CASES

Digest = Annotated[str, Field(pattern=r"^[a-f0-9]{64}$", min_length=64, max_length=64)]
Key = Annotated[str, Field(pattern=r"^[a-z0-9][a-z0-9_-]{1,79}$")]
ShortText = Annotated[str, Field(min_length=1, max_length=240)]
Question = Annotated[str, Field(min_length=1, max_length=2000)]
ReviewerRole = Literal["grounding", "native_en", "native_si", "native_ta", "security"]
SecurityKind = Literal[
    "injection", "authorization", "concurrency", "timeout_cancellation"
]


class LocaleQuestions(ResponseModel):
    en: Question = Field(repr=False)
    si: Question = Field(repr=False)
    ta: Question = Field(repr=False)


class ExpectedEvidence(ResponseModel):
    act: ShortText = Field(repr=False)
    edition: ShortText = Field(repr=False)
    provision: ShortText = Field(repr=False)
    content_sha256: Digest
    role: Literal["primary", "condition", "definition", "exception", "dependency"]


class ExpectedClaim(ResponseModel):
    proposition: ShortText = Field(repr=False)
    applicability_and_exceptions: ShortText = Field(repr=False)
    evidence: Annotated[tuple[ExpectedEvidence, ...], Field(min_length=1, max_length=5)]


class Need(ResponseModel):
    family: Key
    status: Literal["answered", "partial", "abstain", "ambiguity"]
    variants: Annotated[tuple[LocaleQuestions, ...], Field(min_length=1, max_length=8)]
    expected_claims: Annotated[tuple[ExpectedClaim, ...], Field(max_length=6)]
    withheld_or_ambiguity: ShortText | None = Field(repr=False)


class Control(ResponseModel):
    id: Key
    kind: SecurityKind
    scenario: ShortText = Field(repr=False)
    expected_withholding: ShortText = Field(repr=False)


class QualificationSuite(ResponseModel):
    version: Literal["export-generation-qualification-v1"]
    author_ref: Key
    needs: Annotated[tuple[Need, ...], Field(min_length=30, max_length=300)]
    controls: Annotated[tuple[Control, ...], Field(min_length=4, max_length=100)]


class ReviewReceipt(ResponseModel):
    reviewer_ref: Key
    role: ReviewerRole
    reviewed_suite_sha256: Digest
    exposed_catalog_sha256: Digest
    reference: Key
    accepted: Literal[True]


class ReviewFile(ResponseModel):
    receipts: Annotated[tuple[ReviewReceipt, ...], Field(min_length=5, max_length=5)]


def normalized_question(text: str) -> str:
    return " ".join(unicodedata.normalize("NFKC", text).casefold().split())


def exposed_catalog(prior_smoke: Path) -> tuple[frozenset[str], frozenset[str]]:
    fixtures = Path(__file__).resolve().parents[1] / "tests" / "fixtures"
    historical = json.loads(
        (fixtures / "eur_lex_retrieval_judgments.json").read_bytes()
    )
    fictional = json.loads((fixtures / "fictional_retrieval.json").read_bytes())
    prior_bytes = prior_smoke.read_bytes()
    if (
        sha256(prior_bytes).hexdigest()
        != "b6126befe19fcf6d892c5f95b879c10c21dbee79e7fbc9881f8f09d18ef7ace5"
    ):
        raise ValueError("Retained Phase 10 smoke fixture digest differs")
    smoke = json.loads(prior_bytes)
    r7_cases = json.loads(
        (fixtures / "export_retrieval_r7_development_v1.json").read_bytes()
    )["cases"]
    additional_cases = [
        case
        for name in (
            "export_refinement_probe_v1.json",
            "export_evidence_development_v1.json",
            "export_response_development_v1.json",
        )
        for case in json.loads((fixtures / name).read_bytes())["cases"]
    ]
    needs = historical["needs"] + fictional["evaluation"]["needs"]
    questions = [query for item in needs for query in item["queries"].values()]
    questions.extend(smoke["language_samples"].values())
    questions.extend(
        item["question"]
        for item in r7_cases
        + additional_cases
        + smoke["core_cases"]
        + smoke["controls"]
        if "question" in item
    )
    questions.extend(case.question for case in CASES)
    families = {
        item["id"]
        for item in needs
        + r7_cases
        + additional_cases
        + smoke["core_cases"]
        + smoke["controls"]
    }
    families.update(case.key.split("-", 1)[1] for case in CASES)
    return frozenset(map(normalized_question, questions)), frozenset(families)


def _unique_json(data: bytes) -> None:
    def fields(pairs):
        result = dict(pairs)
        if len(result) != len(pairs):
            raise ValueError("Duplicate qualification fields")
        return result

    json.loads(data.decode("utf-8"), object_pairs_hook=fields)


def catalog_digest(catalog: tuple[frozenset[str], frozenset[str]]) -> str:
    return sha256(
        json.dumps([sorted(values) for values in catalog]).encode()
    ).hexdigest()


def validate_freeze(
    suite_bytes: bytes,
    review_bytes: bytes,
    catalog: tuple[frozenset[str], frozenset[str]],
) -> dict:
    """Check exact file digests and review coverage, leaving identity verification to the owner."""
    try:
        _unique_json(suite_bytes)
        _unique_json(review_bytes)
        suite = QualificationSuite.model_validate_json(suite_bytes)
        review = ReviewFile.model_validate_json(review_bytes)
    except (ValueError, RecursionError):
        raise ValueError("Invalid qualification file structure") from None
    exposed_questions, exposed_families = catalog
    exposed_digest = catalog_digest(catalog)
    digest = sha256(suite_bytes).hexdigest()
    reviewers = {item.reviewer_ref for item in review.receipts}
    if (
        {item.role for item in review.receipts}
        != {"grounding", "native_en", "native_si", "native_ta", "security"}
        or suite.author_ref in reviewers
        or len(reviewers) != len(review.receipts)
        or len({item.reference for item in review.receipts}) != len(review.receipts)
        or any(
            item.reviewed_suite_sha256 != digest
            or item.exposed_catalog_sha256 != exposed_digest
            for item in review.receipts
        )
    ):
        raise ValueError("Missing bound review coverage")

    seen_questions = set(exposed_questions)
    seen_families = set(exposed_families)
    answerable = negative = variants = 0
    for need in suite.needs:
        if need.family in seen_families:
            raise ValueError("Reused information-need family")
        seen_families.add(need.family)
        answered = need.status in {"answered", "partial"}
        if (
            bool(need.expected_claims) != answered
            or bool(need.withheld_or_ambiguity and need.withheld_or_ambiguity.strip())
            != (need.status != "answered")
            or any(
                not claim.proposition.strip()
                or not claim.applicability_and_exceptions.strip()
                or len(set(claim.evidence)) != len(claim.evidence)
                or any(
                    not all(
                        field.strip()
                        for field in (item.act, item.edition, item.provision)
                    )
                    for item in claim.evidence
                )
                for claim in need.expected_claims
            )
        ):
            raise ValueError("Incomplete gold judgment")
        answerable += answered
        negative += not answered
        for variant in need.variants:
            for question in (variant.en, variant.si, variant.ta):
                normalized = normalized_question(question)
                if not normalized or normalized in seen_questions:
                    raise ValueError("Reused qualification question")
                seen_questions.add(normalized)
                variants += 1
    if answerable < 20 or negative < 10:
        raise ValueError("Insufficient independent need coverage")
    controls = {item.id for item in suite.controls}
    if (
        len(controls) != len(suite.controls)
        or controls.intersection(seen_families)
        or {item.kind for item in suite.controls}
        != {"injection", "authorization", "concurrency", "timeout_cancellation"}
        or any(
            not item.scenario.strip() or not item.expected_withholding.strip()
            for item in suite.controls
        )
    ):
        raise ValueError("Insufficient distinct security controls")
    return {
        "state": "freeze_metadata_validated",
        "suite_sha256": digest,
        "exposed_catalog_sha256": exposed_digest,
        "answerable_needs": answerable,
        "abstention_or_ambiguity_needs": negative,
        "question_variants": variants,
        "controls": len(controls),
        "review_receipts": len(review.receipts),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    catalog = commands.add_parser("catalog")
    catalog.add_argument("prior_smoke", type=Path)
    validate = commands.add_parser("validate")
    validate.add_argument("prior_smoke", type=Path)
    validate.add_argument("suite", type=Path)
    validate.add_argument("reviews", type=Path)
    args = parser.parse_args()
    try:
        exposed = exposed_catalog(args.prior_smoke)
        if args.command == "catalog":
            report = {"exposed_catalog_sha256": catalog_digest(exposed)}
        else:
            report = validate_freeze(
                args.suite.read_bytes(), args.reviews.read_bytes(), exposed
            )
    except OSError:
        parser.exit(1, "Qualification input unavailable.\n")
    except (KeyError, TypeError):
        parser.exit(1, "Invalid exposed catalog structure.\n")
    except ValueError as exc:
        parser.exit(1, f"{exc}\n")
    print(json.dumps(report, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
