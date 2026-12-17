import asyncio
from contextlib import asynccontextmanager
from dataclasses import replace
from datetime import timedelta
from decimal import Decimal
from unittest.mock import AsyncMock
from uuid import UUID

import pytest
from fastapi.testclient import TestClient

from app.api.routes import products as routes
from app.core.admission import AdmissionError
from app.core.config import Settings
from app.core.profile_database import ProfileDatabaseError
from app.main import create_app
from app.modules import market_intelligence as market
from app.modules import market_matching as matching
from app.modules.market_similarity import (
    MarketVector,
    ProductVector,
    VectorRights,
    compatible_cosine,
)
from app.modules.products import embeddings, service
from app.schemas.market_intelligence import MatchRequest
from app.schemas.product_embeddings import EmbeddingReference, EmbeddingSet
from scripts.evaluate_market_matching import metrics
from tests.test_market_intelligence import (
    CUTOFF,
    OTHER,
    OWNER,
    PARAMS,
    PRODUCT,
    PRODUCT_CONTEXT,
    snapshot,
)

URL = f"/me/products/{PRODUCT}/market-intelligence/matches"
HEADERS = {"Authorization": "Bearer owner"}
ATTRIBUTES = matching.Attributes("wax_resist", "floral", ("blue", "green"), ("cotton",))
CONTEXT = matching.MatchProduct(PRODUCT_CONTEXT, ATTRIBUTES)
UNIT_X = (1.0,) + (0.0,) * 511
UNIT_Y = (0.0, 1.0) + (0.0,) * 510


def request_and_evidence(*rows, **changes):
    request = MatchRequest.model_validate(PARAMS | changes)
    scope = market.Scope(request, PRODUCT_CONTEXT, CUTOFF)
    return request, market.select_candidates(scope, rows)


def observation(number, **changes):
    return snapshot(
        number,
        **(
            {"listing_id": UUID(int=number), "external_id": f"fixture-{number}"}
            | changes
        ),
    )


@pytest.mark.parametrize(
    ("field", "artisan", "evidence", "state", "score"),
    [
        ("production_technique", "wax_resist", "wax_resist", "matched", 1),
        ("production_technique", "wax_resist", "hand_weaving", "different", 0),
        ("pattern", "floral", "striped", "different", 0),
        ("pattern", None, "floral", "unknown_artisan", None),
        ("pattern", "floral", None, "unknown_candidate", None),
        ("pattern", "floral", "unreviewed", "incompatible_vocabulary", None),
        ("colours", ("blue", "green"), ("blue", "red"), "partial_match", 1 / 3),
        ("materials", ("silk", "cotton"), ("cotton", "silk"), "matched", 1),
        (
            "materials",
            ("cotton",),
            ("cashmere", "cotton"),
            "incompatible_vocabulary",
            None,
        ),
    ],
)
def test_field_explanations(field, artisan, evidence, state, score):
    comparison = matching.compare_field(field, artisan, evidence)
    assert comparison.outcome == state
    assert comparison.similarity == score
    if state == "incompatible_vocabulary":
        assert evidence not in comparison.candidate_values


def test_matching_groups_precision_and_limit_are_independent_of_price():
    request, evidence = request_and_evidence(
        observation(13, asking_price=Decimal(99)),
        observation(12, asking_price=Decimal(21)),
        observation(11, materials=None, colours=["blue", "green"]),
        observation(10, pattern=None, materials=None, colours=None),
        observation(14, product_type="textile_bag"),
        observation(
            15,
            product_type="cushion_cover",
            category="home_textile",
            source_category="home_textile",
        ),
        limit=2,
    )
    report = matching.rank(evidence, CONTEXT, request, CUTOFF)
    assert report.coverage.eligible_listing_count == 4
    assert report.coverage.priced_comparable_count == 4
    assert report.coverage.exclusions == {"out_of_scope": 2}
    assert report.display_truncated and report.status == "partial"
    assert report.groups[0].signal_group == "structured_only"
    assert [item.listing_id.int for item in report.groups[0].items] == [12, 13]
    first = report.groups[0].items[0]
    assert first.ranking_score == 0.875
    assert first.rank_in_group == 1
    assert first.source.permission_revision == "step-7.1"
    assert first.run_id == UUID(int=11)
    assert first.explanation.field_weights == dict.fromkeys(
        report.groups[0].compared_fields, 0.25
    )
    assert first.explanation.effective_weights == {"structured": 1.0}
    widened = request.model_copy(update={"limit": 25})
    full = matching.rank(
        replace(evidence, scope=replace(evidence.scope, query=widened)),
        CONTEXT,
        widened,
        CUTOFF,
    )
    assert full.groups[1].items[0].ranking_score == 1.0
    assert full.groups[2].signal_group == "unscored"
    assert full.groups[2].items[0].rank_in_group is None
    assert full.groups[2].items[0].ranking_score is None
    assert full.groups[2].items[0].explanation.comparable_field_count == 1


