import hashlib
import json
from datetime import timedelta
from decimal import Decimal
from unittest.mock import Mock
from uuid import uuid4

import httpx
import pytest

from app.modules import synthetic_market, world_bank
from app.modules.ingestion import (
    PIPELINE_VERSION,
    Artifact,
    ArtifactStore,
    IngestionError,
    LocalRuns,
    authorize,
    now,
)
from app.schemas.evidence import DataSource, IngestionRun
from scripts import ingest_evidence


@pytest.fixture
def source() -> DataSource:
    return DataSource(
        id=uuid4(),
        code=world_bank.SOURCE,
        name="Offline WDI protocol fixture",
        kind="trade",
        official_url="https://example.test/provider",
        authorization_status="verified",
        authorization_reference="https://example.test/rights",
        permission_revision="fixture-v1",
        reviewed_on=now().date(),
        active=True,
        can_collect=True,
        can_retain=True,
        can_analyze=True,
        retention_rule="Test only",
        attribution="Offline protocol fixture",
        permitted_scope={"indicators": list(world_bank.INDICATORS)},
    )


def test_authorized_source(source):
    assert authorize(source, source.code, "trade", "fixture-v1", now()) == source


@pytest.mark.parametrize(
    "changes",
    [
        {"authorization_status": "pending"},
        {"authorization_status": "restricted"},
        {"active": False},
        {"can_retain": False},
        {"can_collect": False},
        {"can_analyze": False},
        {"permission_revision": "changed"},
        {"code": "wrong-source"},
        {"authorization_reference": None},
        {"permission_expires_at": now() - timedelta(seconds=1)},
    ],
)
def test_source_denied(source, changes):
    with pytest.raises(IngestionError, match="not authorized"):
        authorize(
            source.model_copy(update=changes), source.code, "trade", "fixture-v1", now()
        )


@pytest.mark.parametrize("provider", ["etsy", "ebay"])
def test_marketplace_stops_before_external_requests(
    monkeypatch, source, tmp_path, provider
):
    http_requests = Mock(side_effect=AssertionError("Unexpected HTTP"))
    monkeypatch.setattr(httpx.Client, "send", http_requests)
    runs = Mock()
    runs.source.return_value = source.model_copy(
        update={
            "code": provider,
            "kind": "marketplace",
            "authorization_status": "pending",
        }
    )
    args = ingest_evidence.parser().parse_args(["marketplace", provider])
    with pytest.raises(IngestionError) as error:
        ingest_evidence.execute(args, runs, ArtifactStore(tmp_path))
    assert error.value.code == "authorization"
    http_requests.assert_not_called()
    runs.start.assert_not_called()


def make_page(request, *, pages=1):
    page = int(request.url.params["page"])
    indicator = request.url.path.rsplit("/", 1)[-1]
    metadata = {
        "page": str(page),
        "pages": pages,
        "total": pages,
        "sourceid": "2",
        "lastupdated": "2026-09-30",
    }
    record = {
        "indicator": {"id": indicator},
        "countryiso3code": "LKA",
        "date": str(2024 + page - 1),
        "value": None if page == 1 else "exact",
    }
    payload = json.dumps([metadata, [record]]).replace('"exact"', "123.987654321987")
    return httpx.Response(200, stream=httpx.ByteStream(payload.encode()))


def test_world_bank_pagination_keeps_null_and_exact_raw_money(source):
    with httpx.Client(
        transport=httpx.MockTransport(lambda req: make_page(req, pages=2))
    ) as client:
        artifacts, metadata = world_bank.collect(
            client, world_bank.TradeScope(), lambda: source
        )
    assert metadata["requests"] == 6
    assert sum(page["missing"] for page in metadata["pages"]) == 3
    assert len(artifacts) == 6
    assert json.loads(artifacts[0].content)[1][0]["value"] is None
    assert json.loads(artifacts[1].content, parse_float=Decimal)[1][0][
        "value"
    ] == Decimal("123.987654321987")


