from contextlib import asynccontextmanager
from dataclasses import replace
from datetime import timedelta
from decimal import Decimal
from unittest.mock import AsyncMock
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api.routes import products as routes
from app.core.admission import AdmissionError
from app.core.config import Settings
from app.core.profile_database import ProfileDatabaseError
from app.main import create_app
from app.modules import market_gaps as gaps
from app.modules import market_intelligence as market
from app.modules import market_matching as matching
from app.modules import market_pricing as pricing
from app.modules.products import service
from app.schemas.market_gaps import GapRequest
from tests.test_market_intelligence import (
    CUTOFF,
    OTHER,
    OWNER,
    PARAMS,
    PRODUCT,
    PRODUCT_CONTEXT,
    snapshot,
)

URL = f"/me/products/{PRODUCT}/market-intelligence/gaps"
HEADERS = {"Authorization": "Bearer owner"}
ATTRIBUTES = matching.Attributes(
    "wax_resist", "floral", ("blue", "purple"), ("cotton",)
)
PRODUCT_SNAPSHOT = gaps.GapProduct(
    pricing.PricingProduct(PRODUCT_CONTEXT, "USD", Decimal(0), Decimal(25)), ATTRIBUTES
)


def request(**changes):
    return GapRequest.model_validate(PARAMS | changes)


def scope(query):
    return market.Scope(query, PRODUCT_CONTEXT, CUTOFF)


def observation(number, **changes):
    return snapshot(
        number,
        **(
            {"listing_id": UUID(int=number), "external_id": f"fictional-{number}"}
            | changes
        ),
    )


def cohort(selected_scope, *rows, complete=True):
    result = market.select_candidates(selected_scope, rows, complete=complete)
    return gaps.CheckedCohort(result, CUTOFF)


def quantities(signal):
    return {
        metric.code: (metric.value, metric.denominator) for metric in signal.metrics
    }


def attribute_signal(findings, field, values):
    return next(
        signal
        for signal in findings
        if signal.attribute.field == field and signal.attribute.values == values
    )


def scoped_observations(selected_scope, rows):
    return [
        observation(
            i,
            market=selected_scope.query.target_market,
            currency=selected_scope.query.currency,
            evidence_mode=selected_scope.query.evidence_mode,
            product_type=subtype,
        )
        for i, subtype in enumerate(rows, 20)
    ]


def test_known_value_denominator_and_exact_combination():
    query = request()
    selected = scope(query)
    values = [
        ["blue", "purple"],
        ["blue"],
        ["purple", "red"],
        ["red"],
        ["green"],
        ["blue", "purple", "green"],
        ["blue", "purple", "unreviewed"],
        None,
    ]
    primary = cohort(
        selected, *(observation(i, colours=value) for i, value in enumerate(values, 20))
    )
    findings = gaps.attribute_findings(
        selected, PRODUCT_SNAPSHOT, primary, primary.evidence()
    )
    exact = attribute_signal(findings, "colours", ["blue", "purple"])
    assert exact.attribute.comparison == "exact_combination"
    assert exact.known_value_coverage == Decimal("0.750000")
    assert exact.unavailable_reason == "insufficient_known_attribute_coverage"
    assert quantities(exact) == {
        "known_listings": (6, 8),
        "missing_or_incompatible_listings": (2, 8),
        "matching_listings": (1, 6),
        "attribute_frequency": (None, 6),
    }
    primary = cohort(
        selected,
        *(observation(i, colours=value) for i, value in enumerate(values[:-1], 20)),
    )
    findings = gaps.attribute_findings(
        selected, PRODUCT_SNAPSHOT, primary, primary.evidence()
    )
    individual = attribute_signal(findings, "colours", ["blue"])
    exact = attribute_signal(findings, "colours", ["blue", "purple"])
    assert individual.attribute.comparison == "individual_value"
    assert quantities(individual)["attribute_frequency"] == (Decimal("0.500000"), 6)
    assert quantities(exact)["attribute_frequency"] == (Decimal("0.166667"), 6)
    assert exact.kind == "evidence"
    assert exact.explanation_code == "attribute_uncommon_in_sample"
    assert "synthetic_demonstration_only" in exact.limitations
    assert exact.action_code is None


