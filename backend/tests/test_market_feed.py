from datetime import datetime, timedelta, timezone
from decimal import Decimal
from unittest.mock import Mock
from uuid import uuid4

import pytest

from app.modules import evidence_etl as etl
from app.modules import evidence_load as gold
from app.modules import market_feed as feed
from app.modules import market_intelligence as market
from app.modules.ingestion import (
    ArtifactStore,
    IngestionError,
    canonical_json,
    now,
    revision_checkpoint,
)
from app.schemas.evidence import DataSource, IngestionRun, MarketObservation
from app.schemas.market_intelligence import AvailabilityQuery
from scripts import ingest_evidence

CUTOFF = datetime(2026, 12, 8, 23, 59, tzinfo=timezone.utc)
OFFER = {
    "external_id": "fictional-r3-scarf-01",
    "market": "DEU",
    "product_type": "batik_scarf",
    "title": "Fictional cotton batik scarf",
    "description": "Fictional partner feed sample.",
    "observed_at": "2026-12-08T11:30:00+05:30",
    "offer_basis": "each",
    "materials": ["cotton"],
    "colours": ["blue"],
    "craft_technique": "wax_resist",
    "asking_price": "25.00000001",
    "currency": "EUR",
    "offer_kind": "fixed",
    "listing_condition": "new",
    "tax_included": False,
    "availability": "in_stock",
}


def registered(*, synthetic=True):
    return DataSource(
        id=uuid4(),
        code="fictional-partner",
        name="Offline fictional partner fixture",
        kind="synthetic" if synthetic else "marketplace",
        official_url=None if synthetic else "https://partner.example.test/",
        authorization_reference=None
        if synthetic
        else "https://partner.example.test/rights",
        permission_revision="fictional-r3-v1",
        permission_expires_at=now() + timedelta(days=5),
        authorization_status="verified",
        reviewed_on=now().date(),
        active=True,
        can_collect=True,
        can_retain=True,
        can_analyze=True,
        retention_rule="Fictional test only",
        attribution="Invented partner fixture",
        permitted_scope={
            "synthetic_only": synthetic,
            "direct_market_feed": {
                "markets": ["DEU"],
                "product_types": ["batik_scarf"],
                "fields": sorted(set(OFFER) | (set() if synthetic else {"source_url"})),
            },
        },
    )


def cli_args(path, source, *, dry=False):
    flags = [
        "partner-feed",
        source.code,
        "--permission-revision",
        source.permission_revision,
        "--file",
        str(path),
    ]
    return ingest_evidence.parser().parse_args(flags + (["--dry-run"] if dry else []))


def capture(tmp_path, dataset, source=None):
    source = source or registered()
    fixture = tmp_path / "fictional-feed.json"
    fixture.write_bytes(canonical_json(dataset))
    runs = Mock()
    runs.source.return_value = source
    store = ArtifactStore(tmp_path / "artifacts")
    run = IngestionRun(
        id=uuid4(),
        source_id=source.id,
        is_synthetic=source.kind == "synthetic",
        run_type="market",
        snapshot_key="offline-feed-v1",
        pipeline_version=feed.BRONZE_VERSION,
        checkpoint=revision_checkpoint(source),
        started_at=now() - timedelta(seconds=1),
    )
    runs.start.return_value = run
    ingest_evidence.execute(cli_args(fixture, source), runs, store)
    runs.start.assert_called_once_with(
        source, "market", pipeline_version=feed.BRONZE_VERSION
    )
    checksum = runs.finish.call_args.kwargs["digest"]
    runs.status.return_value = {
        "source": source.code,
        "is_synthetic": run.is_synthetic,
        "run_type": run.run_type,
        "status": "succeeded",
        "pipeline_version": run.pipeline_version,
        "started_at": run.started_at,
        "completed_at": now(),
        "artifact_sha256": checksum,
        "checkpoint": f"raw_complete:{checksum}:{run.checkpoint.split(':')[1]}",
    }
    return runs, store, etl.capture(runs, store, run.id)


