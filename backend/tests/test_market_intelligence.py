import asyncio
from contextlib import asynccontextmanager
from dataclasses import replace
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from psycopg_pool import PoolTimeout

from app.api.routes import products as routes
from app.core.admission import AdmissionError
from app.core.config import Settings
from app.core.profile_database import ProfileDatabaseError
from app.main import create_app
from app.modules import market_intelligence as market
from app.modules.products import service as products
from app.schemas.market_intelligence import AvailabilityQuery

OWNER, OTHER, PRODUCT = (UUID(int=value) for value in (1, 2, 3))
URL = f"/me/products/{PRODUCT}/market-intelligence/availability"
CUTOFF = datetime(2026, 12, 8, 23, 59, tzinfo=timezone.utc)
PARAMS = {
    "expected_revision": 3,
    "evidence_mode": "synthetic_demo",
    "target_market": "USA",
    "currency": "USD",
    "offer_basis": "each",
    "comparison_type": "batik_scarf",
}
PRODUCT_CONTEXT = market.ProductContext(
    PRODUCT, 3, "accessory", "batik_scarf", "owner_selected"
)


def scope(**changes):
    return market.Scope(
        AvailabilityQuery.model_validate(PARAMS | changes), PRODUCT_CONTEXT, CUTOFF
    )


def snapshot(number=20, **changes):
    return market.Observation.model_validate(
        {
            "evidence_mode": "synthetic_demo",
            "market": "USA",
            "listing_id": UUID(int=10),
            "external_id": "fictional-0001",
            "observation_id": UUID(int=number),
            "run_id": UUID(int=11),
            "source_code": "synthetic-development",
            "attribution": "Fictional textile evidence.",
            "permission_revision": "step-7.1",
            "observed_at": CUTOFF,
            "title": "Synthetic scarf",
            "source_category": "accessory",
            "category": "accessory",
            "product_type": "batik_scarf",
            "craft_technique": "wax_resist",
            "materials": ["cotton"],
            "colours": ["blue"],
            "pattern": "floral",
            "asking_price": Decimal("20.01234567"),
            "currency": "USD",
            "offer_kind": "fixed",
            "offer_basis": "each",
            "listing_condition": None,
            "tax_included": None,
            "availability": "in_stock",
            "quality_status": "accepted",
            "field_states": {},
        }
        | changes
    )


@pytest.mark.parametrize(
    ("age", "expected"),
    [
        (0, (0, "recent")),
        (30, (30, "recent")),
        (31, (31, "eligible_with_age")),
        (90, (90, "eligible_with_age")),
        (91, "stale_observation"),
        (-1, "future_observation"),
    ],
)
def test_freshness_utc_boundaries(age, expected):
    observed = (CUTOFF - timedelta(days=age)).astimezone(timezone(timedelta(hours=5)))
    assert market.freshness(observed, CUTOFF) == expected


def test_unknown_naive_and_future_same_day_observations():
    for value in (None, CUTOFF.replace(tzinfo=None)):
        assert market.freshness(value, CUTOFF) == "missing_observation_date"
    assert (
        market.freshness(CUTOFF + timedelta(seconds=1), CUTOFF) == "future_observation"
    )


@pytest.mark.parametrize(
    ("changes", "reason"),
    [
        ({"source_category": "unreviewed"}, "unmapped_category"),
        ({"category": "home_textile"}, "ambiguous_category"),
        ({"product_type": "cushion_cover"}, "ambiguous_category"),
        ({"market": "AUS"}, "out_of_scope"),
        ({"evidence_mode": "observed"}, "out_of_scope"),
        ({"currency": "LKR"}, "incompatible_currency"),
        ({"offer_basis": "pack"}, "incompatible_offer_basis"),
        ({"offer_basis": None}, "missing_unit"),
        ({"currency": None}, "missing_currency"),
        ({"external_id": ""}, "invalid_listing_identity"),
        ({"quality_status": "rejected"}, "unusable_quality"),
        ({"asking_price": Decimal("NaN")}, "invalid_price"),
        ({"asking_price": Decimal("Infinity")}, "invalid_price"),
        ({"asking_price": Decimal(-1)}, "invalid_price"),
        ({"asking_price": Decimal("0.123456789")}, "invalid_price"),
        ({"asking_price": Decimal(1_000_000_000_000_000)}, "invalid_price"),
        ({"observed_at": None}, "missing_observation_date"),
    ],
)
def test_ineligible_snapshot(changes, reason):
    result = market.select_candidates(scope(), [snapshot(**changes)])
    assert not result.candidates
    assert result.exclusions == {reason: 1}


