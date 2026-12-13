import json
import math
from contextlib import nullcontext
from types import SimpleNamespace

import pytest
from pydantic import ValidationError

from app.modules.export_query import ExportQuery, plan_query
from app.modules.export_references import parse_references
from app.modules.r7_evaluation import IndependentSuite, check_overlap, provision_metrics
from app.modules.retrieval_evaluation import LexicalIndex
from scripts import evaluate_r7_retrieval as runner
from scripts.evaluate_r7_retrieval import independent, rank_candidates


@pytest.mark.parametrize(
    ("text", "act", "locator", "paragraph"),
    [
        ("෧෦෦෭/෨෦෧෧ වගන්තිය ෧", "32011R1007", "Article 1", None),
        ("௨௦௨௩/௯௮௮ பிரிவு ௧(௨)", "32023R0988", "Article 1", "2"),
        ("２０２３/９８８ Article １(２)", "32023R0988", "Article 1", "2"),
        ("1007/2012 Article 1", "32012R1007", "Article 1", None),
    ],
)
def test_decimal_act_resolution_retains_character_spans(text, act, locator, paragraph):
    document, provision = parse_references(text)
    assert (document.document, provision.locator, provision.paragraph) == (
        act,
        locator,
        paragraph,
    )
    assert [text[ref.start : ref.end] for ref in (document, provision)] == [
        document.raw,
        provision.raw,
    ]


def test_candidate_inflection_is_whole_phrase_and_preserves_semantic_input():
    question = "label நார் கலவையை?"
    query = ExportQuery(question=question, response_language="en")
    baseline = plan_query(query)
    candidate = plan_query(query, r7_terminology=True)
    assert baseline.aliases == ()
    assert candidate.aliases == ("fibre composition",)
    assert candidate.original == candidate.normalized == question
    assert (candidate.script, candidate.response_language) == ("mixed", "en")
    assert (
        plan_query(ExportQuery(question="நார் கலவையைப்"), r7_terminology=True).aliases
        == ()
    )


def test_candidate_promotes_only_resolved_provisions_and_preserves_first_parent():
    def parent(edition, locator):
        return SimpleNamespace(parent=SimpleNamespace(edition=edition, locator=locator))

    result = SimpleNamespace(
        candidates=(
            parent("edition-a", "Article 1"),
            parent("edition-b", "Article 1"),
            parent("edition-b", "Article 1"),
            parent("edition-b", "Article 2"),
        )
    )
    assert rank_candidates(result, [], candidate=False) == [
        "edition-a:Article 1",
        "edition-b:Article 1",
        "edition-b:Article 1",
        "edition-b:Article 2",
    ]
    assert rank_candidates(
        result, ["unverified:Article 1", "edition-b:Article 2"], candidate=True
    ) == ["edition-b:Article 2", "edition-a:Article 1", "edition-b:Article 1"]


def test_manually_reconciled_unique_recall_precision_and_graded_discount():
    grades = {"enacted:Article 1": 1, "enacted:Article 2": 2}
    keys = [
        "older:Article 1",
        "enacted:Article 1",
        "enacted:Article 1",
        "enacted:Article 2",
    ]
    expected_dcg = 1 / math.log2(3) + 3 / 2
    expected_idcg = 3 + 1 / math.log2(3)
    assert provision_metrics(keys, grades, exhaustive=True) == {
        "recall@1": 0,
        "recall@3": 1,
        "recall@5": 1,
        "mrr@5": 0.5,
        "precision@5": 0.4,
        "ndcg@5": pytest.approx(expected_dcg / expected_idcg),
    }
    assert "precision@5" not in provision_metrics(keys, grades)


def test_exhaustive_negative_has_precision_without_recall_or_ndcg():
    assert provision_metrics(["edition:Article 1"], {}, exhaustive=True) == {
        "precision@5": 0.0
    }


def test_independent_unicode_ablation_keeps_provisions_beyond_first_five_parents():
    target = "edition:Article 2"
    index = LexicalIndex(
        [("edition:Article 1", "cotton label")] * 5 + [(target, "cotton")]
    )
    legacy = [key for key, _ in index.rank("cotton label")]
    independent = [key for key, _ in index.rank("cotton label", limit=None)]
    assert len(legacy) == 5 and target not in legacy
    assert provision_metrics(independent, {target: 2})["mrr@5"] == 0.5


def test_summary_keeps_negative_controls_out_of_relevance_denominators():
    def row(language, ranking, grades):
        return {
            "language": language,
            "negative_control": not grades,
            "channels": {
                "hybrid": {
                    "count": len(ranking),
                    "metrics": provision_metrics(ranking, grades, exhaustive=True),
                }
            },
        }

    relevant = {"edition:Article 1": 2}
    summary = runner.summary(
        [
            row("en", ["edition:Article 1"], relevant),
            row("ta", ["edition:Article 1"], {}),
            row("ta", [], relevant),
        ]
    )["hybrid"]
    assert summary["overall"]["recall@5"] == 0.5
    assert summary["overall"]["denominators"] == {
        "recall@1": 2,
        "recall@3": 2,
        "recall@5": 2,
        "mrr@5": 2,
        "precision@5": 3,
        "ndcg@5": 2,
    }
    assert summary["ta"]["relevance_scored"] == 1
    assert summary["ta"]["negative_control_candidate_counts"] == {1: 1}