@pytest.mark.parametrize(
    ("known", "unknown", "matches", "reason", "expected"),
    [
        (4, 0, 1, "insufficient_comparables", None),
        (4, 1, 1, "insufficient_known_attribute_coverage", None),
        (7, 2, 1, "insufficient_known_attribute_coverage", None),
        (8, 2, 1, None, "0.125000"),
        (5, 0, 1, None, "0.200000"),
        (5, 1, 2, None, "0.400000"),
        (5, 0, 0, None, "0.000000"),
    ],
)
def test_minimum_counts_coverage_and_strict_uncommon_threshold(
    known, unknown, matches, reason, expected
):
    selected = scope(request(evidence_mode="observed"))
    codes = [["blue"]] * matches + [["red"]] * (known - matches) + [None] * unknown
    evidence = cohort(
        selected,
        *(
            observation(i, evidence_mode="observed", colours=value)
            for i, value in enumerate(codes, 20)
        ),
    )
    signal = attribute_signal(
        gaps.attribute_findings(
            selected, PRODUCT_SNAPSHOT, evidence, evidence.evidence()
        ),
        "colours",
        ["blue"],
    )
    assert signal.unavailable_reason == reason
    assert quantities(signal)["attribute_frequency"] == (
        Decimal(expected) if expected is not None else None,
        known,
    )
    if expected is not None:
        if Decimal(expected) < Decimal("0.20"):
            assert signal.kind == "inferred_opportunity"
            assert signal.action_code == "investigate_customer_preferences"
        else:
            assert signal.kind == "evidence"
            assert signal.action_code is None


def test_incomplete_and_duplicate_or_stale_observations():
    selected = scope(request())
    rows = [observation(i, pattern="floral") for i in range(20, 25)]
    old = observation(
        40,
        listing_id=UUID(int=20),
        external_id="fictional-20",
        observed_at=CUTOFF - timedelta(days=5),
        pattern="striped",
    )
    stale = observation(41, observed_at=CUTOFF - timedelta(days=91))
    evidence = cohort(selected, *rows, old, stale, complete=False)
    report = gaps.analyse(
        selected.query,
        PRODUCT_SNAPSHOT,
        selected,
        evidence,
        "comparison_market_required",
    )
    assert report.coverage.eligible_listing_count == 5
    assert report.coverage.exclusions["superseded_observation"] == 1
    assert report.coverage.exclusions["stale_observation"] == 1
    attributes = [
        s for s in report.signals if s.rule_code == "attribute_differentiation"
    ]
    assert all(s.unavailable_reason == "incomplete_coverage" for s in attributes)
    assert all(quantities(s)["attribute_frequency"][0] is None for s in attributes)
    assert all(s.evidence.freshness_counts == {"recent": 5} for s in attributes)