def test_observed_stays_empty_and_demo_preserves_exact_provenance():
    observed = market.select_candidates(scope(evidence_mode="observed"), [])
    public = market.availability(observed, CUTOFF)
    assert public.status == "insufficient_evidence"
    assert public.evidence_mode == "observed"
    assert public.reasons[0].code == "no_authorized_evidence"
    assert not market.select_candidates(observed.scope, [snapshot()]).candidates

    result = market.select_candidates(scope(), [snapshot()])
    candidate = result.candidates[0]
    assert candidate.evidence_mode == "synthetic_demo"
    assert candidate.source.source_code == "synthetic-development"
    assert candidate.source.permission_revision == "step-7.1"
    assert candidate.taxonomy_version == market.TAXONOMY_VERSION
    assert candidate.config_version == market.CONFIG_VERSION
    assert candidate.observed_at == CUTOFF
    assert candidate.reference_date == market.DEMO_REFERENCE_DATE
    assert candidate.freshness == "recent"
    assert candidate.run_id == UUID(int=11)
    assert candidate.asking_price == Decimal("20.01234567")
    assert candidate.model_dump(mode="json")["asking_price"] == "20.01234567"


def test_unknown_and_zero_prices_keep_distinct_unpriced_candidates():
    rows = [
        snapshot(32, asking_price=None, currency=None),
        snapshot(
            31,
            listing_id=UUID(int=12),
            external_id="fictional-2",
            asking_price=Decimal(0),
        ),
    ]
    result = market.select_candidates(scope(), rows)
    summary = market.availability(result, CUTOFF)
    assert [row.asking_price for row in result.candidates] == [None, Decimal(0)]
    assert summary.coverage.eligible_listing_count == 2
    assert summary.coverage.priced_comparable_count == 0
    assert result.exclusions == {"missing_price": 1, "zero_price": 1}


def test_latest_valid_tie_breaker_and_source_identity():
    invalid = snapshot(90, asking_price=Decimal(-1))
    latest = snapshot(89, observed_at=CUTOFF - timedelta(days=1))
    tied = snapshot(88, observed_at=latest.observed_at)
    other_source = snapshot(
        87,
        observed_at=tied.observed_at,
        source_code="another-source",
        listing_id=UUID(int=13),
    )
    older = snapshot(99, observed_at=CUTOFF - timedelta(days=2))
    result = market.select_candidates(
        scope(), [invalid, latest, tied, other_source, older]
    )
    assert [row.observation_id.int for row in result.candidates] == [89, 87]
    assert result.exclusions == {"invalid_price": 1, "superseded_observation": 2}


@pytest.mark.parametrize(
    "changes",
    [{"availability": "sold_out"}, {"currency": "GBP"}, {"offer_basis": "pack"}],
)
def test_latest_admissible_changed_offer_does_not_revive_old_quote(changes):
    prior = snapshot(20, observed_at=CUTOFF - timedelta(days=1))
    assert not market.select_candidates(
        scope(), [snapshot(21, **changes), prior]
    ).candidates


def test_bounds_disclose_incomplete_cohort(monkeypatch):
    monkeypatch.setattr(market, "MAX_CANDIDATES", 1)
    result = market.select_candidates(
        scope(), [snapshot(21), snapshot(20, external_id="second")]
    )
    response = market.availability(result, CUTOFF)
    assert len(result.candidates) == 1
    assert not response.coverage.complete
    assert response.asking_price_cohort.reason == "incomplete_coverage"