@pytest.mark.parametrize(
    "change",
    ["expired", "withdrawn", "no_analytics", "wrong_revision", "no_feed_grant"],
)
def test_unauthorized_source_is_blocked_before_reading_a_file(
    monkeypatch, tmp_path, change
):
    source = registered()
    alterations = {
        "expired": {"permission_expires_at": now() - timedelta(seconds=1)},
        "withdrawn": {"active": False},
        "no_analytics": {"can_analyze": False},
        "wrong_revision": {"permission_revision": "superseded"},
        "no_feed_grant": {"permitted_scope": {"synthetic_only": True}},
    }
    runs = Mock()
    runs.source.return_value = source.model_copy(update=alterations[change])
    read = Mock()
    monkeypatch.setattr(feed, "read_feed", read)
    with pytest.raises(IngestionError) as error:
        ingest_evidence.execute(cli_args(tmp_path / "dummy.json", source), runs, Mock())
    assert error.value.code == "authorization"
    read.assert_not_called()
    runs.start.assert_not_called()


@pytest.mark.parametrize(
    "change",
    [
        {"market": "GBR"},
        {"product_type": "textile_bag"},
        {"image_url": "https://example.test/art"},
    ],
)
def test_out_of_scope_data_never_reaches_bronze(tmp_path, change):
    source = registered()
    runs = Mock()
    runs.source.return_value = source
    path = tmp_path / "fictional.json"
    path.write_bytes(canonical_json([OFFER | change]))
    store = ArtifactStore(tmp_path / "data")
    with pytest.raises(IngestionError) as error:
        ingest_evidence.execute(cli_args(path, source), runs, store)
    assert error.value.code == "authorization"
    runs.start.assert_not_called()
    assert not store.root.exists()


def test_dry_run_does_not_create_a_run_or_artifact(tmp_path):
    source = registered()
    path = tmp_path / "fictional.json"
    path.write_bytes(canonical_json([OFFER]))
    runs = Mock()
    runs.source.return_value = source
    store = ArtifactStore(tmp_path / "data")
    ingest_evidence.execute(cli_args(path, source, dry=True), runs, store)
    runs.start.assert_not_called()
    assert not store.root.exists()


def test_fictional_bronze_silver_gold_replay_and_quarantine(tmp_path):
    missing = {
        key: value
        for key, value in OFFER.items()
        if key not in {"asking_price", "currency", "availability"}
    }
    records = [
        OFFER,
        OFFER | {"observed_at": "2026-12-08T06:00:00Z"},
        missing | {"external_id": "fictional-missing", "description": None},
        OFFER | {"external_id": "fictional-invalid", "asking_price": "25.000000001"},
        OFFER | {"external_id": "fictional-conflict", "asking_price": "20"},
        OFFER | {"external_id": "fictional-conflict", "asking_price": "30"},
    ]
    runs, store, raw = capture(tmp_path, records)
    silver = etl.transform(raw)
    assert raw.manifest["classification"] == "synthetic"
    assert raw.transformation_version == feed.SILVER_VERSION
    assert silver.summary["counts"] == {
        "input": 6,
        "accepted": 2,
        "rejected": 0,
        "quarantined": 3,
        "warning": 2,
        "replay": 1,
    }
    assert len(silver.records["market_listings"]) == 2
    normal, incomplete = silver.records["market_observations"]
    assert (
        normal["asking_price"] == "25.00000001"
        and normal["observed_at"] == "2026-12-08T06:00:00Z"
    )
    assert incomplete["field_states"]["asking_price"] == "missing"
    assert incomplete["field_states"]["description"] == "unknown"
    silver_store = gold.SilverStore(store)
    manifest = silver_store.persist(runs, raw, silver)
    assert silver_store.verify(runs, raw, etl.transform(raw)) == manifest

    item = silver.records["market_observations"][0]
    connection = Mock()
    first_run, next_run = uuid4(), uuid4()
    connection.execute.return_value.fetchone.side_effect = [
        {"id": item["id"]},
        None,
        MarketObservation.model_validate(item | {"run_id": first_run}).model_dump(),
    ]
    assert gold.insert_evidence(connection, "market_observations", item, first_run)
    assert not gold.insert_evidence(connection, "market_observations", item, next_run)
    gold.start(runs, raw, manifest["silver_sha256"])
    assert "market" in runs.connection.execute.call_args.args[1]


