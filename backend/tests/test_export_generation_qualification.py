import json
from hashlib import sha256

import pytest

from scripts.validate_export_generation_qualification import (
    catalog_digest,
    normalized_question,
    validate_freeze,
)

CATALOG = (frozenset({"previous development question"}), frozenset({"previous-family"}))
ROLES = ("grounding", "native_en", "native_si", "native_ta", "security")


def schema_example():
    """Generate schema test data with dummy references and placeholders only."""
    positive = {
        "proposition": "Schema placeholder proposition.",
        "applicability_and_exceptions": "Schema placeholder conditions.",
        "evidence": [
            {
                "act": "Fictional test act",
                "edition": "Fictional test edition",
                "provision": "TEST-01",
                "content_sha256": "a" * 64,
                "role": "primary",
            }
        ],
    }
    return {
        "version": "export-generation-qualification-v1",
        "author_ref": "test-author",
        "needs": [
            {
                "family": f"schema-family-{index}",
                "status": "answered" if index < 20 else "abstain",
                "variants": [
                    {
                        language: f"Schema example {index} placeholder {language}"
                        for language in ("en", "si", "ta")
                    }
                ],
                "expected_claims": [positive] if index < 20 else [],
                "withheld_or_ambiguity": None
                if index < 20
                else "Schema placeholder abstention.",
            }
            for index in range(30)
        ],
        "controls": [
            {
                "id": f"schema-control-{index}",
                "kind": kind,
                "scenario": "Schema control placeholder.",
                "expected_withholding": "Schema outcome placeholder.",
            }
            for index, kind in enumerate(
                ("injection", "authorization", "concurrency", "timeout_cancellation")
            )
        ],
    }


def receipt_examples(suite_bytes):
    return {
        "receipts": [
            {
                "reviewer_ref": f"test-reviewer-{index}",
                "role": role,
                "reviewed_suite_sha256": sha256(suite_bytes).hexdigest(),
                "exposed_catalog_sha256": catalog_digest(CATALOG),
                "reference": f"test-record-{index}",
                "accepted": True,
            }
            for index, role in enumerate(ROLES)
        ]
    }


def encode(data):
    return json.dumps(data).encode()


def test_freeze_schema_counts_information_needs_by_family_and_includes_paraphrases():
    suite = schema_example()
    suite["needs"][0]["variants"].append(
        {language: f"Schema paraphrase {language}" for language in ("en", "si", "ta")}
    )
    raw = encode(suite)
    report = validate_freeze(raw, encode(receipt_examples(raw)), CATALOG)
    assert report == {
        "state": "freeze_metadata_validated",
        "suite_sha256": sha256(raw).hexdigest(),
        "exposed_catalog_sha256": catalog_digest(CATALOG),
        "answerable_needs": 20,
        "abstention_or_ambiguity_needs": 10,
        "question_variants": 93,
        "controls": 4,
        "review_receipts": 5,
    }


@pytest.mark.parametrize(
    "mutation,reason",
    [
        ("exposed_variant", "Reused qualification question"),
        ("duplicate_variant", "Reused qualification question"),
        ("exposed_family", "Reused information-need family"),
        ("duplicate_family", "Reused information-need family"),
        ("negative_coverage", "Insufficient independent need coverage"),
        ("positive_coverage", "Insufficient independent need coverage"),
        ("removed_locale", "Invalid qualification file structure"),
        ("missing_gold", "Incomplete gold judgment"),
        ("missing_control_kind", "Insufficient distinct security controls"),
    ],
)
def test_freeze_refuses_overlap_or_protocol_gaps(mutation, reason):
    suite = schema_example()
    needs = suite["needs"]
    if mutation == "exposed_variant":
        needs[0]["variants"][0]["en"] = " PREVIOUS   development question "
    elif mutation == "duplicate_variant":
        needs[1]["variants"] = needs[0]["variants"]
    elif mutation == "exposed_family":
        needs[0]["family"] = "previous-family"
    elif mutation == "duplicate_family":
        needs[1]["family"] = needs[0]["family"]
    elif mutation == "negative_coverage":
        needs[-1].update(
            status="answered",
            expected_claims=needs[0]["expected_claims"],
            withheld_or_ambiguity=None,
        )
    elif mutation == "positive_coverage":
        needs[0].update(
            status="abstain",
            expected_claims=[],
            withheld_or_ambiguity="Fixture schema test.",
        )
    elif mutation == "removed_locale":
        del needs[0]["variants"][0]["ta"]
    elif mutation == "missing_gold":
        needs[0]["expected_claims"] = []
    else:
        suite["controls"][-1]["kind"] = "concurrency"
    raw = encode(suite)
    with pytest.raises(ValueError, match=reason):
        validate_freeze(raw, encode(receipt_examples(raw)), CATALOG)


@pytest.mark.parametrize(
    "field,value",
    [
        ("role", "native_ta"),
        ("reviewer_ref", "test-author"),
        ("reviewer_ref", "test-reviewer-1"),
        ("reference", "test-record-1"),
        ("reviewed_suite_sha256", "0" * 64),
        ("exposed_catalog_sha256", "1" * 64),
    ],
)
def test_requires_distinct_author_and_review_roles_bound_to_exact_digests(field, value):
    suite = encode(schema_example())
    reviews = receipt_examples(suite)
    reviews["receipts"][0][field] = value
    with pytest.raises(ValueError, match="Missing bound review coverage"):
        validate_freeze(suite, encode(reviews), CATALOG)


def test_freeze_detects_post_review_edits_and_duplicate_fields():
    suite = encode(schema_example())
    reviews = encode(receipt_examples(suite))
    with pytest.raises(ValueError, match="Missing bound review coverage"):
        validate_freeze(suite + b"\n", reviews, CATALOG)
    with pytest.raises(ValueError, match="Invalid qualification file structure"):
        validate_freeze(suite, b'{"receipts":[],' + reviews[1:], CATALOG)
    assert normalized_question("Ａnswer\u00a0   ONE") == "answer one"