@pytest.mark.parametrize(
    "rechecked_digest",
    ["a" * 64, "b" * 64, None],
    ids=["unchanged", "same-id-projection-changed", "revoked"],
)
def test_database_scope_bounds_tie_order_and_revocation_recheck(
    monkeypatch, rechecked_digest
):
    monkeypatch.setattr(market, "MAX_OBSERVATIONS", 1)
    first, second = snapshot(20), snapshot(19)
    rechecked = (
        {}
        if rechecked_digest is None
        else {str(first.observation_id): rechecked_digest}
    )
    cursor = SimpleNamespace(
        execute=AsyncMock(),
        fetchall=AsyncMock(
            return_value=[
                row.model_dump() | {"projection_sha256": "a" * 64}
                for row in (first, second)
            ]
        ),
        fetchone=AsyncMock(return_value=(CUTOFF, rechecked)),
    )

    @asynccontextmanager
    async def db_cursor(**_kwargs):
        yield cursor

    @asynccontextmanager
    async def connection(*, timeout):
        assert timeout == 3
        yield SimpleNamespace(cursor=db_cursor, execute=AsyncMock(return_value=cursor))

    pool = SimpleNamespace(connection=connection)
    result = asyncio.run(market.retrieve(pool, scope()))
    sql, args = cursor.execute.await_args.args
    assert "evidence_mode = %s AND market = %s" in sql
    assert "observation_id DESC" in sql and "LIMIT %s" in sql
    assert args == (
        "synthetic_demo",
        "USA",
        "accessory",
        "accessory",
        ["batik_scarf", "textile_bag"],
        2,
    )
    assert not result.complete
    if rechecked_digest == "a" * 64:
        assert asyncio.run(market.recheck_rights(pool, result)) == CUTOFF
    else:
        with pytest.raises(products.ProductError, match="SERVICE_UNAVAILABLE"):
            asyncio.run(market.recheck_rights(pool, result))


def test_database_timeout_is_a_sanitized_service_failure():
    def timeout(**_kwargs):
        raise PoolTimeout("internal pool diagnostic")

    with pytest.raises(products.ProductError, match="^SERVICE_UNAVAILABLE$"):
        asyncio.run(market.retrieve(SimpleNamespace(connection=timeout), scope()))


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

    async def owned(_connection, business_id, product_id):
        if business_id != OWNER or product_id != PRODUCT:
            raise products.missing()
        return {
            "category": "accessory",
            "revision": 3,
            "status": "draft",
            "craft_type": "batik",
        }

    async def retrieve(_pool, requested):
        candidates = (
            [
                snapshot(
                    100 - i, listing_id=UUID(int=10 + i), external_id=f"fixture-{i}"
                )
                for i in range(5)
            ]
            if requested.query.evidence_mode == "synthetic_demo"
            else []
        )
        return market.select_candidates(requested, candidates)

    monkeypatch.setattr(routes, "admitted_identity", admit)
    monkeypatch.setattr(routes, "scoped", scoped)
    monkeypatch.setattr(products, "owned_product", AsyncMock(side_effect=owned))
    monkeypatch.setattr(market, "retrieve", AsyncMock(side_effect=retrieve))
    monkeypatch.setattr(market, "recheck_rights", AsyncMock(return_value=CUTOFF))
    app = create_app(Settings(_env_file=None, local_vision_enabled=False))
    app.state.get_market_pool = AsyncMock()
    return TestClient(app), app.state.get_market_pool


@pytest.mark.parametrize(
    ("mode", "status", "count"),
    [("observed", "insufficient_evidence", 0), ("synthetic_demo", "ok", 5)],
)
def test_availability_http_contract(api, mode, status, count):
    client, pool = api
    response = client.get(
        URL,
        params=PARAMS | {"evidence_mode": mode},
        headers={"Authorization": "Bearer owner"},
    )
    assert response.status_code == 200
    assert response.headers["Cache-Control"] == "private, no-store"
    body = response.json()
    assert (body["evidence_mode"], body["status"]) == (mode, status)
    assert body["coverage"]["eligible_listing_count"] == count
    assert body["coverage"]["priced_comparable_count"] == count
    assert body["comparison_type_origin"] == "owner_selected"
    assert body["trade_context"] is None
    assert products.owned_product.await_count == 2
    assert pool.await_count == 1


def test_trade_context_is_optional_observed_and_never_opens_for_a_stale_product(
    api, monkeypatch
):
    from pydantic import SecretStr

    client, _ = api
    client.app.state.settings.retrieval_db_password = SecretStr("fixture-only")
    trade_pool = AsyncMock()
    client.app.state.get_trade_pool = trade_pool
    trade = AsyncMock(
        return_value=[
            market.TradeObservation(
                indicator_code="NE.TRD.GNFS.ZS",
                economy_code="GBR",
                reporting_year=2025,
                unit="percent_of_gdp",
                observed_value=None,
                observation_status="missing",
                retrieved_at=CUTOFF,
                source_revision="trade-fixture",
                attribution="Fixture attribution",
            )
        ]
    )
    monkeypatch.setattr(market, "trade_context", trade)
    headers = {"Authorization": "Bearer owner"}
    observed = PARAMS | {"evidence_mode": "observed", "target_market": "GBR"}
    stale = client.get(
        URL, params=observed | {"expected_revision": "2"}, headers=headers
    )
    assert stale.status_code == 409
    demo = client.get(
        URL, params=observed | {"evidence_mode": "synthetic_demo"}, headers=headers
    )
    assert demo.json()["trade_context"] is None
    trade_pool.assert_not_awaited()

    response = client.get(URL, params=observed, headers=headers)
    assert response.status_code == 200
    assert response.json()["trade_context"]["kind"] == "aggregate_trade"
    assert response.json()["trade_context"]["observations"][0]["observed_value"] is None
    assert response.json()["coverage"]["eligible_listing_count"] == 0
    trade.assert_awaited_once_with(trade_pool.return_value, "GBR")

    trade_pool.side_effect = ProfileDatabaseError("fixture outage")
    unavailable = client.get(URL, params=observed, headers=headers)
    assert unavailable.status_code == 200
    assert unavailable.json()["trade_context"] is None
    assert "fixture outage" not in unavailable.text


