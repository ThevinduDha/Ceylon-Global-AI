"""Bounded Bronze collection from the approved World Bank WDI series."""

import json
import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, timezone
from decimal import Decimal
from email.utils import parsedate_to_datetime

import httpx

from app.modules.ingestion import Artifact, IngestionError, now
from app.schemas.evidence import DataSource

ORIGIN = "https://api.worldbank.org"
SOURCE = "world-bank-wdi"
COUNTRIES = ("LKA", "USA", "GBR", "DEU", "FRA", "AUS")
INDICATORS = ("BX.GSR.MRCH.CD", "BM.GSR.MRCH.CD", "NE.TRD.GNFS.ZS")
ATTRIBUTION_TERMS = "https://data.worldbank.org/summary-terms-of-use"
ATTRIBUTION_DATASET = "World Bank: World Development Indicators"
RETRYABLE = {429, 500, 502, 503, 504}


@dataclass(frozen=True)
class TradeScope:
    countries: tuple[str, ...] = COUNTRIES
    start_year: int = 2021
    end_year: int = 2025

    def validate(self, source: DataSource) -> tuple[str, ...]:
        if (
            not self.countries
            or len(set(self.countries)) != len(self.countries)
            or not set(self.countries).issubset(COUNTRIES)
            or not 1960 <= self.start_year <= self.end_year <= date.today().year
            or self.end_year - self.start_year >= 5
        ):
            raise IngestionError(
                "validation", "Use approved countries and at most five reporting years."
            )
        approved = source.permitted_scope.get("indicators")
        if not isinstance(approved, list) or sorted(approved, key=str) != sorted(
            INDICATORS
        ):
            raise IngestionError(
                "authorization",
                "The registry does not match the reviewed WDI indicator scope.",
            )
        return tuple(approved)


@dataclass(frozen=True)
class Limits:
    max_requests: int = 15
    max_pages: int = 4
    max_bytes: int = 512 * 1024
    page_size: int = 100
    retries: int = 2
    max_retry_delay: float = 5


def endpoint(scope: TradeScope, indicator: str) -> str:
    if (
        indicator not in INDICATORS
        or not scope.countries
        or not set(scope.countries).issubset(COUNTRIES)
    ):
        raise IngestionError("authorization", "Unapproved WDI endpoint.")
    return f"{ORIGIN}/v2/country/{';'.join(scope.countries)}/indicator/{indicator}"


def retry_delay(value: str | None, attempt: int) -> float:
    if value is None:
        return 0.5 * 2**attempt
    try:
        seconds = int(value)
    except ValueError:
        try:
            timestamp = parsedate_to_datetime(value)
            if timestamp.tzinfo is None:
                timestamp = timestamp.replace(tzinfo=timezone.utc)
            return max(0.0, (timestamp - now()).total_seconds())
        except (ValueError, OverflowError, TypeError):
            return 0.5 * 2**attempt
    return float(max(0, seconds)) if seconds < 60 else 60.0


def integer(value: object) -> int:
    if type(value) is int:
        return value
    if isinstance(value, str) and value.isascii() and value.isdigit():
        return int(value)
    raise ValueError("Invalid number")


def parse_page(
    payload: bytes, indicator: str, scope: TradeScope, requested_page: int
) -> tuple[dict, list[dict], set[tuple[str, int]]]:
    try:
        document = json.loads(payload, parse_float=Decimal, parse_constant=Decimal)
        if not isinstance(document, list) or len(document) != 2:
            raise ValueError("Invalid envelope")
        header, rows = document
        if not isinstance(header, dict) or not isinstance(rows, list):
            raise TypeError("Invalid page")
        metadata = {
            "page": integer(header["page"]),
            "pages": integer(header["pages"]),
            "total": integer(header["total"]),
            "source_id": str(header["sourceid"]),
            "last_updated": header.get("lastupdated"),
        }
        last_update = metadata["last_updated"]
        if last_update is not None:
            if not isinstance(last_update, str):
                raise ValueError("Invalid update date")
            date.fromisoformat(last_update)
        if (
            metadata["page"] != requested_page
            or metadata["pages"] < requested_page
            or metadata["source_id"] != "2"
            or not len(rows)
            <= metadata["total"]
            <= len(scope.countries) * (scope.end_year - scope.start_year + 1)
        ):
            raise ValueError("Unexpected metadata")
        keys = set()
        for row in rows:
            if not isinstance(row, dict) or not isinstance(row.get("indicator"), dict):
                raise TypeError("Invalid observation")
            country, year, value = (
                row["countryiso3code"],
                integer(row["date"]),
                row["value"],
            )
            key = (country, year)
            if (
                row["indicator"].get("id") != indicator
                or country not in scope.countries
                or not scope.start_year <= year <= scope.end_year
                or key in keys
                or (
                    value is not None
                    and not (
                        type(value) is int
                        or (isinstance(value, Decimal) and value.is_finite())
                    )
                )
            ):
                raise ValueError("Unexpected observation")
            keys.add(key)
    except (TypeError, ValueError, KeyError, RecursionError) as exc:
        raise IngestionError(
            "validation", "Invalid World Bank response structure."
        ) from exc
    return metadata, rows, keys


