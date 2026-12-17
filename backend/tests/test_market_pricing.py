from contextlib import asynccontextmanager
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
from app.modules import market_intelligence as market
from app.modules import market_pricing as pricing
from app.modules.products import service
from app.schemas.market_pricing import PricingRequest
from tests.test_market_intelligence import (
    CUTOFF,
    OTHER,
    OWNER,
    PARAMS,
    PRODUCT,
    PRODUCT_CONTEXT,
    snapshot,
)

URL = f"/me/products/{PRODUCT}/market-intelligence/pricing"
HEADERS = {"Authorization": "Bearer owner"}
PRODUCT_SNAPSHOT = pricing.PricingProduct(
    PRODUCT_CONTEXT, "LKR", Decimal(40), Decimal(70)
)
NOT_APPLICABLE = {"state": "not_applicable"}


def cost_inputs(amount="40", **overrides):
    return {
        "currency": "LKR",
        "offer_basis": "each",
        "production": {"state": "known", "amount": amount},
        "packaging": NOT_APPLICABLE,
        "seller_shipping": NOT_APPLICABLE,
        "fixed_fees": NOT_APPLICABLE,
        "other": NOT_APPLICABLE,
        "percentage_fee_rate": "0.10",
    } | overrides


def owner_offer(amount, **overrides):
    return {
        "amount": amount,
        "currency": "USD",
        "offer_basis": "each",
        "tax_basis": "excluded",
        "condition": "new",
    } | overrides


def request(**changes):
    return PricingRequest.model_validate(PARAMS | changes)


def observation(number, amount="20", **changes):
    return snapshot(
        number,
        **(
            {
                "listing_id": UUID(int=number),
                "external_id": f"fictional-{number}",
                "asking_price": Decimal(amount),
            }
            | changes
        ),
    )


def retrieve(query, *observations, complete=True):
    return market.select_candidates(
        market.Scope(query, PRODUCT_CONTEXT, CUTOFF), observations, complete=complete
    )


def observed_sample(prices):
    query = request(evidence_mode="observed", comparison_condition="new")
    evidence = retrieve(
        query,
        *(
            observation(
                i,
                amount,
                evidence_mode="observed",
                listing_condition="new",
                tax_included=False,
            )
            for i, amount in enumerate(prices, start=20)
        ),
    )
    return query, pricing.asking_prices(query, evidence)


@pytest.mark.parametrize(
    ("target", "expected"),
    [
        (None, None),
        ({"kind": "markup_on_cost", "rate": "0.20"}, "53.34"),
        ({"kind": "margin_on_price", "rate": "0.20"}, "57.15"),
        ({"kind": "markup_on_cost", "rate": "0"}, "44.45"),
        ({"kind": "margin_on_price", "rate": "0"}, "44.45"),
    ],
)
def test_hand_calculated_break_even_markup_and_margin(target, expected):
    costs = pricing.cost_guidance(
        request(costs=cost_inputs(target=target)), PRODUCT_SNAPSHOT
    )
    wire = costs.model_dump(mode="json")
    assert wire["break_even_price"] == "44.45"
    assert wire["target_price"] == expected
    assert wire["origin"] == "owner_cost_inputs"
    assert wire["production_basis"] == "owner_confirmed_catalogue"
    assert costs.break_even_price * Decimal("0.90") >= costs.cost_total
    assert (costs.break_even_price - Decimal("0.01")) * Decimal(
        "0.90"
    ) < costs.cost_total
    if target and target["rate"] == "0.20":
        price = costs.target_price
        profit = price * Decimal("0.90") - Decimal(40)
        base = Decimal(40) if target["kind"] == "markup_on_cost" else price
        assert profit >= base * Decimal("0.20")


@pytest.mark.parametrize("currency", ["AUD", "EUR", "GBP", "LKR", "USD"])
def test_exact_sums_and_currency_minor_units(currency):
    inputs = cost_inputs(
        "0.10000001",
        packaging={"state": "known", "amount": "0.20000001"},
        percentage_fee_rate="0",
        currency=currency,
    )
    cost = pricing.cost_guidance(request(costs=inputs), PRODUCT_SNAPSHOT)
    wire = cost.model_dump(mode="json")
    assert wire["cost_total"] == "0.30000002"
    assert wire["break_even_price"] == "0.31"
    assert wire["percentage_fee_rate"] == "0"