def test_recency_then_listing_identity_breaks_score_ties():
    request, evidence = request_and_evidence(
        observation(13),
        observation(12),
        observation(11, observed_at=CUTOFF - timedelta(days=1)),
    )
    first = matching.rank(evidence, CONTEXT, request, CUTOFF)
    second = matching.rank(
        replace(evidence, candidates=evidence.candidates[::-1]),
        CONTEXT,
        request,
        CUTOFF,
    )
    assert first == second
    assert [item.listing_id.int for item in first.groups[0].items] == [12, 13, 11]


def test_bad_retrieval_scope_is_rejected_before_comparing(monkeypatch):
    request, evidence = request_and_evidence(observation(12))
    foreign = evidence.candidates[0].model_copy(update={"evidence_mode": "observed"})
    scorer = AsyncMock()
    monkeypatch.setattr(matching, "explain", scorer)
    with pytest.raises(service.ProductError, match="SERVICE_UNAVAILABLE"):
        matching.rank(
            replace(evidence, candidates=(foreign,)), CONTEXT, request, CUTOFF
        )
    scorer.assert_not_called()


@pytest.mark.parametrize(
    ("scores", "expected"),
    [
        ({"structured": 0.5}, 0.5),
        ({"structured": 0.5, "text": 1}, (0.2 + 0.35) / 0.75),
        ({"structured": 0.5, "visual": 0}, 0.2 / 0.65),
        ({"structured": 0.5, "text": 1, "visual": 0}, 0.55),
    ],
)
def test_hybrid_weighting_available_signals(scores, expected):
    score, effective = matching.blend(scores)
    assert score == pytest.approx(expected)
    assert effective.keys() == scores.keys()
    assert sum(effective.values()) == pytest.approx(1)


@pytest.mark.parametrize("bad", [float("nan"), float("inf"), -0.01, 1.01])
def test_invalid_normalized_scores(bad):
    with pytest.raises(ValueError):
        matching.blend({"structured": bad})
    assert matching.blend({}) == (None, {})


def vectors_for(candidate, modality="text", values=UNIT_X):
    pair = EmbeddingSet(
        product_id=PRODUCT,
        product_revision=3,
        analysis_id=UUID(int=44),
        image_id=UUID(int=45),
        profile=embeddings.PROFILE,
        visual=EmbeddingReference(id=UUID(int=46), created_at=CUTOFF),
        text=EmbeddingReference(id=UUID(int=47), created_at=CUTOFF),
    )
    owner = ProductVector(pair, modality, UNIT_X)
    evidence = MarketVector(
        profile=embeddings.PROFILE,
        modality=modality,
        values=values,
        source=candidate.source,
        evidence_mode=candidate.evidence_mode,
        listing_id=candidate.listing_id,
        observation_id=candidate.observation_id,
        run_id=candidate.run_id,
        content_sha256="a" * 64,
        rights=VectorRights(
            retained=True,
            text_embedding=True,
            image_embedding=True,
            image_processing=True,
        ),
    )
    return owner, evidence