@pytest.mark.parametrize(
    ("target", "comparison", "expected", "code"),
    [
        (
            ["batik_scarf"] * 3 + ["textile_bag"] * 2,
            ["batik_scarf"] * 4 + ["textile_bag"],
            "0.200000",
            "assortment_sample_difference",
        ),
        (
            ["batik_scarf"] * 4 + ["textile_bag"] * 2,
            ["batik_scarf"] * 5 + ["textile_bag"],
            "0.166667",
            "assortment_difference_below_threshold",
        ),
        (
            ["batik_scarf"] * 3 + ["textile_bag"] * 5 + [None] * 2,
            ["batik_scarf"] * 6 + ["textile_bag"] * 2 + [None] * 2,
            "0.375000",
            "assortment_sample_difference",
        ),
    ],
)
def test_category_assortment_uses_known_subtype_denominators(
    target, comparison, expected, code
):
    query = request(comparison_market="GBR", comparison_currency="GBP")
    selected = scope(query)
    first, second = gaps.assortment_scopes(selected, query)
    assert first.product.comparison_type is second.product.comparison_type is None
    assert first.query.comparison_type is second.query.comparison_type is None
    assert first.cutoff == second.cutoff == selected.cutoff
    evidence = (
        cohort(first, *scoped_observations(first, target)),
        cohort(second, *scoped_observations(second, comparison)),
    )
    findings = gaps.assortment_findings(selected, evidence)
    assert {finding.comparison_type for finding in findings} == {
        "batik_scarf",
        "textile_bag",
    }
    bag = next(row for row in findings if row.comparison_type == "textile_bag")
    assert bag.evidence.scope == bag.comparison_evidence.scope == "category"
    assert bag.evidence.currency == "USD" and bag.comparison_evidence.currency == "GBP"
    assert quantities(bag)["target_subtype_count"] == (
        target.count("textile_bag"),
        len(target) - target.count(None),
    )
    assert quantities(bag)["comparison_subtype_count"] == (
        comparison.count("textile_bag"),
        len(comparison) - comparison.count(None),
    )
    assert quantities(bag)["absolute_share_difference"] == (Decimal(expected), None)
    assert bag.explanation_code == code


def test_insufficient_assortment_and_currency_scope():
    query = request(comparison_market="GBR", comparison_currency="USD")
    assert (
        gaps.assortment_scopes(scope(query), query)
        == "incompatible_assortment_currency"
    )
    query = request(comparison_market="GBR", comparison_currency="GBP")
    selected = scope(query)
    first, second = gaps.assortment_scopes(selected, query)
    target = cohort(first, *scoped_observations(first, ["textile_bag"] * 5))
    other = cohort(
        second, *scoped_observations(second, ["textile_bag"] * 5 + [None] * 2)
    )
    (signal,) = gaps.assortment_findings(selected, (target, other))
    assert signal.unavailable_reason == "insufficient_known_subtype_coverage"
    assert quantities(signal)["comparison_known_subtype_listings"] == (5, 7)
    assert signal.comparison_evidence.market == "GBR"


def owner_offer(amount, **attrs):
    return {
        "amount": amount,
        "currency": "USD",
        "offer_basis": "each",
        "condition": "new",
        "tax_basis": "excluded",
    } | attrs


@pytest.mark.parametrize(
    ("offer", "changes", "explanation", "reason"),
    [
        (owner_offer("1"), {}, "below_q1", None),
        (owner_offer("2"), {}, "q1_to_q3", None),
        (owner_offer("4"), {}, "q1_to_q3", None),
        (owner_offer("5"), {}, "above_q3", None),
        (
            owner_offer("2", currency="LKR"),
            {},
            "incompatible_currency",
            "incompatible_currency",
        ),
        (
            owner_offer("2", tax_basis="included"),
            {},
            "incompatible_tax_basis",
            "incompatible_tax_basis",
        ),
        (
            owner_offer("2"),
            {"comparison_condition": None},
            "missing_comparison_condition",
            "missing_comparison_condition",
        ),
        (
            owner_offer("2"),
            {"evidence_mode": "synthetic_demo"},
            "unknown_tax_basis",
            "unknown_tax_basis",
        ),
    ],
)
def test_price_position_reuses_pricing_compatibility_and_quartiles(
    offer, changes, explanation, reason
):
    query = request(
        **(
            {
                "comparison_condition": "new",
                "evidence_mode": "observed",
                "owner_asking_price": offer,
            }
            | changes
        )
    )
    selected = scope(query)
    demo = query.evidence_mode == "synthetic_demo"
    evidence = cohort(
        selected,
        *(
            observation(
                i,
                asking_price=Decimal(i - 19),
                evidence_mode=query.evidence_mode,
                tax_included=None if demo else False,
                listing_condition=None if demo else "new",
            )
            for i in range(20, 25)
        ),
    )
    result = gaps.price_finding(
        selected, PRODUCT_SNAPSHOT, query, evidence, evidence.evidence()
    )
    assert result.explanation_code == explanation
    assert result.unavailable_reason == reason
    assert result.pricing_version == pricing.PRICING_VERSION
    if reason != "missing_comparison_condition":
        assert quantities(result)["q1"][0] == Decimal(2)
        assert quantities(result)["q3"][0] == Decimal(4)