def test_scope_drift_blocks_transform_and_gold(tmp_path):
    runs, store, raw = capture(tmp_path, [OFFER])
    source = raw.source
    narrowed = source.permitted_scope["direct_market_feed"] | {
        "fields": sorted(set(OFFER) - {"description"})
    }
    runs.source.return_value = source.model_copy(
        update={
            "permitted_scope": source.permitted_scope | {"direct_market_feed": narrowed}
        }
    )
    for action in (
        lambda: etl.capture(runs, store, raw.run_id),
        lambda: gold.start(runs, raw, "0" * 64),
    ):
        with pytest.raises(IngestionError) as error:
            action()
        assert error.value.code == "authorization"
    runs.connection.execute.assert_not_called()


def test_marketplace_links_are_bound_to_the_licensed_origin():
    source = registered(synthetic=False)
    scope = feed.scope_for(source, source.code, source.permission_revision, now())
    for url in (
        "https://other.example.test/item",
        "https://partner.example.test/item?token=x",
        "https://partner.example.test@other.example.test/item",
    ):
        with pytest.raises(IngestionError, match="outside its approved origin"):
            feed.rows(canonical_json([OFFER | {"source_url": url}]), source, scope)


def test_duplicate_json_keys_fail_before_retention():
    source = registered()
    scope = feed.scope_for(source, source.code, source.permission_revision, now())
    with pytest.raises(IngestionError, match="bounded UTF-8 JSON array"):
        feed.rows(b'[{"market":"DEU","market":"GBR"}]', source, scope)


def test_future_date_and_unsupported_unit_are_quarantined(tmp_path):
    _, _, raw = capture(
        tmp_path,
        [
            OFFER | {"observed_at": (now() + timedelta(days=1)).isoformat()},
            OFFER | {"offer_basis": "bundle"},
        ],
    )
    silver = etl.transform(raw)
    assert silver.summary["counts"]["quarantined"] == 2
    assert silver.records == {"market_listings": [], "market_observations": []}


def test_projection_shape_respects_mode_and_minimum_cohort(tmp_path):
    # All offers here are invented. Exercise the future observed path using a
    # controlled marketplace registry and projection, with zero database writes.
    source = registered(synthetic=False)
    records = [
        OFFER
        | {
            "external_id": f"fictional-{index}",
            "source_url": f"https://partner.example.test/item/{index}",
        }
        for index in range(5)
    ]
    _, _, raw = capture(tmp_path, records, source)
    silver = etl.transform(raw)
    assert raw.manifest["classification"] == "observed"
    assert not any(row["is_synthetic"] for row in silver.records["market_observations"])
    listings = {row["id"]: row for row in silver.records["market_listings"]}
    projected = []
    for row in silver.records["market_observations"]:
        typed = MarketObservation.model_validate(row | {"run_id": raw.run_id})
        listing = listings[row["listing_id"]]
        values = typed.model_dump() | {
            "evidence_mode": "observed",
            "market": listing["market"],
            "external_id": listing["external_id"],
            "observation_id": typed.id,
            "source_code": source.code,
            "attribution": source.attribution,
        }
        projected.append(
            market.Observation.model_validate(
                {key: values[key] for key in market.Observation.model_fields}
            )
        )
    product = market.ProductContext(
        uuid4(), 1, "accessory", "batik_scarf", "owner_selected"
    )
    query = AvailabilityQuery(
        expected_revision=1,
        evidence_mode="observed",
        target_market="DEU",
        currency="EUR",
        offer_basis="each",
        comparison_type="batik_scarf",
    )
    scope = market.Scope(query, product, CUTOFF)
    result = market.select_candidates(scope, projected)
    assert len(result.candidates) == 5
    assert all(row.asking_price == Decimal("25.00000001") for row in result.candidates)
    assert market.availability(result, CUTOFF).asking_price_cohort.status == "available"
    assert (
        market.availability(
            market.select_candidates(scope, projected[:-1]), CUTOFF
        ).asking_price_cohort.status
        == "unavailable"
    )
    observed_only = market.select_candidates(
        scope,
        [
            row.model_copy(update={"evidence_mode": "synthetic_demo"})
            for row in projected
        ],
    )
    assert not observed_only.candidates
