from datetime import timedelta
from decimal import Decimal
from unittest.mock import Mock
from uuid import uuid4

import pytest

from app.modules import evidence_etl as etl
from app.modules import evidence_load as gold
from app.modules import synthetic_market, world_bank
from app.modules.ingestion import (
    PIPELINE_VERSION,
    Artifact,
    ArtifactStore,
    IngestionError,
    canonical_json,
    now,
    revision_checkpoint,
)
from app.schemas.evidence import DataSource, IngestionRun
from scripts import etl_evidence


def source(synthetic: bool) -> DataSource:
    return DataSource(
        id=uuid4(),
        code=etl.MARKET_SOURCE if synthetic else etl.TRADE_SOURCE,
        name="Offline ETL fixture",
        kind="synthetic" if synthetic else "trade",
        official_url=None if synthetic else "https://example.test/trade",
        authorization_reference=None if synthetic else "https://example.test/rights",
        authorization_status="verified",
        permission_revision="fixture-v1",
        reviewed_on=now().date(),
        active=True,
        can_collect=True,
        can_retain=True,
        can_analyze=True,
        attribution="Offline fixture",
        retention_rule="Test only",
        permitted_scope={"synthetic_only": True}
        if synthetic
        else {"indicators": list(world_bank.INDICATORS)},
    )


def wdi_payloads():
    artifacts = []
    pages = []
    for code in world_bank.INDICATORS:
        name = f"{code}.p1"
        header = {
            "page": 1,
            "pages": 1,
            "total": 1,
            "per_page": 100,
            "sourceid": "2",
            "lastupdated": "2026-11-11",
        }
        payload = [
            {
                "indicator": {"id": code, "value": "Offline indicator"},
                "countryiso3code": "USA",
                "date": "2025",
                "value": "exact",
            }
        ]
        value = {
            "BX.GSR.MRCH.CD": b"4.987654321123",
            "BM.GSR.MRCH.CD": b"4.9876543211234",
            "NE.TRD.GNFS.ZS": b"null",
        }[code]
        content = canonical_json([header, payload]).replace(b'"exact"', value)
        artifacts.append(Artifact(name, content, 1))
        pages.append(
            {
                "artifact": name,
                "page": 1,
                "pages": 1,
                "total": 1,
                "records": 1,
                "status": 200,
                "endpoint": f"https://api.worldbank.org/v2/country/USA/indicator/{code}?format=json&source=2&date=2025:2025&page=1&per_page=100",
                "last_updated": header["lastupdated"],
                "retrieved_at": now().isoformat(),
            }
        )
    return artifacts, {
        "countries": ["USA"],
        "start_year": 2025,
        "end_year": 2025,
        "indicators": list(world_bank.INDICATORS),
        "pages": pages,
    }


def fixture(tmp_path, *, synthetic=False):
    data_source = source(synthetic)
    context = Mock()
    context.source.return_value = data_source
    run_type = "market" if synthetic else "trade"
    run = IngestionRun(
        id=uuid4(),
        source_id=data_source.id,
        is_synthetic=synthetic,
        run_type=run_type,
        snapshot_key="offline-v1",
        pipeline_version=PIPELINE_VERSION,
        started_at=now() - timedelta(seconds=2),
    )
    store = ArtifactStore(tmp_path)
    group = "market" if synthetic else "world_bank"
    artifacts, config = (
        synthetic_market.generate(synthetic_market.SyntheticScope(listings=2))
        if synthetic
        else wdi_payloads()
    )
    manifest = store.save(group, run, artifacts, config, lambda: data_source)
    context.status.return_value = {
        "source": data_source.code,
        "is_synthetic": synthetic,
        "run_type": run_type,
        "status": "succeeded",
        "pipeline_version": PIPELINE_VERSION,
        "started_at": run.started_at,
        "completed_at": now(),
        "artifact_sha256": manifest["raw_sha256"],
        "checkpoint": f"raw_complete:{manifest['raw_sha256']}:{revision_checkpoint(data_source).split(':')[1]}",
    }
    return context, store, group, run, manifest