def test_tiny_money_and_smallest_positive_margin_denominator():
    query = request(
        costs=cost_inputs(
            "0.00000001",
            percentage_fee_rate="0.99999998",
            target={"kind": "margin_on_price", "rate": "0.00000001"},
        )
    )
    cost = pricing.cost_guidance(query, PRODUCT_SNAPSHOT).model_dump(mode="json")
    assert cost["cost_total"] == "0.00000001"
    assert cost["break_even_price"] == "0.50"
    assert cost["target_price"] == "1.00"


@pytest.mark.parametrize("kind", ["markup_on_cost", "margin_on_price"])
def test_confirmed_zero_preserves_floor_and_withholds_undefined_targets(kind):
    inputs = cost_inputs(
        "0", percentage_fee_rate="0", target={"kind": kind, "rate": "0"}
    )
    costs = pricing.cost_guidance(request(costs=inputs), PRODUCT_SNAPSHOT)
    assert costs.break_even_price == Decimal("0.00")
    assert costs.target_price is None
    assert costs.status == "partial"
    assert costs.reasons[0].code.startswith("undefined_")


def test_missing_costs_and_fees_are_unknown_even_with_catalogue_amount():
    inputs = {
        "currency": "LKR",
        "offer_basis": "each",
        "production": {"state": "known", "amount": "40"},
    }
    cost = pricing.cost_guidance(request(costs=inputs), PRODUCT_SNAPSHOT)
    assert cost.missing_components == [
        "packaging",
        "seller_shipping",
        "fixed_fees",
        "other",
    ]
    assert cost.break_even_price is None and cost.cost_total is None
    assert cost.percentage_fee_rate is None
    missing_production = pricing.cost_guidance(
        request(costs=cost_inputs(production={"state": "unknown"})), PRODUCT_SNAPSHOT
    )
    assert missing_production.missing_components == ["production"]
    assert missing_production.break_even_price is None
    unknown_fee = pricing.cost_guidance(
        request(costs=cost_inputs(percentage_fee_rate=None)), PRODUCT_SNAPSHOT
    )
    assert unknown_fee.cost_total == Decimal(40)
    assert unknown_fee.break_even_price is None


@pytest.mark.parametrize(
    "amount",
    [
        "-1",
        20,
        0.2,
        "NaN",
        "Infinity",
        "1e2",
        "01",
        "1.000000001",
        "999999999999999.01",
    ],
)
def test_reject_noncanonical_money(amount):
    with pytest.raises(ValidationError):
        request(costs=cost_inputs(amount))


@pytest.mark.parametrize(
    "changes",
    [
        {"percentage_fee_rate": "1"},
        {"percentage_fee_rate": "-0.1"},
        {"percentage_fee_rate": 0},
        {"target": {"kind": "markup_on_cost", "rate": "-0.01"}},
        {"target": {"kind": "markup_on_cost"}},
        {"target": {"kind": "margin_on_price"}},
        {"target": {"kind": "margin_on_price", "rate": "1"}},
        {"target": {"kind": "margin_on_price", "rate": "0.9"}},
        {"target": {"kind": "margin_on_price", "rate": "0.90000001"}},
        {"production": {"state": "not_applicable", "amount": "10"}},
        {"production": {"state": "known"}},
    ],
)
def test_reject_invalid_cost_states_and_rate_denominators(changes):
    with pytest.raises(ValidationError):
        request(costs=cost_inputs(**changes))