@pytest.mark.parametrize(
    ("query", "token", "status", "code"),
    [
        ({}, None, 401, "AUTH_REQUIRED"),
        ({}, "other", 404, "RESOURCE_NOT_FOUND"),
        ({"expected_revision": "2"}, "owner", 409, "PRODUCT_VERSION_CONFLICT"),
        ({"evidence_mode": "demo"}, "owner", 422, "VALIDATION_ERROR"),
        ({"target_market": "GB"}, "owner", 422, "VALIDATION_ERROR"),
        ({"currency": "ZZZ"}, "owner", 422, "UNSUPPORTED_CURRENCY"),
        ({"offer_basis": "pack"}, "owner", 422, "UNSUPPORTED_OFFER_BASIS"),
        ({"owner_id": "foreign"}, "owner", 422, "VALIDATION_ERROR"),
        ({"reference_date": "2026-12-08"}, "owner", 422, "VALIDATION_ERROR"),
        ({"comparison_type": "batik_clothing"}, "owner", 422, "VALIDATION_ERROR"),
    ],
)
def test_rejections_do_not_open_market_reader(api, query, token, status, code):
    client, pool = api
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    response = client.get(URL, params=PARAMS | query, headers=headers)
    assert response.status_code == status
    assert response.json()["error"]["code"] == code
    assert response.headers["Cache-Control"] == "private, no-store"
    pool.assert_not_awaited()


def test_duplicate_query_and_reader_unavailability(api):
    client, pool = api
    headers = {"Authorization": "Bearer owner"}
    duplicate = client.get(
        URL, params=[*PARAMS.items(), ("evidence_mode", "observed")], headers=headers
    )
    assert duplicate.status_code == 422
    pool.assert_not_awaited()
    pool.side_effect = ProfileDatabaseError("ignore internal detail")
    unavailable = client.get(URL, params=PARAMS, headers=headers)
    assert unavailable.status_code == 503
    assert unavailable.json()["error"]["code"] == "SERVICE_UNAVAILABLE"
    assert "ignore internal detail" not in unavailable.text


def test_not_mapped_and_missing_comparison_type_are_controlled():
    unmapped = replace(PRODUCT_CONTEXT, category="textile_fabric", comparison_type=None)
    result = market.select_candidates(replace(scope(), product=unmapped), [])
    response = market.availability(result, CUTOFF)
    assert response.status == "missing_product_information"
    assert response.missing_product_criteria == ["category", "comparison_type"]


def test_authoritative_confirmation_is_scoped_to_eligible_context(monkeypatch):
    owned = AsyncMock(
        return_value={
            "category": "accessory",
            "revision": 3,
            "status": "active",
            "craft_type": "batik",
        }
    )
    confirmed = AsyncMock(return_value=[{"product_type": "Scarf"}])
    monkeypatch.setattr(products, "owned_product", owned)
    monkeypatch.setattr(products, "many", confirmed)
    query = scope(comparison_type=None).query
    result = asyncio.run(market.product_context(object(), OWNER, PRODUCT, query))
    assert result.comparison_type_origin == "current_confirmation"
    sql, parameters = confirmed.await_args.args[1:]
    assert "a.confirmed_revision = %s" in sql and "i.state = 'ready'" in sql
    assert parameters == (OWNER, PRODUCT, 3)
    confirmed.return_value = [{"product_type": "Scarf"}, {"product_type": "Bag"}]
    result = asyncio.run(market.product_context(object(), OWNER, PRODUCT, query))
    assert result.comparison_type is None
