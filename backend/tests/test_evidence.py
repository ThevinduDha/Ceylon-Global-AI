import json
from decimal import Decimal
from pathlib import Path

import pytest
from pydantic import ValidationError

from app.schemas.evidence import (
    DataQualityResult,
    DataSource,
    IngestionRun,
    KnowledgeChunk,
    KnowledgeDocument,
    KnowledgeDocumentVersion,
    MarketListing,
    MarketObservation,
    TradeIndicatorObservation,
)

FIXTURE_PATH = Path(__file__).parent / "fixtures" / "synthetic_evidence.json"
FIXTURES = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
MODELS = {
    "data_sources": DataSource,
    "ingestion_runs": IngestionRun,
    "market_listings": MarketListing,
    "market_observations": MarketObservation,
    "trade_indicator_observations": TradeIndicatorObservation,
    "knowledge_documents": KnowledgeDocument,
    "knowledge_document_versions": KnowledgeDocumentVersion,
    "knowledge_chunks": KnowledgeChunk,
    "data_quality_results": DataQualityResult,
}


@pytest.mark.parametrize("table", MODELS)
def test_synthetic_contracts(table: str) -> None:
    for payload in FIXTURES[table]:
        record = MODELS[table].model_validate(payload)
        assert MODELS[table].model_validate_json(record.model_dump_json()) == record


def test_money_and_trade_distinguish_null_from_zero() -> None:
    missing, priced = [
        MarketObservation.model_validate(p) for p in FIXTURES["market_observations"]
    ]
    assert missing.asking_price is None
    assert priced.asking_price == Decimal("13.98765432")
    assert priced.shipping_price == Decimal(0)
    assert priced.model_dump(mode="json")["asking_price"] == "13.98765432"
    missing_trade, zero_trade = [
        TradeIndicatorObservation.model_validate(p)
        for p in FIXTURES["trade_indicator_observations"]
    ]
    assert missing_trade.observed_value is None
    assert zero_trade.observed_value == Decimal(0)


@pytest.mark.parametrize(
    "value",
    ["1.2345678912345", "-1234.123456789012345678", "999999999999999999"],
)
def test_trade_contract_preserves_exact_value(value: str) -> None:
    record = TradeIndicatorObservation.model_validate(
        FIXTURES["trade_indicator_observations"][1] | {"observed_value": value}
    )
    assert record.observed_value == Decimal(value)
    assert record.model_dump(mode="json")["observed_value"] == value


@pytest.mark.parametrize("value", ["1.1234567890123456789", "1000000000000000000"])
def test_trade_contract_rejects_excess_scale_or_magnitude(value: str) -> None:
    with pytest.raises(ValidationError):
        TradeIndicatorObservation.model_validate(
            FIXTURES["trade_indicator_observations"][1] | {"observed_value": value}
        )


@pytest.mark.parametrize("price", [float("inf"), 13.5, "NaN", "-1", "1.000000000"])
def test_reject_inexact_or_invalid_money(price: object) -> None:
    with pytest.raises(ValidationError):
        MarketObservation.model_validate(
            FIXTURES["market_observations"][1] | {"asking_price": price}
        )


@pytest.mark.parametrize(
    ("table", "patch"),
    [
        ("data_sources", {"authorization_status": "pending"}),
        ("market_listings", {"is_synthetic": False}),
        ("ingestion_runs", {"status": "failed"}),
        ("ingestion_runs", {"started_at": "2026-12-08T12:00:00"}),
        ("market_observations", {"external_listing_id": "extra"}),
        ("market_observations", {"source_updated_at": "2026-12-09T12:00:00Z"}),
        ("market_observations", {"asking_price": "1", "currency": "US"}),
        ("trade_indicator_observations", {"observed_value": "0"}),
        ("knowledge_document_versions", {"permission_status": "pending"}),
        ("knowledge_chunks", {"page_number": None, "section": None}),
        ("data_quality_results", {"source_record_key": ""}),
    ],
)
def test_reject_invalid_contracts(table: str, patch: dict[str, object]) -> None:
    with pytest.raises(ValidationError):
        MODELS[table].model_validate(FIXTURES[table][0] | patch)