def test_observed_trade_scope_units_decimal_and_valid_null(tmp_path):
    context, store, _, run, _ = fixture(tmp_path)
    raw = etl.capture(context, store, run.id)
    result = etl.transform(raw)
    rows = result.records["trade_indicator_observations"]
    assert {row["unit"] for row in rows} == {"current_usd", "percent_of_gdp"}
    assert rows[0]["observed_value"] == "4.987654321123"
    assert rows[1]["observed_value"] == "4.9876543211234"
    assert raw.transformation_version == "silver-v2"
    assert rows[-1]["observed_value"] is None
    assert rows[-1]["observation_status"] == "missing"
    assert rows[-1]["source_revision"] == "wdi-2:2026-11-11"
    assert result.summary["counts"] == {
        "accepted": 3,
        "input": 3,
        "quarantined": 0,
        "rejected": 0,
        "replay": 0,
        "warning": 1,
    }


@pytest.mark.parametrize(
    "action",
    ["modified", "missing", "hash", "version", "path", "counts", "classification"],
)
def test_bronze_integrity_fails_closed(tmp_path, action):
    context, store, group, run, manifest = fixture(tmp_path)
    directory = store.directory(group)
    raw = manifest["artifacts"][0]
    blob = directory / f"{raw['sha256']}.json"
    if action == "modified":
        content = blob.read_bytes()
        blob.write_bytes(b"x" + content[1:])
    elif action == "missing":
        blob.unlink()
    else:
        if action == "path":
            raw["name"] = "../outside"
            manifest["raw_sha256"] = etl.sha(canonical_json(manifest["artifacts"]))
            status = context.status.return_value
            status["artifact_sha256"] = manifest["raw_sha256"]
            status["checkpoint"] = (
                f"raw_complete:{manifest['raw_sha256']}:{revision_checkpoint(context.source.return_value).split(':')[1]}"
            )
        else:
            key, value = {
                "hash": ("raw_sha256", "0" * 64),
                "version": ("pipeline_version", "future"),
                "counts": ("record_count", 9999),
                "classification": ("classification", "synthetic"),
            }[action]
            manifest[key] = value
        (directory / f"{run.id}.manifest.json").write_bytes(canonical_json(manifest))
    with pytest.raises(IngestionError, match="integrity"):
        etl.capture(context, store, run.id)


@pytest.mark.parametrize(
    "change",
    [
        {"permission_revision": "changed"},
        {"active": False},
        {"authorization_status": "restricted"},
        {"can_analyze": False},
        {"permission_expires_at": now() - timedelta(seconds=1)},
    ],
)
def test_input_authorization_changes(tmp_path, change):
    context, store, _, run, _ = fixture(tmp_path)
    context.source.return_value = context.source.return_value.model_copy(update=change)
    with pytest.raises(IngestionError) as error:
        etl.capture(context, store, run.id)
    assert error.value.code == "authorization"


@pytest.mark.parametrize(
    ("patch", "rule"),
    [
        ({"indicator": {"id": "INVALID"}}, "indicator_invalid"),
        ({"countryiso3code": "ZZZ"}, "trade_scope_invalid"),
        ({"date": "1900"}, "trade_scope_invalid"),
        (
            {"value": Decimal("1.1234567890123456789")},
            "trade_precision_exceeds_storage",
        ),
        ({"value": float("nan")}, "trade_value_invalid"),
    ],
)
def test_classifies_invalid_trade_observations(tmp_path, patch, rule):
    context, store, _, run, _ = fixture(tmp_path)
    raw = etl.capture(context, store, run.id)
    code = world_bank.INDICATORS[0]
    _, rows = etl.decode(raw.blobs[f"{code}.p1"])
    with pytest.raises(etl.InvalidRecord) as error:
        etl.trade_observation(
            raw, rows[0] | patch, world_bank.TradeScope(), code, "fixture", now()
        )
    assert error.value.rule == rule