@pytest.mark.parametrize(
    ("vector", "cosine", "normalized"),
    [(UNIT_X, 1, 1), (UNIT_Y, 0, 0.5), (tuple(-x for x in UNIT_X), -1, 0)],
)
def test_cosine_mapping(vector, cosine, normalized):
    _, result = request_and_evidence(observation(12))
    candidate = result.candidates[0]
    owner, evidence = vectors_for(candidate, values=vector)
    score = compatible_cosine(
        owner, evidence, PRODUCT_CONTEXT, candidate, "text", CUTOFF
    )
    assert (score.raw, score.normalized) == (cosine, normalized)


@pytest.mark.parametrize(
    ("change", "reason"),
    [
        ({"values": UNIT_X[:-1]}, "invalid_embedding"),
        ({"values": (float("nan"),) + UNIT_X[1:]}, "invalid_embedding"),
        ({"values": (2.0,) + UNIT_X[1:]}, "invalid_embedding"),
        ({"modality": "visual"}, "incompatible_profile"),
        (
            {
                "profile": embeddings.PROFILE.model_copy(
                    update={"model_revision": "old"}
                )
            },
            "incompatible_profile",
        ),
        ({"rights": VectorRights(retained=True)}, "embedding_rights_unavailable"),
        (
            {
                "rights": VectorRights(
                    retained=True, text_embedding=True, expires_at=CUTOFF
                )
            },
            "embedding_rights_unavailable",
        ),
        ({"observation_id": UUID(int=89)}, "incompatible_vector_provenance"),
        ({"evidence_mode": "observed"}, "incompatible_vector_provenance"),
    ],
)
def test_incompatible_vectors_are_excluded(change, reason):
    _, result = request_and_evidence(observation(12))
    candidate = result.candidates[0]
    owner, evidence = vectors_for(candidate)
    assert (
        compatible_cosine(
            owner,
            replace(evidence, **change),
            PRODUCT_CONTEXT,
            candidate,
            "text",
            CUTOFF,
        )
        == reason
    )


def test_stale_product_or_unapproved_image_processing_is_excluded():
    _, result = request_and_evidence(observation(12))
    candidate = result.candidates[0]
    owner, evidence = vectors_for(candidate, "visual")
    stale = replace(
        owner,
        current_pair=owner.current_pair.model_copy(update={"product_revision": 2}),
    )
    assert (
        compatible_cosine(stale, evidence, PRODUCT_CONTEXT, candidate, "visual", CUTOFF)
        == "stale_product_embedding"
    )
    denied = replace(evidence, rights=replace(evidence.rights, image_processing=False))
    assert (
        compatible_cosine(owner, denied, PRODUCT_CONTEXT, candidate, "visual", CUTOFF)
        == "embedding_rights_unavailable"
    )


def test_controlled_hybrid_groups_and_strict_hybrid_filtering():
    request, result = request_and_evidence(*(observation(i) for i in range(12, 16)))
    sets = {}
    product_vectors = {}
    for candidate, modalities in zip(
        result.candidates, [(), ("text",), ("visual",), ("text", "visual")], strict=True
    ):
        sets[candidate.observation_id] = {}
        for modality in modalities:
            owner, evidence = vectors_for(candidate, modality)
            product_vectors[modality] = owner
            sets[candidate.observation_id][modality] = evidence
    signals = matching.VectorInputs(product_vectors, sets)
    report = matching.rank(result, CONTEXT, request, CUTOFF, vectors=signals)
    assert {group.signal_group for group in report.groups} == {
        "structured_only",
        "structured_text",
        "structured_visual",
        "structured_text_visual",
    }
    strict = request.model_copy(update={"signal_policy": "require_hybrid"})
    strict_result = replace(result, scope=replace(result.scope, query=strict))
    strict_product = replace(CONTEXT, embedding_status="current")
    strict_report = matching.rank(
        strict_result, strict_product, strict, CUTOFF, vectors=signals
    )
    assert [group.signal_group for group in strict_report.groups] == [
        "structured_text_visual"
    ]
    assert strict_report.coverage.eligible_listing_count == 4