def test_partial_reference_resolution_cannot_promote_a_provision(monkeypatch):
    question = "Regulation 1007/2011 Article 1 and Article 2(999)"
    case = runner.Case("case", "en", question, {}, False)
    parents = {}
    reference = parse_references(question)[1]
    store = SimpleNamespace(
        connection=SimpleNamespace(
            execute=lambda _: None,
            transaction=nullcontext,
        )
    )
    monkeypatch.setattr(
        runner.EvidenceIndex, "verified", lambda *_: SimpleNamespace(parents=parents)
    )
    monkeypatch.setattr(
        runner,
        "resolve",
        lambda *_: (
            [SimpleNamespace(edition="edition", reference=reference, parent_ids=(1,))],
            [SimpleNamespace(reason="PROVISION_UNAVAILABLE")],
        ),
    )
    ranking, issues, _ = runner.exact_ranking(store, case, parents)
    assert ranking == []
    assert issues == ["PROVISION_UNAVAILABLE"]


@pytest.fixture
def schema_example():
    # Structural example for unit tests. These placeholders make no review claim.
    cases = [
        {
            "id": lang,
            "language": lang,
            "question": text,
            "coverage": ["exact-reference"],
            "applicability": "Fixture-only applicability.",
            "expected_decision": "answered",
            "judgments": [
                {"edition": "02011R1007-20180215", "locator": "Article 1", "grade": 2}
            ],
        }
        for lang, text in [("en", "Article 1"), ("si", "වගන්තිය ෧"), ("ta", "பிரிவு ௧")]
    ]
    return {
        "version": "r7-independent-v1",
        "review": {
            "case_author": "test-author",
            "sinhala_reviewer": "test-si",
            "tamil_reviewer": "test-ta",
            "applicability_reviewer": "test-evidence",
            "owner_approval": "test-record",
        },
        "needs": [{"id": "test-need", "cases": cases}],
    }


def test_overlap_detects_need_family_and_normalized_question(schema_example):
    suite = IndependentSuite.model_validate(schema_example)
    check_overlap(suite, ["distinct"], ["Article 8"])
    for ids, questions in [
        (["test-need"], []),
        ([], ["ＡＲＴＩＣＬＥ １?"]),
        ([], ["பிரிவு 1"]),
    ]:
        with pytest.raises(ValueError, match="overlaps"):
            check_overlap(suite, ids, questions)


def test_freeze_digest_normalizes_line_endings(schema_example, tmp_path):
    data = json.dumps(schema_example, ensure_ascii=False, indent=2).encode()
    suite = tmp_path / "fixture-only.json"
    suite.write_bytes(data)
    _, digest = independent(suite)
    suite.write_bytes(data.replace(b"\n", b"\r\n"))
    assert independent(suite)[1] == digest
    schema_example["review"]["owner_approval"] = "different-test-record"
    suite.write_bytes(json.dumps(schema_example).encode())
    assert independent(suite)[1] != digest


def test_placeholder_review_and_freeze_hashes_cannot_qualify(
    schema_example, tmp_path, monkeypatch, capsys
):
    suite = tmp_path / "fixture-only.json"
    suite.write_text(json.dumps(schema_example), encoding="utf-8")
    monkeypatch.setattr("sys.argv", ["evaluate", "validate", "--suite", str(suite)])
    assert runner.main() == 0
    report = json.loads(capsys.readouterr().out)
    assert report["qualification_status"] == "pending_external_review_and_release_gates"
    assert report["missing_coverage"]
    monkeypatch.setattr(
        "sys.argv",
        [
            "evaluate",
            "independent",
            "--suite",
            str(suite),
            "--cpu",
            "--dataset-sha256",
            report["dataset_sha256"],
            "--implementation-sha256",
            report["implementation_sha256"],
        ],
    )
    with pytest.raises(SystemExit) as error:
        runner.main()
    assert error.value.code == 2
    assert "complete coverage" in capsys.readouterr().err


@pytest.mark.parametrize(
    "invalid",
    ["duplicate", "missing_language", "unreviewed", "wrong_edition", "missing_reasons"],
)
def test_suite_rejects_invalid_judgments(schema_example, invalid):
    cases = schema_example["needs"][0]["cases"]
    if invalid == "duplicate":
        cases[1]["question"] = "ＡＲＴＩＣＬＥ 1"
    elif invalid == "missing_language":
        cases.pop()
    elif invalid == "unreviewed":
        del schema_example["review"]["owner_approval"]
    elif invalid == "wrong_edition":
        cases[0]["judgments"][0]["edition"] = "02011R1007-20200101"
    else:
        cases[0]["expected_decision"] = "clarification_required"
    with pytest.raises(ValidationError):
        IndependentSuite.model_validate(schema_example)