@pytest.mark.parametrize("transient", [429, 502, "timeout"])
def test_world_bank_retries_transient_response(source, transient):
    attempts = []

    def respond(request):
        attempts.append(request)
        if len(attempts) == 1:
            if transient == "timeout":
                raise httpx.ReadTimeout("mock timeout")
            return httpx.Response(transient, headers={"Retry-After": "1"})
        return make_page(request)

    sleep = Mock()
    with httpx.Client(transport=httpx.MockTransport(respond)) as client:
        _, result = world_bank.collect(
            client, world_bank.TradeScope(), lambda: source, sleep=sleep
        )
    assert result["requests"] == 4
    sleep.assert_called_once_with(0.5 if transient == "timeout" else 1)


@pytest.mark.parametrize(
    ("status", "code", "attempts"),
    [
        (301, "validation", 1),
        (403, "authorization", 1),
        (404, "validation", 1),
        (429, "rate_limit", 3),
        (503, "transport", 3),
    ],
)
def test_world_bank_bounded_error_paths(source, status, code, attempts):
    transport = Mock(
        return_value=httpx.Response(
            status, headers={"Location": "https://example.test/redirect"}
        )
    )
    with (
        httpx.Client(
            transport=httpx.MockTransport(transport), follow_redirects=True
        ) as client,
        pytest.raises(IngestionError) as error,
    ):
        world_bank.collect(
            client, world_bank.TradeScope(), lambda: source, sleep=Mock()
        )
    assert error.value.code == code
    assert transport.call_count == attempts


def test_long_retry_after_is_respected(source):
    transport = Mock(return_value=httpx.Response(429, headers={"Retry-After": "60"}))
    sleep = Mock()
    with (
        httpx.Client(transport=httpx.MockTransport(transport)) as client,
        pytest.raises(IngestionError, match="HTTP 429"),
    ):
        world_bank.collect(client, world_bank.TradeScope(), lambda: source, sleep=sleep)
    transport.assert_called_once()
    sleep.assert_not_called()


@pytest.mark.parametrize(
    ("payload", "bound", "message"),
    [(b"{}", 32, "structure"), (b"x" * 64, 32, "size limit")],
)
def test_response_limits_and_malformed_envelopes(source, payload, bound, message):
    def respond(_):
        return httpx.Response(200, stream=httpx.ByteStream(payload))

    with (
        httpx.Client(transport=httpx.MockTransport(respond)) as client,
        pytest.raises(IngestionError, match=message),
    ):
        world_bank.collect(
            client,
            world_bank.TradeScope(),
            lambda: source,
            limits=world_bank.Limits(max_bytes=bound),
        )


def test_request_budget_and_endpoint_allowlist(source):
    with pytest.raises(IngestionError, match="Unapproved WDI endpoint"):
        world_bank.endpoint(world_bank.TradeScope(), "https://example.test/unsafe")
    with (
        httpx.Client(transport=httpx.MockTransport(make_page)) as client,
        pytest.raises(IngestionError, match="budget"),
    ):
        world_bank.collect(
            client,
            world_bank.TradeScope(),
            lambda: source,
            limits=world_bank.Limits(max_requests=1),
        )


def test_dry_run_has_no_external_requests_or_writes(monkeypatch, source, tmp_path):
    requests = Mock()
    monkeypatch.setattr(httpx.Client, "send", requests)
    runs = Mock()
    runs.source.return_value = source
    ingest_evidence.execute(
        ingest_evidence.parser().parse_args(["world-bank", "--dry-run"]),
        runs,
        ArtifactStore(tmp_path),
    )
    runs.start.assert_not_called()
    requests.assert_not_called()
    assert not list(tmp_path.iterdir())