def test_unapproved_unit_scope_is_rejected():
    with pytest.raises(ValidationError):
        request(owner_asking_price=owner_offer("5", offer_basis="pack"))


def test_catalogue_only_independent_and_zero_is_known():
    query = request(evidence_mode="observed")
    selected = scope(query)
    empty = cohort(selected)
    product = replace(
        PRODUCT_SNAPSHOT,
        price_context=replace(PRODUCT_SNAPSHOT.price_context, selling_price=None),
        attributes=matching.Attributes(),
    )
    report = gaps.analyse(query, product, selected, empty, "comparison_market_required")
    findings = [s for s in report.signals if s.origin == "catalogue"]
    assert {s.field for s in findings} == {
        "colours",
        "materials",
        "pattern",
        "production_technique",
        "selling_price",
    }
    assert all(s.evidence_mode is None and s.evidence is None for s in findings)
    assert {s.explanation_code for s in findings} == {
        "optional_price_input_missing",
        "optional_attribute_comparison_input_missing",
    }
    assert report.status == "partial"
    assert report.coverage.eligible_listing_count == 0
    product = replace(
        product, price_context=replace(product.price_context, production_cost=None)
    )
    assert "production_cost" in {
        s.field for s in gaps.catalogue_findings(product, query)
    }


@pytest.fixture
def api(monkeypatch):
    async def admit(request):
        token = request.headers.get("authorization")
        if token is None or token == "Bearer malformed":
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
            "production_technique": None,
            "colours": ["blue", "purple"],
            "materials": [],
            "currency": "USD",
            "production_cost": None,
            "selling_price": None,
        }

    async def reader(_pool, selected):
        variants = (
            [selected.product.comparison_type] * 12
            if selected.product.comparison_type
            else ["batik_scarf"] * 10 + ["textile_bag"] * 5
        )
        rows = (
            scoped_observations(selected, variants)
            if selected.query.evidence_mode == "synthetic_demo"
            else []
        )
        return cohort(selected, *rows).result

    monkeypatch.setattr(routes, "admitted_identity", admit)
    monkeypatch.setattr(routes, "scoped", scoped)
    monkeypatch.setattr(service, "owned_product", AsyncMock(side_effect=owned))
    monkeypatch.setattr(
        service, "many", AsyncMock(return_value=[{"pattern": "Striped"}])
    )
    mutation = AsyncMock()
    monkeypatch.setattr(service, "replace", mutation)
    monkeypatch.setattr(market, "retrieve", AsyncMock(side_effect=reader))
    monkeypatch.setattr(market, "recheck_rights", AsyncMock(return_value=CUTOFF))
    app = create_app(Settings(_env_file=None, local_vision_enabled=False))
    app.state.get_market_pool = AsyncMock()
    yield TestClient(app), app.state.get_market_pool
    mutation.assert_not_awaited()


