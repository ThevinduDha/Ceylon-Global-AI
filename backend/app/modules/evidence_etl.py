"""Verify authorized Bronze input and produce deterministic Silver records."""

import hashlib
import json
import re
from collections import Counter
from dataclasses import dataclass, field
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from typing import Literal
from urllib.parse import parse_qs, urlsplit
from uuid import UUID, uuid5

from pydantic import ValidationError

from app.modules import market_feed, synthetic_market, world_bank
from app.modules.ingestion import (
    PIPELINE_VERSION,
    ArtifactStore,
    IngestionError,
    LocalRuns,
    authorize,
    canonical_json,
    now,
    revision_checkpoint,
)
from app.schemas.evidence import (
    TRADE_MAX_SCALE,
    DataSource,
    MarketListing,
    MarketObservation,
    TradeIndicatorObservation,
)

MARKET_SOURCE = synthetic_market.SOURCE
TRADE_SOURCE = world_bank.SOURCE
UNITS = {
    "BX.GSR.MRCH.CD": "current_usd",
    "BM.GSR.MRCH.CD": "current_usd",
    "NE.TRD.GNFS.ZS": "percent_of_gdp",
}
CATEGORIES = {item[2]: item[1] for item in synthetic_market.CATALOGUE}
CURRENCIES = dict(synthetic_market.MARKETS)
DIMENSION_UNITS = {"cm": "cm", "centimeter": "cm", "in": "in", "inch": "in"}
MAX_RECORDS = 13_500
MAX_BLOB = 16 * 1024 * 1024