@pytest.mark.parametrize(
    ("values", "expected"),
    [
        (["5", "1", "4", "2", "3"], ("1.00", "2.00", "3.00", "4.00", "5.00")),
        (
            ["10", "10", "20", "30", "30", "40"],
            ("10.00", "12.50", "25.00", "30.00", "40.00"),
        ),
        (["1.005"] * 5, ("1.00",) * 5),
        (
            ["0.010", "0.020", "0.023", "0.030", "0.040", "0.050"],
            ("0.01", "0.02", "0.03", "0.04", "0.05"),
        ),
    ],
)
def test_hand_calculated_statistics_and_half_even_display(values, expected):
    query = request()
    evidence = retrieve(query, *(observation(i, v) for i, v in enumerate(values, 20)))
    result = pricing.asking_prices(query, evidence)
    summary = result.summary.model_dump(mode="json")
    assert (
        tuple(summary[key] for key in ("minimum", "q1", "median", "q3", "maximum"))
        == expected
    )
    assert summary["sample_count"] == len(values)
    assert summary["status"] == "ok"
    assert summary["evidence_mode"] == "synthetic_demo"
    assert summary["provenance"][0]["evidence_mode"] == "synthetic_demo"
    assert summary["sources"][0]["observation_count"] == len(values)
    assert not summary["shipping_included"]
    assert summary["tax_basis"] == "unspecified"


def test_quantile_endpoints_and_exact_unrounded_values():
    values = [
        Decimal(value) for value in ["1.01", "1.03", "1.07", "1.09", "1.14", "1.19"]
    ]
    for p, expected in [
        ("0", "1.01"),
        ("0.25", "1.04"),
        ("0.50", "1.08"),
        ("0.75", "1.1275"),
        ("1", "1.19"),
    ]:
        assert pricing.linear_quantile(values, Decimal(p)) == Decimal(expected)


def test_distinct_latest_price_sample_and_minimum_count():
    query = request()
    latest = observation(21, "4", listing_id=UUID(int=10), external_id="same-listing")
    older = observation(
        20,
        "1000",
        listing_id=UUID(int=10),
        external_id="same-listing",
        observed_at=CUTOFF - timedelta(days=1),
    )
    unpriced = observation(22, asking_price=None, currency=None)
    other = tuple(observation(i, str(i)) for i in (23, 24, 25))
    evidence = retrieve(query, latest, older, unpriced, *other)
    sample = pricing.asking_prices(query, evidence)
    assert evidence.exclusions["superseded_observation"] == 1
    assert evidence.exclusions["missing_price"] == 1
    assert sample.summary.sample_count == 4
    assert sample.summary.q1 is sample.unrounded is None
    assert sample.summary.reasons[0].code == "insufficient_comparables"
    fifth = pricing.asking_prices(
        query, retrieve(query, latest, older, unpriced, *other, observation(26, "30"))
    )
    assert fifth.summary.sample_count == 5
    assert fifth.summary.minimum == Decimal(4)
    assert fifth.summary.maximum == Decimal(30)


def test_bounded_retrieval_withholds_percentiles_despite_enough_retained_rows():
    query = request()
    incomplete = retrieve(
        query, *(observation(i) for i in range(20, 32)), complete=False
    )
    sample = pricing.asking_prices(query, incomplete)
    assert sample.summary.sample_count == 12 and not sample.summary.complete
    assert (
        sample.summary.minimum
        is sample.summary.median
        is sample.summary.maximum
        is None
    )
    assert sample.summary.reasons[0].code == "incomplete_coverage"


@pytest.mark.parametrize(
    ("amount", "position"),
    [
        ("1.00", "below_q1"),
        ("1.004", "q1_to_q3"),
        ("3", "q1_to_q3"),
        ("3.00000001", "above_q3"),
    ],
)
def test_position_uses_inclusive_unrounded_quartiles(amount, position):
    query, sample = observed_sample(["0.9", "1.004", "2", "3", "4"])
    assert sample.summary.q1 == Decimal("1.00")
    request_with_offer = query.model_copy(
        update={
            "owner_asking_price": request(
                owner_asking_price=owner_offer(amount)
            ).owner_asking_price
        }
    )
    costs = pricing.cost_guidance(query, PRODUCT_SNAPSHOT)
    result = pricing.price_position(request_with_offer, PRODUCT_SNAPSHOT, sample, costs)
    assert result.position == position