def test_gaps_api_observed_zero_demo_determinism_and_scope(api):
    client, _ = api
    raw = client.post(URL, json=PARAMS | {"evidence_mode": "observed"}, headers=HEADERS)
    assert (
        raw.status_code == 200 and raw.headers["cache-control"] == "private, no-store"
    )
    observed = raw.json()
    assert (
        observed["evidence_mode"] == "observed"
        and observed["coverage"]["eligible_listing_count"] == 0
    )
    assert market.retrieve.await_count == 1
    assert all(
        s["evidence_mode"] == "observed" and s["kind"] == "insufficient_evidence"
        for s in observed["signals"]
        if s["origin"] == "market_evidence"
    )
    assert "no_authorized_evidence" in {
        reason["code"] for reason in observed["reasons"]
    }
    payload = PARAMS | {"comparison_market": "GBR", "comparison_currency": "GBP"}
    first = client.post(URL, json=payload, headers=HEADERS)
    second = client.post(URL, json=payload, headers=HEADERS)
    assert first.status_code == second.status_code == 200
    demo = first.json()
    assert demo == second.json()
    assert demo["gap_version"] == "market-gap-v1"
    assert (
        demo["coverage"]["eligible_listing_count"]
        == demo["coverage"]["priced_comparable_count"]
        == 12
    )
    assert all(
        s["evidence_mode"] == "synthetic_demo"
        for s in demo["signals"]
        if s["origin"] == "market_evidence"
    )
    assert all(
        s["evidence_mode"] is None
        for s in demo["signals"]
        if s["origin"] == "catalogue"
    )
    assert {s["finding_id"] for s in demo["signals"]} == {
        s["finding_id"] for s in second.json()["signals"]
    }
    priority = {"unavailable": 0, "review": 1, "supported": 2}
    order = [
        (priority[s["status"]], s["rule_code"], s["finding_id"])
        for s in demo["signals"]
    ]
    assert order == sorted(order)
    assortment = [
        s for s in demo["signals"] if s["rule_code"] == "assortment_difference"
    ]
    assert len(assortment) == 2
    assert all(
        s["evidence"]["scope"] == "category" and s["sample_size"] == 15
        for s in assortment
    )
    assert (
        max(
            len(s["evidence"]["observation_refs"])
            for s in demo["signals"]
            if s["evidence"]
        )
        <= 3
    )
    assert len(first.content) < 64 * 1024
    assert "confidence" not in first.text and "forecast" not in first.text


@pytest.mark.parametrize(
    ("changes", "headers", "status", "code"),
    [
        ({}, {}, 401, "AUTH_REQUIRED"),
        ({}, {"Authorization": "Bearer malformed"}, 401, "AUTH_REQUIRED"),
        ({}, {"Authorization": "Bearer other"}, 404, "RESOURCE_NOT_FOUND"),
        ({"expected_revision": 2}, HEADERS, 409, "PRODUCT_VERSION_CONFLICT"),
        ({"comparison_market": "GBR"}, HEADERS, 422, "VALIDATION_ERROR"),
        ({"comparison_currency": "GBP"}, HEADERS, 422, "VALIDATION_ERROR"),
        (
            {"comparison_market": "USA", "comparison_currency": "USD"},
            HEADERS,
            422,
            "VALIDATION_ERROR",
        ),
        (
            {"comparison_market": "GBR", "comparison_currency": "JPY"},
            HEADERS,
            422,
            "UNSUPPORTED_CURRENCY",
        ),
        ({"limit": 1}, HEADERS, 422, "VALIDATION_ERROR"),
        ({"costs": {}}, HEADERS, 422, "VALIDATION_ERROR"),
        ({"comparison_type": "cushion_cover"}, HEADERS, 422, "VALIDATION_ERROR"),
    ],
)
def test_gap_api_admission_and_scope_rejected_before_reader(
    api, changes, headers, status, code
):
    client, pool = api
    response = client.post(URL, json=PARAMS | changes, headers=headers)
    assert response.status_code == status and response.json()["error"]["code"] == code
    pool.assert_not_awaited()


def test_primary_reader_failure_distinct_from_no_evidence(api):
    client, pool = api
    pool.side_effect = ProfileDatabaseError("private SQL diagnostics")
    response = client.post(URL, json=PARAMS, headers=HEADERS)
    assert (
        response.status_code == 503
        and response.json()["error"]["code"] == "SERVICE_UNAVAILABLE"
    )
    assert "private SQL diagnostics" not in response.text