def sha(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


def decimal_text(value: Decimal) -> str:
    if value.is_zero():
        return "0"
    sign, digits, exponent = value.as_tuple()
    significant = len(digits)
    while digits[significant - 1] == 0:
        significant -= 1
        exponent += 1
    return str(Decimal((sign, digits[:significant], exponent)))


def signature_value(value: object) -> object:
    if isinstance(value, Decimal) or type(value) is int:
        # Keep the numeric type distinguishable from a provider-supplied string.
        number = Decimal(value)
        return {"decimal": decimal_text(number)} if number.is_finite() else str(number)
    if isinstance(value, dict):
        return {key: signature_value(item) for key, item in value.items()}
    if isinstance(value, list):
        return [signature_value(item) for item in value]
    return value


def decode(data: bytes) -> object:
    return json.loads(data, parse_float=Decimal, parse_constant=Decimal)


class InvalidRecord(Exception):
    def __init__(self, rule: str, outcome: str = "rejected"):
        self.rule = rule
        self.outcome = outcome


@dataclass(frozen=True)
class Bronze:
    run_id: UUID
    source: DataSource
    manifest: dict
    blobs: dict[str, bytes]
    started_at: datetime
    completed_at: datetime

    @property
    def digest(self) -> str:
        return self.manifest["raw_sha256"]

    @property
    def synthetic(self) -> bool:
        return self.source.kind == "synthetic"

    @property
    def partner_feed(self) -> bool:
        return self.manifest.get("pipeline_version") == market_feed.BRONZE_VERSION

    @property
    def run_type(self) -> Literal["market", "trade"]:
        return "market" if self.synthetic or self.partner_feed else "trade"

    @property
    def transformation_version(self) -> str:
        if self.partner_feed:
            return market_feed.SILVER_VERSION
        return "silver-v1" if self.synthetic else "silver-v2"

    @property
    def trade_scale(self) -> int:
        # Keep prior synthetic manifest metadata intact. It has no trade evidence.
        return 12 if self.synthetic else TRADE_MAX_SCALE

    def recheck(self, runs: LocalRuns) -> DataSource:
        current = authorize(
            runs.source(self.source.code),
            self.source.code,
            self.source.kind,
            self.source.permission_revision,
            now(),
        )
        if (
            current.id != self.source.id
            or current.attribution != self.manifest["attribution"]
            or current.retention_rule != self.manifest["retention_rule"]
            or current.authorization_reference
            != self.manifest["authorization_reference"]
            or current.permitted_scope != self.source.permitted_scope
            or (
                self.partner_feed
                and self.manifest["collection"] != market_feed.collection(current)
            )
        ):
            raise IngestionError(
                "authorization", "Source policy changed after capture."
            )
        if self.partner_feed:
            market_feed.scope_for(
                current, self.source.code, self.source.permission_revision, now()
            )
        return current


def capture(runs: LocalRuns, store: ArtifactStore, run_id: UUID) -> Bronze:
    row = runs.status(run_id)
    direct = row["pipeline_version"] == market_feed.BRONZE_VERSION
    group, kind, run_type = {
        TRADE_SOURCE: ("world_bank", "trade", "trade"),
        MARKET_SOURCE: ("market", "synthetic", "market"),
    }.get(row["source"], ("", "", ""))
    if direct:
        group, kind, run_type = (
            market_feed.GROUP,
            "synthetic" if row["is_synthetic"] else "marketplace",
            "market",
        )
    digest = row["artifact_sha256"]
    if (
        not group
        or row["status"] != "succeeded"
        or row["pipeline_version"] not in {PIPELINE_VERSION, market_feed.BRONZE_VERSION}
        or row["run_type"] != run_type
        or row["is_synthetic"] != (kind == "synthetic")
        or not isinstance(digest, str)
        or not re.fullmatch(r"[0-9a-f]{64}", digest)
    ):
        raise IngestionError(
            "authorization", "The run is not an eligible Bronze capture."
        )
    source = runs.source(row["source"])
    authorize(source, row["source"], kind, source.permission_revision, now())
    if direct:
        market_feed.scope_for(source, row["source"], source.permission_revision, now())
    if (
        row["checkpoint"]
        != f"raw_complete:{digest}:{revision_checkpoint(source).split(':')[1]}"
    ):
        raise IngestionError(
            "authorization", "The Bronze permission revision is not current."
        )
    directory = store.directory(group)
    try:
        manifest_file = store.path(directory, f"{run_id}.manifest.json")
        if manifest_file.stat().st_size > 128 * 1024:
            raise ValueError
        manifest = json.loads(manifest_file.read_bytes())
        if direct and manifest.get("collection") != market_feed.collection(source):
            raise IngestionError(
                "authorization", "Partner feed scope changed after capture."
            )
        entries = manifest["artifacts"]
        expected = {
            "run_id": str(run_id),
            "source": source.code,
            "classification": "synthetic" if kind == "synthetic" else "observed",
            "permission_revision": source.permission_revision,
            "pipeline_version": row["pipeline_version"],
            "raw_sha256": digest,
            "state": "raw_complete",
            "transformation": "pending",
            "loading": "pending",
            "attribution": source.attribution,
            "retention_rule": source.retention_rule,
            "authorization_reference": source.authorization_reference,
        }
        if (
            any(manifest.get(key) != value for key, value in expected.items())
            or not 1 <= len(entries) <= 15
            or sha(canonical_json(entries)) != digest
            or not row["started_at"]
            <= datetime.fromisoformat(manifest["captured_at"])
            <= row["completed_at"]
        ):
            raise ValueError
        blobs = {}
        record_count = 0
        for entry in entries:
            name, checksum = entry["name"], entry["sha256"]
            if (
                not re.fullmatch(r"[A-Za-z0-9_.-]{1,64}", name)
                or name in blobs
                or not re.fullmatch(r"[0-9a-f]{64}", checksum)
                or entry["format"] != "json"
                or type(entry["record_count"]) is not int
                or not 0 <= entry["record_count"] <= MAX_RECORDS
                or type(entry["byte_count"]) is not int
                or not 1 <= entry["byte_count"] <= MAX_BLOB
            ):
                raise ValueError
            path = store.path(directory, f"{checksum}.json")
            if path.stat().st_size != entry["byte_count"]:
                raise ValueError
            data = path.read_bytes()
            if sha(data) != checksum:
                raise ValueError
            blobs[name] = data
            record_count += entry["record_count"]
        if record_count > MAX_RECORDS or record_count != manifest["record_count"]:
            raise ValueError
    except (OSError, KeyError, TypeError, ValueError, RecursionError) as exc:
        raise IngestionError(
            "validation", "Bronze manifest or artifact failed integrity checks."
        ) from exc
    capture = Bronze(
        run_id, source, manifest, blobs, row["started_at"], row["completed_at"]
    )
    capture.recheck(runs)
    return capture


@dataclass
class Quality:
    details: list[dict] = field(default_factory=list)
    rows: dict[str, list[tuple[str, str, dict]]] = field(default_factory=dict)
    counts: Counter = field(default_factory=Counter)
    trade_values: Counter = field(default_factory=Counter)

    def note(self, record_key: str, outcome: str, rule: str, blob: str) -> None:
        self.details.append(
            {
                "source_record_key": record_key,
                "rule_code": rule,
                "outcome": "accepted" if outcome == "replay" else outcome,
                "explanation_code": rule,
                "artifact_sha256": blob,
            }
        )
        self.counts[outcome] += 1

    def add(self, table: str, entry: dict, index: int, row: object, normalize) -> None:
        key, blob = f"{entry['name']}:{index}", entry["sha256"]
        self.counts["input"] += 1
        try:
            if not isinstance(row, dict):
                raise InvalidRecord("record_shape")
            value, warnings = normalize(row)
        except InvalidRecord as exc:
            self.note(key, exc.outcome, exc.rule, blob)
        except ValidationError as exc:
            col = exc.errors(include_input=False)[0]["loc"][0]
            rule = {
                "observed_at": "timestamp_invalid",
                "source_updated_at": "timestamp_invalid",
                "external_id": "identifier_required",
                "observation_key": "identifier_required",
                "asking_price": "money_invalid",
                "shipping_price": "money_invalid",
            }.get(col, "contract_invalid")
            self.note(key, "rejected", rule, blob)
        else:
            self.rows.setdefault(table, []).append(
                (key, blob, {"value": value, "warnings": warnings})
            )

    def finish(self, table: str) -> list[dict]:
        buckets: dict[str, list] = {}
        for row in self.rows.pop(table, []):
            buckets.setdefault(row[2]["value"]["id"], []).append(row)
        output = []
        for candidates in buckets.values():
            if (
                len(
                    {
                        canonical_json(
                            {
                                key: value
                                for key, value in row[2]["value"].items()
                                if key != "retrieved_at"
                            }
                        )
                        for row in candidates
                    }
                )
                > 1
            ):
                for key, blob, _ in candidates:
                    self.note(key, "quarantined", "conflicting_duplicate", blob)
                continue
            first, *duplicates = candidates
            key, blob, item = first
            output.append(item["value"])
            self.note(key, "accepted", "record_valid", blob)
            for warning in item["warnings"]:
                self.note(key, "warning", warning, blob)
            for key, blob, _ in duplicates:
                self.note(key, "replay", "exact_duplicate", blob)
        return output


def identity(capture: Bronze, *parts: str | int) -> UUID:
    return uuid5(capture.source.id, canonical_json(parts).decode())


def provenance(capture: Bronze, row: dict) -> dict:
    return {
        "source_id": capture.source.id,
        "is_synthetic": capture.synthetic,
        "run_id": capture.run_id,
        "content_sha256": sha(canonical_json(signature_value(row))),
        "permission_revision": capture.source.permission_revision,
    }


def synthetic_origin(row: dict) -> None:
    if row.get("source_code") != MARKET_SOURCE:
        raise InvalidRecord("source_unauthorized", "quarantined")
    if (
        row.get("is_synthetic") is not True
        or row.get("generator_version") != synthetic_market.GENERATOR
        or row.get("source_url") is not None
    ):
        raise InvalidRecord("synthetic_provenance", "quarantined")


def listing_identity(row: dict) -> tuple[str, str]:
    market, external = row.get("market"), row.get("external_id")
    if not isinstance(market, str) or market not in CURRENCIES:
        raise InvalidRecord("market_invalid")
    if not isinstance(external, str) or not external.startswith("synthetic-"):
        raise InvalidRecord("identifier_required")
    return market, external


def listing(capture: Bronze, row: dict) -> tuple[dict, list[str]]:
    synthetic_origin(row)
    market, external = listing_identity(row)
    value = MarketListing(
        id=identity(capture, "listing", market, external),
        source_id=capture.source.id,
        is_synthetic=True,
        market=market,
        external_id=external,
    )
    return value.model_dump(mode="json"), []


def dimensions(value: object) -> dict | None:
    if value is None:
        return None
    if not isinstance(value, dict) or not isinstance(value.get("unit"), str):
        raise InvalidRecord("unit_invalid")
    unit = DIMENSION_UNITS.get(value["unit"].strip().lower())
    if unit is None:
        raise InvalidRecord("unit_invalid")
    result = {"unit": unit}
    for key in ("length", "width", "height"):
        raw = value.get(key)
        if raw is not None:
            try:
                if not isinstance(raw, (str, Decimal)) and type(raw) is not int:
                    raise ValueError
                number = Decimal(raw)
                if not number.is_finite() or not 0 < number <= 100000:
                    raise ValueError
                result[key] = decimal_text(number)
            except (InvalidOperation, ValueError) as exc:
                raise InvalidRecord("dimensions_invalid") from exc
    if len(result) == 1:
        raise InvalidRecord("dimensions_invalid")
    return result


def market_observation(
    capture: Bronze, row: dict, listing_ids: set[str]
) -> tuple[dict, list[str]]:
    synthetic_origin(row)
    market, external = listing_identity(row)
    listing_id = identity(capture, "listing", market, external)
    if str(listing_id) not in listing_ids:
        raise InvalidRecord("listing_reference_invalid", "quarantined")
    product_type, category = row.get("product_type"), row.get("category")
    if (
        not isinstance(product_type, str)
        or category != CATEGORIES.get(product_type)
        or category is None
    ):
        raise InvalidRecord("category_unmapped", "quarantined")
    key = row.get("observation_key")
    if not isinstance(key, str) or not key.startswith(f"{external}:"):
        raise InvalidRecord("identifier_required")
    timestamp = row.get("observed_at")
    if not isinstance(timestamp, str):
        raise InvalidRecord("timestamp_invalid")
    try:
        observed = datetime.fromisoformat(timestamp.replace("Z", "+00:00"))
        if (
            observed.tzinfo is None
            or key != f"{external}:{observed.date().isoformat()}"
        ):
            raise ValueError
    except ValueError as exc:
        raise InvalidRecord("timestamp_invalid") from exc
    states = {}
    warnings = []
    for field_name, currency_field in (
        ("asking_price", "currency"),
        ("shipping_price", "shipping_currency"),
    ):
        money, currency = row.get(field_name), row.get(currency_field)
        states[field_name] = (
            "observed"
            if money is not None
            else "unknown"
            if field_name in row
            else "missing"
        )
        if currency is not None and currency != CURRENCIES[market]:
            raise InvalidRecord("currency_invalid")
        if (money is None) != (currency is None):
            raise InvalidRecord("money_currency_pair")
        if money is None:
            warnings.append(f"{field_name}_unavailable")
        elif not isinstance(money, (str, Decimal)) and type(money) is not int:
            raise InvalidRecord("money_invalid")
        else:
            try:
                amount = Decimal(money)
            except InvalidOperation as exc:
                raise InvalidRecord("money_invalid") from exc
            if not amount.is_finite() or amount < 0:
                raise InvalidRecord("money_invalid")
            if amount.as_tuple().exponent < -8:
                raise InvalidRecord("money_precision", "quarantined")
    for field_name in ("pattern", "dimensions", "availability"):
        states[field_name] = (
            "observed"
            if row.get(field_name) is not None
            else "unknown"
            if field_name in row
            else "missing"
        )
    if any(
        states[name] != "observed" for name in ("pattern", "dimensions", "availability")
    ):
        warnings.append("optional_attributes_missing")
    values = {
        name: row.get(name)
        for name in (
            "title",
            "craft_technique",
            "materials",
            "colours",
            "pattern",
            "asking_price",
            "currency",
            "shipping_price",
            "shipping_currency",
            "shipping_destination",
            "offer_kind",
            "offer_basis",
            "availability",
        )
    }
    original = {
        name: signature_value(row[name])
        for name in (
            "asking_price",
            "shipping_price",
            "dimensions",
            "currency",
            "shipping_currency",
        )
        if name in row
    }
    value = MarketObservation.model_validate(
        provenance(capture, row)
        | values
        | {
            "id": identity(capture, "market", market, external, key),
            "listing_id": listing_id,
            "observation_key": key,
            "category": category,
            "source_category": category,
            "product_type": product_type,
            "observed_at": observed,
            "dimensions": dimensions(row.get("dimensions")),
            "source_values": original,
            "field_states": states,
            "quality_status": "warning" if warnings else "accepted",
        }
    )
    return value.model_dump(mode="json", exclude={"run_id"}), warnings


def trade_observation(
    capture: Bronze,
    row: dict,
    scope: world_bank.TradeScope,
    code: str,
    revision: str,
    retrieved_at: datetime,
    *,
    test_only: bool = False,
) -> tuple[dict, list[str]]:
    if test_only:
        country, year, name, unit = (
            row.get("economy_code"),
            row.get("reporting_year"),
            "Synthetic validation case",
            row.get("unit"),
        )
        raw = row.get("observed_value")
        if (
            row.get("source_code") != MARKET_SOURCE
            or row.get("is_synthetic") is not True
        ):
            raise InvalidRecord("synthetic_provenance", "quarantined")
    else:
        indicator = row.get("indicator")
        if (
            not isinstance(indicator, dict)
            or indicator.get("id") != code
            or code not in UNITS
        ):
            raise InvalidRecord("indicator_invalid")
        if "value" not in row:
            raise InvalidRecord("trade_value_absent")
        country, name, unit, raw = (
            row.get("countryiso3code"),
            indicator.get("value"),
            UNITS[code],
            row["value"],
        )
        try:
            year = world_bank.integer(row.get("date"))
        except ValueError as exc:
            raise InvalidRecord("year_invalid") from exc
        if (
            country not in scope.countries
            or not scope.start_year <= year <= scope.end_year
        ):
            raise InvalidRecord("trade_scope_invalid")
    if raw is not None:
        if (not isinstance(raw, Decimal) and type(raw) is not int) or not Decimal(
            raw
        ).is_finite():
            raise InvalidRecord("trade_value_invalid")
        raw = Decimal(raw)
        if raw.as_tuple().exponent < -capture.trade_scale:
            raw = Decimal(decimal_text(raw))
            if raw.as_tuple().exponent < -capture.trade_scale:
                raise InvalidRecord("trade_precision_exceeds_storage", "quarantined")
    status = "missing" if raw is None else "observed"
    value = TradeIndicatorObservation.model_validate(
        provenance(capture, row)
        | {
            "id": identity(capture, "trade", code, country, year, revision),
            "indicator_code": code,
            "indicator_name": name,
            "economy_code": country,
            "reporting_year": year,
            "source_revision": revision,
            "observation_key": revision,
            "observed_value": raw,
            "unit": unit,
            "observation_status": status,
            "retrieved_at": retrieved_at,
        }
    )
    return value.model_dump(mode="json", exclude={"run_id"}), [
        "trade_value_missing"
    ] if raw is None else []


def list_blob(capture: Bronze, entry: dict) -> list:
    rows = decode(capture.blobs[entry["name"]])
    if not isinstance(rows, list) or len(rows) != entry["record_count"]:
        raise ValueError("Artifact record count does not match")
    return rows


def trade_pages(capture: Bronze, quality: Quality) -> list[dict]:
    config = capture.manifest["collection"]
    countries = config["countries"]
    years = (config["start_year"], config["end_year"])
    if not isinstance(countries, list) or any(type(year) is not int for year in years):
        raise ValueError("Unsupported reporting scope")
    scope = world_bank.TradeScope(tuple(countries), *years)
    indicators = scope.validate(capture.source)
    if config["indicators"] != list(indicators):
        raise ValueError("Indicator scope mismatch")
    pages = {item["artifact"]: item for item in config["pages"]}
    if len(pages) != len(config["pages"]) or pages.keys() != capture.blobs.keys():
        raise ValueError("Page inventory mismatch")
    page_counts: Counter = Counter()
    page_numbers: dict[str, set[int]] = {}
    revisions: dict[str, tuple[int, int, str]] = {}
    for entry in capture.manifest["artifacts"]:
        name = entry["name"]
        code, sep, page_text = name.partition(".p")
        if not sep or code not in indicators:
            raise ValueError("Unknown indicator page")
        header, rows = decode(capture.blobs[name])
        if (
            not isinstance(header, dict)
            or not isinstance(rows, list)
            or len(rows) != entry["record_count"]
        ):
            raise ValueError("Invalid WDI page structure")
        meta = pages[name]
        page = world_bank.integer(header["page"])
        count = world_bank.integer(header["pages"])
        total = world_bank.integer(header["total"])
        published = date.fromisoformat(header["lastupdated"]).isoformat()
        retrieved = datetime.fromisoformat(meta["retrieved_at"])
        url = urlsplit(meta["endpoint"])
        endpoint = urlsplit(world_bank.endpoint(scope, code))
        query = parse_qs(url.query, strict_parsing=True)
        expected_query = {
            "format": ["json"],
            "source": ["2"],
            "date": [f"{years[0]}:{years[1]}"],
            "page": [str(page)],
            "per_page": [str(world_bank.integer(header["per_page"]))],
        }
        if (
            str(header["sourceid"]) != "2"
            or str(page) != page_text
            or not 1 <= page <= count <= 4
            or page != meta["page"]
            or count != meta["pages"]
            or total != meta["total"]
            or meta["records"] != len(rows)
            or meta["status"] != 200
            or (url.scheme, url.netloc, url.path, url.fragment)
            != (endpoint.scheme, endpoint.netloc, endpoint.path, "")
            or query != expected_query
            or published != meta["last_updated"]
            or not capture.started_at <= retrieved <= capture.completed_at
        ):
            raise ValueError("WDI page metadata mismatch")
        stamp = (count, total, published)
        if revisions.setdefault(code, stamp) != stamp:
            raise ValueError("WDI source revision mismatch")
        page_numbers.setdefault(code, set()).add(page)
        page_counts[code] += len(rows)
        for index, row in enumerate(rows):
            if not isinstance(row, dict) or "value" not in row:
                quality.trade_values["absent"] += 1
            else:
                quality.trade_values[
                    "null" if row["value"] is None else "supplied"
                ] += 1
            quality.add(
                "trade_indicator_observations",
                entry,
                index,
                row,
                lambda value, code=code, published=published, retrieved=retrieved: (
                    trade_observation(
                        capture, value, scope, code, f"wdi-2:{published}", retrieved
                    )
                ),
            )
    for code in indicators:
        count, total, _ = revisions[code]
        if page_counts[code] != total or page_numbers[code] != set(range(1, count + 1)):
            raise ValueError("WDI pagination incomplete")
    return quality.finish("trade_indicator_observations")


def market_rows(
    capture: Bronze, quality: Quality
) -> tuple[dict[str, list[dict]], list[dict]]:
    collection = capture.manifest["collection"]
    if collection["generator_version"] != synthetic_market.GENERATOR:
        raise ValueError("Unsupported generator version")
    entries = {entry["name"]: entry for entry in capture.manifest["artifacts"]}
    if set(entries) != {"listings", "observations", "edge_cases"}:
        raise ValueError("Unexpected synthetic artifact inventory")
    if any(entries[name]["record_count"] != collection[name] for name in entries):
        raise ValueError("Synthetic collection totals do not match")
    listings_entry = entries["listings"]
    for index, row in enumerate(list_blob(capture, listings_entry)):
        quality.add(
            "market_listings",
            listings_entry,
            index,
            row,
            lambda value: listing(capture, value),
        )
    listings = quality.finish("market_listings")
    listing_ids = {row["id"] for row in listings}
    observations_entry = entries["observations"]
    for index, row in enumerate(list_blob(capture, observations_entry)):
        quality.add(
            "market_observations",
            observations_entry,
            index,
            row,
            lambda value: market_observation(capture, value, listing_ids),
        )
    observations = quality.finish("market_observations")
    edges = []
    entry = entries["edge_cases"]
    seen = set()
    for case in list_blob(capture, entry):
        label, expected, payload = case["case"], case["expected"], case["payload"]
        if (
            case["classification"] != "synthetic_test_only"
            or not re.fullmatch(r"[a-z_]{1,64}", label)
            or label in seen
            or expected not in {"valid", "invalid", "duplicate"}
        ):
            raise ValueError("Invalid test-only fixture metadata")
        seen.add(label)
        fixture_quality = Quality()
        for index, row in enumerate(
            payload if isinstance(payload, list) else [payload]
        ):
            if label == "missing_trade_value":
                fixture_quality.add(
                    "test_only",
                    entry,
                    index,
                    row,
                    lambda value: trade_observation(
                        capture,
                        value,
                        world_bank.TradeScope(),
                        "FICTIONAL.TRADE",
                        "synthetic-test",
                        capture.started_at,
                        test_only=True,
                    ),
                )
            elif label == "missing_identifier":
                fixture_quality.add(
                    "test_only",
                    entry,
                    index,
                    row,
                    lambda value: listing(capture, value),
                )
            else:
                fixture_quality.add(
                    "test_only",
                    entry,
                    index,
                    row,
                    lambda value: market_observation(capture, value, listing_ids),
                )
        fixture_quality.finish("test_only")
        counts = fixture_quality.counts
        actual = (
            "invalid"
            if counts["rejected"] or counts["quarantined"]
            else "duplicate"
            if counts["replay"]
            else "valid"
        )
        edges.append(
            {
                "case": label,
                "expected": expected,
                "actual": actual,
                "matches": actual == expected,
                "counts": dict(counts),
                "rules": [detail["rule_code"] for detail in fixture_quality.details],
            }
        )
    return {"market_listings": listings, "market_observations": observations}, edges


@dataclass(frozen=True)
class Silver:
    records: dict[str, list[dict]]
    quality: list[dict]
    edges: list[dict]
    summary: dict

    def files(self) -> dict[str, bytes]:
        return {
            **{name: canonical_json(rows) for name, rows in self.records.items()},
            "quality_results": canonical_json(self.quality),
            "validation_cases": canonical_json(self.edges),
            "quality_summary": canonical_json(self.summary),
        }


def feed_offer(capture: Bronze, row: dict) -> tuple[dict, list[str]]:
    try:
        record = market_feed.normalize(
            row, datetime.fromisoformat(capture.manifest["captured_at"])
        )
        listing = MarketListing(
            id=identity(capture, "partner_listing", record.market, record.external_id),
            source_id=capture.source.id,
            is_synthetic=capture.synthetic,
            market=record.market,
            external_id=record.external_id,
            source_url=record.source_url,
        )
        category = market_feed.SUBTYPES[record.product_type]
        timestamp = record.observed_at.isoformat().replace("+00:00", "Z")
        optional = (
            "asking_price",
            "currency",
            "offer_kind",
            "listing_condition",
            "tax_included",
            "availability",
            "materials",
            "colours",
            "craft_technique",
            "description",
        )
        states = {
            name: "missing"
            if name not in row
            else "unknown"
            if row[name] is None
            else "observed"
            for name in optional
        }
        warnings = [
            f"{name}_unavailable"
            for name in ("asking_price", "availability")
            if states[name] != "observed"
        ]
        observation = MarketObservation(
            **record.model_dump(exclude={"external_id", "market", "source_url"}),
            id=identity(capture, "partner_offer", str(listing.id), timestamp),
            source_id=capture.source.id,
            is_synthetic=capture.synthetic,
            run_id=capture.run_id,
            listing_id=listing.id,
            observation_key=timestamp,
            category=category,
            source_category=category,
            permission_revision=capture.source.permission_revision,
            content_sha256="0" * 64,
            field_states=states,
            quality_status="warning" if warnings else "accepted",
        )
    except (ValidationError, ValueError):
        raise InvalidRecord("partner_offer_invalid", "quarantined") from None

    result = observation.model_dump(mode="json", exclude={"run_id", "content_sha256"})
    if observation.asking_price is not None:
        # Equal decimal quotes share a replay identity regardless of trailing zeros.
        result["asking_price"] = format(
            Decimal(decimal_text(observation.asking_price)), "f"
        )
    listing_data = listing.model_dump(mode="json")
    result["content_sha256"] = sha(
        canonical_json({"listing": listing_data, "observation": result})
    )
    return result | {"listing": listing_data}, warnings


def feed_market_rows(capture: Bronze, quality: Quality) -> dict[str, list[dict]]:
    if capture.manifest["collection"] != market_feed.collection(capture.source):
        raise IngestionError(
            "authorization", "Partner feed scope changed after capture."
        )
    entries = capture.manifest["artifacts"]
    if len(entries) != 1 or entries[0]["name"] != "offers":
        raise ValueError("Unexpected partner artifact inventory")
    entry = entries[0]
    scope = market_feed.scope_for(
        capture.source, capture.source.code, capture.source.permission_revision, now()
    )
    rows = market_feed.rows(capture.blobs["offers"], capture.source, scope)
    if len(rows) != entry["record_count"]:
        raise ValueError("Partner feed count does not match")
    for index, row in enumerate(rows):
        quality.add(
            "offers", entry, index, row, lambda value: feed_offer(capture, value)
        )

    candidates = quality.rows.pop("offers", [])
    links: dict[str, set[str | None]] = {}
    for _, _, item in candidates:
        listing = item["value"]["listing"]
        links.setdefault(listing["id"], set()).add(listing["source_url"])
    quality.rows["offers"] = []
    for key, blob, item in candidates:
        if len(links[item["value"]["listing_id"]]) > 1:
            quality.note(key, "quarantined", "conflicting_listing_link", blob)
        else:
            quality.rows["offers"].append((key, blob, item))
    offers = quality.finish("offers")
    listings = {offer["listing_id"]: offer.pop("listing") for offer in offers}
    return {"market_listings": list(listings.values()), "market_observations": offers}


def summary(records: dict[str, list[dict]], quality: Quality) -> dict:
    counts = {
        key: quality.counts[key]
        for key in ("input", "accepted", "rejected", "quarantined", "warning", "replay")
    }
    if counts["input"] != sum(
        counts[key] for key in ("accepted", "rejected", "quarantined", "replay")
    ):
        raise AssertionError("Quality counts do not reconcile")
    market = records.get("market_observations", [])
    trade = records.get("trade_indicator_observations", [])
    listings = records.get("market_listings", [])
    by_listing = {row["listing_id"]: row["product_type"] for row in market}
    completeness = {}
    for rows, fields in (
        (trade, ("observed_value",)),
        (
            market,
            (
                "asking_price",
                "shipping_price",
                "dimensions",
                "materials",
                "colours",
                "availability",
            ),
        ),
    ):
        if rows:
            completeness |= {
                key: {
                    "present": sum(row[key] is not None for row in rows),
                    "total": len(rows),
                }
                for key in fields
            }
    return {
        "counts": counts,
        "record_counts": {name: len(rows) for name, rows in records.items()},
        "missing_trade_values": sum(
            row["observation_status"] == "missing" for row in trade
        ),
        "trade_input_value_states": dict(quality.trade_values),
        "completeness": completeness,
        "categories_by_listing": dict(
            Counter(by_listing.get(row["id"], "unobserved") for row in listings)
        ),
        "markets_by_listing": dict(Counter(row["market"] for row in listings)),
        "currencies_by_observation": dict(
            Counter(row["currency"] or "unknown" for row in market)
        ),
        "observations_per_listing": dict(
            Counter(
                str(count)
                for count in Counter(row["listing_id"] for row in market).values()
            )
        ),
        "rules": dict(Counter(item["rule_code"] for item in quality.details)),
    }


def transform(capture: Bronze) -> Silver:
    quality = Quality()
    edges: list[dict] = []
    try:
        if capture.partner_feed:
            records = feed_market_rows(capture, quality)
        elif capture.synthetic:
            records, edges = market_rows(capture, quality)
        else:
            records = {"trade_indicator_observations": trade_pages(capture, quality)}
        expected = capture.manifest["record_count"] - len(edges)
        if quality.counts["input"] != expected or any(
            not case["matches"] for case in edges
        ):
            raise ValueError("Dataset reconciliation failed")
    except (TypeError, ValueError, KeyError, RecursionError) as exc:
        raise IngestionError(
            "validation", "Bronze structure, version or reconciliation is invalid."
        ) from exc
    return Silver(records, quality.details, edges, summary(records, quality))