def test_synthetic_generation_is_deterministic_and_separates_edges():
    scope = synthetic_market.SyntheticScope()
    artifacts, metadata = synthetic_market.generate(scope)
    assert (artifacts, metadata) == synthetic_market.generate(scope)
    listings, observations, edges = [
        json.loads(artifact.content) for artifact in artifacts
    ]
    assert len(listings) == len({row["external_id"] for row in listings}) == 300
    assert (
        len(observations)
        == len({row["observation_key"] for row in observations})
        == 900
    )
    assert metadata["category_counts"] == {
        "batik_scarf": 90,
        "batik_clothing": 60,
        "textile_bag": 60,
        "cushion_cover": 45,
        "table_textile": 45,
    }
    assert set(metadata["market_counts"].values()) == {60}
    assert all(
        row["is_synthetic"] and row["source_code"] == synthetic_market.SOURCE
        for row in listings + observations
    )
    assert all(row["observed_at"] for row in observations)
    assert sorted(row["observed_at"] for row in observations[:3]) == [
        row["observed_at"] for row in observations[:3]
    ]
    assert all(
        Decimal(row["asking_price"]).as_tuple().exponent == -2 for row in observations
    )
    assert all(row["classification"] == "synthetic_test_only" for row in edges)
    assert len(edges) == 13 and any(row["expected"] == "invalid" for row in edges)


def run_fixture(source):
    return IngestionRun(
        id=uuid4(),
        source_id=source.id,
        is_synthetic=False,
        run_type="trade",
        snapshot_key="fixture",
        pipeline_version=PIPELINE_VERSION,
        checkpoint="revision:fixture",
        started_at=now(),
    )


def test_artifacts_hash_replay_and_incomplete_handling(tmp_path, source):
    run = run_fixture(source)
    store = ArtifactStore(tmp_path)
    with pytest.raises(IngestionError, match="incomplete"):
        store.inspect("world_bank", run.id, source)
    first = Artifact("fixture", b"[]", 0)
    manifest = store.save("world_bank", run, [first], {}, lambda: source)
    replay = store.save("world_bank", run_fixture(source), [first], {}, lambda: source)
    assert manifest["raw_sha256"] == replay["raw_sha256"]
    assert (
        manifest["artifacts"][0]["sha256"] == hashlib.sha256(first.content).hexdigest()
    )
    assert store.inspect("world_bank", run.id, source) == manifest
    assert len(list(store.directory("world_bank").glob("*.json"))) == 3
    assert not list(store.directory("world_bank").glob(".partial-*"))
    assert "credential" not in json.dumps(manifest)
    blob = store.directory("world_bank") / f"{manifest['artifacts'][0]['sha256']}.json"
    blob.write_bytes(b"broken")
    with pytest.raises(IngestionError, match="corrupt"):
        store.inspect("world_bank", run.id, source)


def test_artifact_path_traversal_and_permission_change(tmp_path, source):
    store = ArtifactStore(tmp_path)
    with pytest.raises(IngestionError, match="Unknown artifact group"):
        store.directory("../../outside")
    directory = store.directory("world_bank")
    with pytest.raises(IngestionError, match="escapes"):
        store.path(directory, "../outside")
    revoked = Mock(side_effect=IngestionError("authorization", "Revoked"))
    with pytest.raises(IngestionError, match="Revoked"):
        store.save(
            "world_bank",
            run_fixture(source),
            [Artifact("fixture", b"[]", 0)],
            {},
            revoked,
        )
    assert not list(tmp_path.iterdir())


@pytest.mark.parametrize(("digest", "failure"), [("a" * 64, None), (None, "timeout")])
def test_run_completion_uses_only_granted_checkpoint_fields(source, digest, failure):
    connection = Mock()
    connection.execute.return_value.rowcount = 1
    run = run_fixture(source)
    LocalRuns(connection).finish(run, digest=digest, failure=failure)
    statement, values = connection.execute.call_args.args
    assert "artifact_sha256" not in statement and "accepted_count" not in statement
    assert values[1] == ("failed" if failure else "succeeded")
    assert values[2] == failure
    assert str(values[3]).startswith(
        "raw_incomplete:" if failure else f"raw_complete:{digest}:"
    )