def test_optional_reader_failure_preserves_primary_and_catalogue(api):
    client, _ = api
    read = market.retrieve.side_effect

    async def partial(pool, selected):
        if selected.query.target_market == "GBR":
            raise market.unavailable()
        return await read(pool, selected)

    market.retrieve.side_effect = partial
    response = client.post(
        URL,
        json=PARAMS | {"comparison_market": "GBR", "comparison_currency": "GBP"},
        headers=HEADERS,
    )
    assert response.status_code == 200
    body = response.json()
    assert body["coverage"]["eligible_listing_count"] == 12
    assert "comparison_market_unavailable" in {r["code"] for r in body["reasons"]}
    assert any(s["origin"] == "catalogue" for s in body["signals"])


def test_ineligible_offers_remain_excluded_with_controlled_diagnostics():
    selected = scope(request())
    evidence = cohort(
        selected,
        observation(20, currency="GBP"),
        observation(21, offer_basis="pack"),
        observation(22, observed_at=CUTOFF - timedelta(days=91)),
    )
    result = gaps.analyse(
        selected.query,
        PRODUCT_SNAPSHOT,
        selected,
        evidence,
        "comparison_market_required",
    )
    assert result.coverage.eligible_listing_count == 0
    assert result.coverage.exclusions == {
        "incompatible_currency": 1,
        "incompatible_offer_basis": 1,
        "stale_observation": 1,
    }
    coverage = next(
        s for s in result.signals if s.rule_code == "sparse_comparable_coverage"
    )
    assert coverage.unavailable_reason == "no_eligible_observations"


def test_final_rights_recheck_discards_primary_evidence(api):
    client, _ = api
    market.recheck_rights.side_effect = market.unavailable()
    response = client.post(URL, json=PARAMS, headers=HEADERS)
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "SERVICE_UNAVAILABLE"
    assert service.owned_product.await_count == 2


@pytest.mark.parametrize("comparison_revoked", [False, True])
def test_gap_cohorts_share_final_rights_snapshot(api, comparison_revoked):
    client, _ = api

    async def rights_after_owner_refresh(_pool, *results):
        assert service.owned_product.await_count == 2
        if len(results) == 3:
            assert [item.scope.query.target_market for item in results] == [
                "USA",
                "USA",
                "GBR",
            ]
            if comparison_revoked:
                raise market.unavailable()
        else:
            assert comparison_revoked and len(results) == 1
        return CUTOFF

    market.recheck_rights.side_effect = rights_after_owner_refresh
    response = client.post(
        URL,
        json=PARAMS | {"comparison_market": "GBR", "comparison_currency": "GBP"},
        headers=HEADERS,
    )
    assert response.status_code == 200
    assert response.headers["cache-control"] == "private, no-store"
    assert response.json()["coverage"]["eligible_listing_count"] == 12
    assert market.recheck_rights.await_count == (2 if comparison_revoked else 1)
    comparison_findings = [
        signal
        for signal in response.json()["signals"]
        if signal["rule_code"] == "assortment_difference"
    ]
    if comparison_revoked:
        assert len(comparison_findings) == 1
        assert (
            comparison_findings[0]["unavailable_reason"]
            == "comparison_market_unavailable"
        )
        assert comparison_findings[0]["evidence"] is None
    else:
        assert len(comparison_findings) == 2
        assert all(signal["evidence"] is not None for signal in comparison_findings)


def test_category_assortment_can_run_without_a_resolved_subtype(api, monkeypatch):
    client, _ = api
    monkeypatch.setattr(service, "many", AsyncMock(return_value=[]))
    payload = PARAMS | {
        "comparison_market": "GBR",
        "comparison_currency": "GBP",
        "comparison_type": None,
    }
    response = client.post(URL, json=payload, headers=HEADERS)
    assert response.status_code == 200
    report = response.json()
    assert report["coverage"]["rights_checked_at"] is None
    assert market.retrieve.await_count == 2
    assert any(
        s["rule_code"] == "assortment_difference" and s["status"] == "supported"
        for s in report["signals"]
    )
    assert any(
        s["rule_code"] == "attribute_differentiation"
        and s["unavailable_reason"] == "missing_comparison_type"
        for s in report["signals"]
    )
