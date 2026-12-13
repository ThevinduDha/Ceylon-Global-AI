"""Edition-level retrieval judgments and metrics for independent R7 review."""

import unicodedata
from collections.abc import Iterable, Mapping
from math import fsum, log2
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.modules.export_query import ExportQuery, plan_query
from app.modules.knowledge_catalog import CANDIDATES
from app.modules.retrieval_evaluation import metrics

Language = Literal["en", "si", "ta", "mixed"]
Decision = Literal[
    "answered",
    "partial",
    "clarification_required",
    "insufficient_evidence",
    "out_of_scope",
    "service_unavailable",
]
Coverage = Literal[
    "producer-terminology",
    "retailer-terminology",
    "inflection",
    "spelling",
    "code-switching",
    "exact-reference",
    "ambiguous-reference",
    "ambiguous-product",
    "ambiguous-destination",
    "exception",
    "out-of-scope",
    "missing-evidence",
    "stale-edition",
    "revoked-grant",
    "unsupported-source",
    "injection",
]
CaseId = Annotated[str, Field(pattern=r"^[a-z0-9-]{1,60}$")]
ReviewRef = Annotated[str, Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9._/-]{0,79}$")]
Reason = Annotated[str, Field(pattern=r"^[A-Z_]{2,60}$")]
EDITIONS = {source.edition for source in CANDIDATES.values()}


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, hide_input_in_errors=True)


class Judgment(StrictModel):
    edition: str
    locator: Annotated[
        str, Field(pattern=r"^(Article [1-9][0-9]{0,2}[a-z]?|ANNEX( [IVXLCDM]+)?)$")
    ]
    grade: Literal[0, 1, 2]

    @property
    def key(self) -> str:
        return f"{self.edition}:{self.locator}"

    @model_validator(mode="after")
    def check_edition(self):
        if self.edition not in EDITIONS:
            raise ValueError("Judgments must use an approved pilot edition.")
        return self


class ReviewCase(StrictModel):
    id: CaseId
    language: Language
    question: Annotated[str, Field(min_length=1, max_length=2000, repr=False)]
    destination: Annotated[str, Field(pattern=r"^[A-Z]{2}$")] | None = None
    coverage: Annotated[list[Coverage], Field(min_length=1)]
    expected_decision: Decision
    expected_reasons: list[Reason] = Field(default_factory=list)
    # Applicability review identifies needed product facts and dependencies even
    # when the query has a retrievable provision but must abstain or clarify.
    applicability: Annotated[str, Field(min_length=1, max_length=2000, repr=False)]
    judgments: list[Judgment]
    exhaustive: bool = False

    @model_validator(mode="after")
    def check_labels(self):
        plan_query(ExportQuery(question=self.question))
        keys = [judgment.key for judgment in self.judgments]
        if (
            not question_key(self.question)
            or not self.applicability.strip()
            or len(keys) != len(set(keys))
            or len(self.coverage) != len(set(self.coverage))
            or (
                self.expected_decision in {"answered", "partial"}
                and not any(judgment.grade > 0 for judgment in self.judgments)
            )
            or (self.expected_decision != "answered" and not self.expected_reasons)
            or (
                {"revoked-grant", "stale-edition", "unsupported-source", "out-of-scope"}
                & set(self.coverage)
                and any(judgment.grade > 0 for judgment in self.judgments)
            )
        ):
            raise ValueError("Invalid relevance or applicability labels.")
        return self


class ReviewNeed(StrictModel):
    id: CaseId
    cases: Annotated[list[ReviewCase], Field(min_length=3)]

    @model_validator(mode="after")
    def check_languages(self):
        if not {"en", "si", "ta"}.issubset(case.language for case in self.cases):
            raise ValueError(
                "Group all three language versions under their shared need."
            )
        return self


class ReviewRecord(StrictModel):
    case_author: ReviewRef
    sinhala_reviewer: ReviewRef
    tamil_reviewer: ReviewRef
    applicability_reviewer: ReviewRef
    owner_approval: ReviewRef

    @model_validator(mode="after")
    def check_independence(self):
        if self.case_author.casefold() == self.applicability_reviewer.casefold():
            raise ValueError(
                "The applicability reviewer must be independent of case authorship."
            )
        return self


class IndependentSuite(StrictModel):
    version: Literal["r7-independent-v1"]
    review: ReviewRecord
    needs: Annotated[list[ReviewNeed], Field(min_length=1)]

    @model_validator(mode="after")
    def check_groups(self):
        cases = [case for need in self.needs for case in need.cases]
        ids = [case.id for case in cases]
        keys = [question_key(case.question) for case in cases]
        if (
            len({need.id for need in self.needs}) != len(self.needs)
            or len(set(ids)) != len(ids)
            or len(set(keys)) != len(keys)
        ):
            raise ValueError("Duplicate need, case or normalized query.")
        return self


def question_key(text: str) -> str:
    return "".join(
        str(unicodedata.decimal(char)) if char.isdecimal() else char
        for char in unicodedata.normalize("NFKC", text).casefold()
        if unicodedata.category(char)[0] in "LMN"
    )


def check_overlap(
    suite: IndependentSuite, known_ids: Iterable[str], known_questions: Iterable[str]
) -> None:
    ids = set(known_ids)
    keys = {question_key(text) for text in known_questions}
    if any(
        need.id in ids
        or any(
            case.id in ids or question_key(case.question) in keys for case in need.cases
        )
        for need in suite.needs
    ):
        raise ValueError("Independent suite overlaps known cases or need identifiers.")


def provision_metrics(
    ranking: Iterable[str], grades: Mapping[str, int], *, exhaustive: bool = False
) -> dict[str, float]:
    """Score the top five distinct edition/locators, with binary or graded labels."""
    positions = list(dict.fromkeys(ranking))[:5]
    relevant = {key for key, grade in grades.items() if grade > 0}
    result = metrics([(key, 0.0) for key in positions], relevant) if relevant else {}
    if exhaustive:
        result["precision@5"] = len(set(positions) & relevant) / 5
    if exhaustive and relevant:
        ideal = sorted(grades.values(), reverse=True)[:5]
        dcg = fsum(
            (2 ** grades.get(key, 0) - 1) / log2(i + 2)
            for i, key in enumerate(positions)
        )
        idcg = fsum((2**grade - 1) / log2(i + 2) for i, grade in enumerate(ideal))
        result["ndcg@5"] = dcg / idcg
    return result