def test_market_history_and_isolated_edges(tmp_path):
    context, store, _, run, _ = fixture(tmp_path, synthetic=True)
    raw = etl.capture(context, store, run.id)
    assert raw.transformation_version == "silver-v1"
    silver = etl.transform(raw)
    assert etl.transform(raw).files() == silver.files()
    assert silver.summary["record_counts"] == {
        "market_listings": 2,
        "market_observations": 6,
    }
    assert silver.summary["observations_per_listing"] == {"3": 2}
    assert len(silver.edges) == 13 and all(result["matches"] for result in silver.edges)
    cases = {result["case"]: result["counts"] for result in silver.edges}
    assert cases["unknown_price"]["warning"] == 1
    assert cases["free_shipping"]["accepted"] == 1
    assert cases["restricted_source"]["quarantined"] == 1
    assert cases["missing_identifier"]["rejected"] == 1
    rows = etl.decode(raw.blobs["observations"])
    first = next(
        row
        for row in etl.decode(raw.blobs["edge_cases"])
        if row["case"] == "exact_precision"
    )
    listing_ids = {row["id"] for row in silver.records["market_listings"]}
    value, _ = etl.market_observation(raw, first["payload"], listing_ids)
    assert Decimal(value["asking_price"]) == Decimal("13.98765432")
    with pytest.raises(etl.InvalidRecord, match="money_precision"):
        etl.market_observation(
            raw, rows[0] | {"asking_price": "1.000000009"}, listing_ids
        )


@pytest.mark.parametrize(
    ("conflict", "new_revision", "wanted"),
    [
        (False, False, {"accepted": 1, "replay": 1}),
        (True, False, {"quarantined": 2}),
        (True, True, {"accepted": 2}),
    ],
)
def test_source_revision_deduplication(tmp_path, conflict, new_revision, wanted):
    context, store, _, run, manifest = fixture(tmp_path)
    raw = etl.capture(context, store, run.id)
    code = world_bank.INDICATORS[0]
    entry = manifest["artifacts"][0]
    _, rows = etl.decode(raw.blobs[entry["name"]])
    quality = etl.Quality()
    for index, price in enumerate(
        (Decimal("5.1"), Decimal("5.3") if conflict else Decimal("5.1"))
    ):
        quality.add(
            "trade_indicator_observations",
            entry,
            index,
            rows[0] | {"value": price},
            lambda value, index=index: etl.trade_observation(
                raw,
                value,
                world_bank.TradeScope(),
                code,
                f"rev-{index if new_revision else 0}",
                now(),
            ),
        )
    quality.finish("trade_indicator_observations")
    assert dict(quality.counts) == {"input": 2, **wanted}


def test_silver_integrity_and_dry_run(tmp_path):
    context, artifacts, _, run, _ = fixture(tmp_path)
    args = etl_evidence.parser().parse_args(["run", str(run.id), "--dry-run"])
    result = etl_evidence.execute(args, context, artifacts)
    folder = tmp_path / "processed"
    assert result["persistent_changes"] is False and not folder.exists()
    context.connection.assert_not_called()
    raw = etl.capture(context, artifacts, run.id)
    silver = etl.transform(raw)
    store = gold.SilverStore(artifacts)
    indexed = store.persist(context, raw, silver)
    assert store.persist(context, raw, silver) == indexed
    assert store.verify(context, raw, silver) == indexed
    store.file(f"{indexed['output_sha256']['quality_summary']}.json").write_bytes(b"{}")
    with pytest.raises(IngestionError, match="differs"):
        store.verify(context, raw, silver)


def test_gold_equivalent_and_conflicting_rows(tmp_path):
    context, store, _, run, _ = fixture(tmp_path)
    raw = etl.capture(context, store, run.id)
    batch = etl.transform(raw)
    item = batch.records["trade_indicator_observations"][0]
    connection = Mock()
    connection.execute.return_value.fetchone.return_value = {"id": item["id"]}
    assert gold.insert_evidence(
        connection, "trade_indicator_observations", item, run.id
    )
    saved = gold.TradeIndicatorObservation.model_validate(
        item | {"run_id": run.id}
    ).model_dump()
    connection.execute.return_value.fetchone.side_effect = [
        None,
        saved | {"run_id": uuid4()},
    ]
    assert not gold.insert_evidence(
        connection, "trade_indicator_observations", item, run.id
    )
    connection.execute.return_value.fetchone.side_effect = [
        None,
        saved | {"observed_value": Decimal(0)},
    ]
    with pytest.raises(gold.RowConflict):
        gold.insert_evidence(connection, "trade_indicator_observations", item, run.id)