def test_position_basis_conditions_and_cost_floor_separation():
    query, sample = observed_sample(["10", "20", "30", "40", "50"])
    assert (
        pricing.comparison_reason(sample, "USD", "pack") == "incompatible_offer_basis"
    )
    local = query.model_copy(
        update={
            "owner_asking_price": request(
                owner_asking_price=owner_offer("70", currency="LKR")
            ).owner_asking_price,
            "costs": request(costs=cost_inputs()).costs,
        }
    )
    result = pricing.price_position(
        local, PRODUCT_SNAPSHOT, sample, pricing.cost_guidance(local, PRODUCT_SNAPSHOT)
    )
    assert (
        result.reasons[0].code
        == result.cost_floor_comparison_reason
        == "incompatible_currency"
    )
    assert result.owner_asking_price.input_basis == "owner_confirmed_catalogue"
    usd = local.model_copy(
        update={
            "owner_asking_price": request(
                owner_asking_price=owner_offer("30", tax_basis="included")
            ).owner_asking_price,
            "costs": request(costs=cost_inputs(currency="USD")).costs,
        }
    )
    positioned = pricing.price_position(
        usd, PRODUCT_SNAPSHOT, sample, pricing.cost_guidance(usd, PRODUCT_SNAPSHOT)
    )
    assert positioned.reasons[0].code == "incompatible_tax_basis"
    assert positioned.cost_floor_vs_q3 == "above_q3"


def test_demo_prices_cannot_establish_position_with_unknown_condition_and_tax():
    query = request(owner_asking_price=owner_offer("20"))
    sample = pricing.asking_prices(
        query, retrieve(query, *(observation(i) for i in range(20, 25)))
    )
    result = pricing.price_position(
        query, PRODUCT_SNAPSHOT, sample, pricing.cost_guidance(query, PRODUCT_SNAPSHOT)
    )
    assert result.evidence_mode == "synthetic_demo"
    assert result.position is None
    assert result.reasons[0].code == "unknown_tax_basis"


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
            "production_technique": None,
            "colours": ["blue"],
            "materials": [],
            "currency": "LKR",
            "production_cost": Decimal(40),
            "selling_price": Decimal(70),
        }

    async def market_read(_pool, scope):
        rows = (
            [observation(i, str(i - 19)) for i in range(20, 32)]
            if scope.query.evidence_mode == "synthetic_demo"
            else []
        )
        return market.select_candidates(scope, rows)

    monkeypatch.setattr(routes, "admitted_identity", admit)
    monkeypatch.setattr(routes, "scoped", scoped)
    monkeypatch.setattr(service, "owned_product", AsyncMock(side_effect=owned))
    monkeypatch.setattr(service, "many", AsyncMock(return_value=[]))
    mutation = AsyncMock()
    monkeypatch.setattr(service, "replace", mutation)
    monkeypatch.setattr(market, "retrieve", AsyncMock(side_effect=market_read))
    monkeypatch.setattr(market, "recheck_rights", AsyncMock(return_value=CUTOFF))
    app = create_app(Settings(_env_file=None, local_vision_enabled=False))
    app.state.get_market_pool = AsyncMock()
    yield TestClient(app), app.state.get_market_pool
    mutation.assert_not_awaited()


def test_pricing_api_full_sample_and_observed_mode_cost_independence(api):
    client, _ = api
    base = client.post(URL, json=PARAMS, headers=HEADERS)
    assert base.status_code == 200
    assert base.headers["cache-control"] == "private, no-store"
    body = base.json()
    assert body["status"] == "ok" and body["pricing_version"] == "market-pricing-v1"
    section = body["asking_price_summary"]
    assert section["sample_count"] == body["coverage"]["priced_comparable_count"] == 12
    assert (
        section["minimum"],
        section["q1"],
        section["median"],
        section["q3"],
        section["maximum"],
    ) == (
        "1.00",
        "3.75",
        "6.50",
        "9.25",
        "12.00",
    )
    assert body["cost_guidance"]["status"] == "not_requested"
    observed = client.post(
        URL,
        json=PARAMS | {"evidence_mode": "observed", "costs": cost_inputs()},
        headers=HEADERS,
    )
    assert observed.status_code == 200 and observed.json()["status"] == "partial"
    body = observed.json()
    assert (
        body["evidence_mode"]
        == body["asking_price_summary"]["evidence_mode"]
        == "observed"
    )
    assert body["asking_price_summary"]["sample_count"] == 0
    assert (
        body["asking_price_summary"]["reasons"][0]["code"] == "no_authorized_evidence"
    )
    assert body["cost_guidance"]["break_even_price"] == "44.45"