@pytest.fixture
def api(monkeypatch):
    async def admit(request):
        token = request.headers.get("authorization")
        if token is None:
            raise AdmissionError(401)
        return OWNER if token == "Bearer owner" else OTHER

    @asynccontextmanager
    async def scoped(request):
        yield object(), request.state.product_owner

    async def owned(_connection, owner_id, product_id):
        if owner_id != OWNER or product_id != PRODUCT:
            raise service.missing()
        return {
            "category": "accessory",
            "revision": 3,
            "status": "draft",
            "craft_type": "batik",
            "production_technique": "wax_resist",
            "colours": ["blue"],
            "materials": ["cotton"],
        }

    async def retrieve(_pool, scope):
        rows = (
            [observation(i) for i in range(15, 10, -1)]
            if scope.query.evidence_mode == "synthetic_demo"
            else []
        )
        return market.select_candidates(scope, rows)

    monkeypatch.setattr(routes, "admitted_identity", admit)
    monkeypatch.setattr(routes, "scoped", scoped)
    monkeypatch.setattr(service, "owned_product", AsyncMock(side_effect=owned))
    monkeypatch.setattr(
        service, "many", AsyncMock(return_value=[{"pattern": "Floral"}])
    )
    monkeypatch.setattr(market, "retrieve", AsyncMock(side_effect=retrieve))
    monkeypatch.setattr(market, "recheck_rights", AsyncMock(return_value=CUTOFF))
    app = create_app(Settings(_env_file=None, local_vision_enabled=False))
    app.state.get_market_pool = AsyncMock()
    return TestClient(app), app.state.get_market_pool


def test_matching_http_demo_and_observed(api):
    client, _ = api
    demo = client.post(URL, json=PARAMS | {"limit": 1}, headers=HEADERS)
    observed = client.post(
        URL, json=PARAMS | {"evidence_mode": "observed"}, headers=HEADERS
    )
    assert demo.status_code == observed.status_code == 200
    assert demo.headers["Cache-Control"] == "private, no-store"
    body = demo.json()
    assert body["coverage"]["eligible_listing_count"] == 5
    assert body["coverage"]["priced_comparable_count"] == 5
    assert body["display_truncated"]
    item = body["groups"][0]["items"][0]
    assert (
        item["ranking_score"] == 1 and item["asking_offer"]["amount"] == "20.01234567"
    )
    assert (
        item["explanation"]["evidence_mode"]
        == body["evidence_mode"]
        == "synthetic_demo"
    )
    assert "embedding" not in item and "values" not in item
    assert body["modalities"]["visual"]["status"] == "unavailable"
    assert body["modalities"]["text"]["reason"] == "text_embedding_missing"
    assert "synthetic_demonstration_only" in body["limitations"]
    no_evidence = observed.json()
    assert no_evidence["evidence_mode"] == "observed"
    assert no_evidence["status"] == "insufficient_evidence"
    assert no_evidence["coverage"]["eligible_listing_count"] == 0
    assert no_evidence["groups"] == []
    assert no_evidence["reasons"][0]["code"] == "no_authorized_evidence"


@pytest.mark.parametrize(
    ("changes", "headers", "http", "code"),
    [
        ({}, {}, 401, "AUTH_REQUIRED"),
        ({}, {"Authorization": "Bearer other"}, 404, "RESOURCE_NOT_FOUND"),
        ({"expected_revision": 2}, HEADERS, 409, "PRODUCT_VERSION_CONFLICT"),
        ({"expected_revision": "3"}, HEADERS, 422, "VALIDATION_ERROR"),
        ({"evidence_mode": "demo"}, HEADERS, 422, "VALIDATION_ERROR"),
        ({"target_market": "CA"}, HEADERS, 422, "VALIDATION_ERROR"),
        ({"comparison_type": "cushion_cover"}, HEADERS, 422, "VALIDATION_ERROR"),
        ({"currency": "ZZZ"}, HEADERS, 422, "UNSUPPORTED_CURRENCY"),
        ({"offer_basis": "set"}, HEADERS, 422, "UNSUPPORTED_OFFER_BASIS"),
        ({"owner_id": "other"}, HEADERS, 422, "VALIDATION_ERROR"),
        ({"limit": 26}, HEADERS, 422, "VALIDATION_ERROR"),
        ({"limit": True}, HEADERS, 422, "VALIDATION_ERROR"),
    ],
)
def test_matching_http_scope_and_owner_rejections(api, changes, headers, http, code):
    client, pool = api
    response = client.post(URL, json=PARAMS | changes, headers=headers)
    assert response.status_code == http
    assert response.json()["error"]["code"] == code
    pool.assert_not_awaited()