def collect(
    client: httpx.Client,
    scope: TradeScope,
    recheck: Callable[[], DataSource],
    *,
    limits: Limits = Limits(),
    sleep: Callable[[float], None] = time.sleep,
) -> tuple[list[Artifact], dict]:
    indicators = scope.validate(recheck())
    artifacts = []
    pages = []
    requests = 0
    statuses = []
    for indicator in indicators:
        url = endpoint(scope, indicator)
        page = 1
        expected: tuple[int, int, str | None] | None = None
        received: set[tuple[str, int]] = set()
        while True:
            for attempt in range(limits.retries + 1):
                scope.validate(recheck())
                if requests >= limits.max_requests:
                    raise IngestionError(
                        "validation", "World Bank request budget exhausted."
                    )
                requests += 1
                delay = None
                deadline = time.monotonic() + 20
                try:
                    with client.stream(
                        "GET",
                        url,
                        params={
                            "format": "json",
                            "source": "2",
                            "date": f"{scope.start_year}:{scope.end_year}",
                            "page": page,
                            "per_page": limits.page_size,
                        },
                        headers={"Accept-Encoding": "identity"},
                        follow_redirects=False,
                        timeout=httpx.Timeout(12, connect=5),
                    ) as response:
                        status = response.status_code
                        statuses.append(status)
                        if status == 200:
                            if (
                                response.headers.get(
                                    "content-encoding", "identity"
                                ).lower()
                                != "identity"
                            ):
                                raise IngestionError(
                                    "validation",
                                    "Unexpected World Bank content encoding.",
                                )
                            body = bytearray()
                            for chunk in response.iter_bytes(chunk_size=16 * 1024):
                                if time.monotonic() > deadline:
                                    raise httpx.ReadTimeout(
                                        "World Bank response deadline exceeded."
                                    )
                                if len(body) + len(chunk) > limits.max_bytes:
                                    raise IngestionError(
                                        "validation",
                                        "World Bank response exceeds the size limit.",
                                    )
                                body.extend(chunk)
                            requested_url = str(response.request.url)
                            retrieved = now().isoformat()
                            break
                        if status not in RETRYABLE:
                            code = (
                                "authorization"
                                if status in (401, 403)
                                else "validation"
                            )
                            raise IngestionError(
                                code, f"World Bank returned HTTP {status}."
                            )
                        code = "rate_limit" if status == 429 else "transport"
                        delay = retry_delay(
                            response.headers.get("retry-after"), attempt
                        )
                        failure = IngestionError(
                            code, f"World Bank returned HTTP {status}."
                        )
                except httpx.TransportError as exc:
                    code = (
                        "timeout"
                        if isinstance(exc, httpx.TimeoutException)
                        else "transport"
                    )
                    failure = IngestionError(code, f"World Bank {code} failure.")
                    delay = retry_delay(None, attempt)
                if attempt >= limits.retries or delay > limits.max_retry_delay:
                    raise failure
                sleep(delay)
            scope.validate(recheck())
            raw = bytes(body)
            metadata, rows, keys = parse_page(raw, indicator, scope, page)
            current = (metadata["pages"], metadata["total"], metadata["last_updated"])
            if (
                metadata["pages"] > limits.max_pages
                or (expected is not None and current != expected)
                or received.intersection(keys)
            ):
                raise IngestionError(
                    "validation", "World Bank pagination or source revision changed."
                )
            expected = current
            received.update(keys)
            artifacts.append(Artifact(f"{indicator}.p{page}", raw, len(rows)))
            pages.append(
                metadata
                | {
                    "artifact": artifacts[-1].name,
                    "endpoint": requested_url,
                    "status": 200,
                    "records": len(rows),
                    "missing": sum(row["value"] is None for row in rows),
                    "years": sorted({year for _, year in keys}),
                    "retrieved_at": retrieved,
                }
            )
            if page == metadata["pages"]:
                if len(received) != metadata["total"]:
                    raise IngestionError(
                        "validation", "World Bank returned an incomplete result set."
                    )
                break
            page += 1
    return artifacts, {
        "countries": list(scope.countries),
        "start_year": scope.start_year,
        "end_year": scope.end_year,
        "indicators": list(indicators),
        "requests": requests,
        "http_statuses": statuses,
        "pages": pages,
        "attribution_terms": ATTRIBUTION_TERMS,
        "attribution_dataset": ATTRIBUTION_DATASET,
        "indicator_attribution": {
            code: f"https://databank.worldbank.org/metadataglossary/world-development-indicators/series/{code}"
            for code in indicators
        },
    }