@pytest.mark.parametrize(
    ("changes", "headers", "status", "error"),
    [
        ({}, {}, 401, "AUTH_REQUIRED"),
        ({}, {"Authorization": "Bearer other"}, 404, "RESOURCE_NOT_FOUND"),
        ({"expected_revision": 2}, HEADERS, 409, "PRODUCT_VERSION_CONFLICT"),
        (
            {"fx_rate_id": "unavailable-quote"},
            HEADERS,
            422,
            "CONVERSION_RATE_UNAVAILABLE",
        ),
        ({"comparison_type": "cushion_cover"}, HEADERS, 422, "VALIDATION_ERROR"),
        (
            {"costs": cost_inputs(offer_basis="pack")},
            HEADERS,
            422,
            "UNSUPPORTED_OFFER_BASIS",
        ),
        (
            {"owner_asking_price": owner_offer("12", currency="JPY")},
            HEADERS,
            422,
            "UNSUPPORTED_CURRENCY",
        ),
        ({"owner_id": "other"}, HEADERS, 422, "VALIDATION_ERROR"),
        ({"limit": 10}, HEADERS, 422, "VALIDATION_ERROR"),
    ],
)
def test_pricing_api_rejects_invalid_scope_without_market_read(
    api, changes, headers, status, error
):
    client, pool = api
    response = client.post(URL, json=PARAMS | changes, headers=headers)
    assert response.status_code == status
    assert response.json()["error"]["code"] == error
    pool.assert_not_awaited()


def test_reader_failure_distinct_from_empty_evidence_and_independent_costs(api):
    client, pool = api
    pool.side_effect = ProfileDatabaseError("private SQL diagnostic")
    unavailable = client.post(URL, json=PARAMS, headers=HEADERS)
    assert unavailable.status_code == 503
    assert unavailable.json()["error"]["code"] == "SERVICE_UNAVAILABLE"
    assert "private SQL diagnostic" not in unavailable.text
    partial = client.post(URL, json=PARAMS | {"costs": cost_inputs()}, headers=HEADERS)
    assert partial.status_code == 200 and partial.json()["status"] == "partial"
    assert partial.json()["cost_guidance"]["break_even_price"] == "44.45"
    assert partial.json()["asking_price_summary"]["status"] == "unavailable"
    assert (
        partial.json()["asking_price_summary"]["reasons"][0]["code"]
        == "market_reader_unavailable"
    )


def test_missing_subtype_does_not_prevent_cost_calculations(api):
    client, pool = api
    result = client.post(
        URL,
        json=PARAMS | {"comparison_type": None, "costs": cost_inputs()},
        headers=HEADERS,
    )
    assert result.status_code == 200
    assert result.json()["cost_guidance"]["break_even_price"] == "44.45"
    assert (
        result.json()["asking_price_summary"]["reasons"][0]["code"]
        == "missing_comparison_type"
    )
    assert result.json()["coverage"]["rights_checked_at"] is None
    pool.assert_not_awaited()


def test_revoked_evidence_discards_read_cohort_and_rechecks_product(api, monkeypatch):
    client, _ = api

    async def revoked_after_owner_refresh(_pool, _evidence):
        assert service.owned_product.await_count == 2
        raise market.unavailable()

    monkeypatch.setattr(
        market, "recheck_rights", AsyncMock(side_effect=revoked_after_owner_refresh)
    )
    result = client.post(URL, json=PARAMS | {"costs": cost_inputs()}, headers=HEADERS)
    assert result.status_code == 200
    assert result.json()["asking_price_summary"]["status"] == "unavailable"
    assert result.json()["coverage"]["priced_comparable_count"] == 0
    assert result.json()["asking_price_summary"]["provenance"] == []
    assert result.headers["cache-control"] == "private, no-store"


def test_pricing_source_counts_exclude_matching_only_records():
    query = request()
    priced, unpriced = (
        [observation(i) for i in range(20, 25)],
        observation(
            25, asking_price=None, currency=None, source_code="unpriced-source"
        ),
    )
    result = pricing.asking_prices(query, retrieve(query, *priced, unpriced))
    assert result.summary.sample_count == 5 and result.summary.source_count == 1
    assert result.summary.sources[0].source_code == "synthetic-development"