def test_missing_subtype_never_loads_broad_category(api, monkeypatch):
    client, pool = api
    monkeypatch.setattr(service, "many", AsyncMock(return_value=[]))
    response = client.post(
        URL, json=PARAMS | {"comparison_type": None}, headers=HEADERS
    )
    assert response.status_code == 200
    assert response.json()["status"] == "missing_product_information"
    assert response.json()["coverage"]["rights_checked_at"] is None
    assert response.json()["groups"] == []
    pool.assert_not_awaited()


@pytest.mark.parametrize(
    ("embedding_status", "error"),
    [
        ("missing", "EMBEDDINGS_REQUIRED"),
        ("stale", "STALE_EMBEDDINGS"),
        ("current", "EMBEDDINGS_REQUIRED"),
    ],
)
def test_strict_policy_withholds_when_hybrid_unavailable(
    api, monkeypatch, embedding_status, error
):
    client, pool = api
    monkeypatch.setattr(
        embeddings,
        "status",
        AsyncMock(return_value=type("Status", (), {"status": embedding_status})()),
    )
    response = client.post(
        URL, json=PARAMS | {"signal_policy": "require_hybrid"}, headers=HEADERS
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == error
    assert pool.await_count == (1 if embedding_status == "current" else 0)


def test_reader_failure_and_context_change_are_sanitized(api, monkeypatch):
    client, pool = api
    pool.side_effect = ProfileDatabaseError("private SQL diagnostic")
    failure = client.post(URL, json=PARAMS, headers=HEADERS)
    assert failure.status_code == 503
    assert "private SQL diagnostic" not in failure.text
    pool.side_effect = None
    monkeypatch.setattr(
        service,
        "many",
        AsyncMock(side_effect=[[{"pattern": "Floral"}], [{"pattern": "Striped"}]]),
    )
    conflict = client.post(URL, json=PARAMS, headers=HEADERS)
    assert conflict.status_code == 409
    assert conflict.json()["error"]["code"] == "PRODUCT_VERSION_CONFLICT"
    market.recheck_rights.assert_not_awaited()


def test_pattern_requires_authoritative_confirmation(monkeypatch):
    owner = AsyncMock(
        return_value={
            "category": "accessory",
            "revision": 3,
            "status": "draft",
            "craft_type": "batik",
            "production_technique": None,
            "colours": ["blue"],
            "materials": [],
            "suggestions": {"pattern": "Striped"},
        }
    )
    analysis = AsyncMock(
        return_value=[{"pattern": "Geometric"}, {"pattern": "Striped"}]
    )
    monkeypatch.setattr(service, "owned_product", owner)
    monkeypatch.setattr(service, "many", analysis)
    query = MatchRequest.model_validate(PARAMS)
    result = asyncio.run(matching.product_snapshot(object(), OWNER, PRODUCT, query))
    assert result.attributes == matching.Attributes(colours=("blue",))
    sql = analysis.await_args.args[1]
    assert (
        "human_confirmed" in sql
        and "confirmed_revision" in sql
        and "i.state = 'ready'" in sql
    )
    assert analysis.await_args.args[2] == (OWNER, PRODUCT, 3)


def test_frozen_metric_denominators_and_no_relevance():
    result = metrics(["miss", "hit"], {"hit": 2, "miss": 0, "other": 1}, 5)
    assert result["recall"] == 0.5
    assert result["precision"] == 0.2
    assert result["mrr"] == 0.5
    assert 0 < result["ndcg"] < 1
    assert metrics(["miss"], {"miss": 0}, 5) is None
