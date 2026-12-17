"""Reproducible fictional observations for the textile pilot."""

from collections import Counter
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
from random import Random

from app.modules.ingestion import Artifact, IngestionError, canonical_json

SOURCE = "synthetic-development"
GENERATOR = "textile-market-v1"
CATALOGUE = (
    ("Batik scarf", "accessory", "batik_scarf", "wax_resist", 6),
    ("Batik clothing", "apparel", "batik_clothing", "wax_resist", 4),
    ("Handmade textile bag", "accessory", "textile_bag", "hand_weaving", 4),
    ("Handmade cushion cover", "home_textile", "cushion_cover", "hand_weaving", 3),
    ("Handmade table textile", "home_textile", "table_textile", "hand_weaving", 3),
)
MARKETS = (
    ("USA", "USD"),
    ("GBR", "GBP"),
    ("DEU", "EUR"),
    ("FRA", "EUR"),
    ("AUS", "AUD"),
)


@dataclass(frozen=True)
class SyntheticScope:
    seed: int = 73
    listings: int = 300
    observations: int = 3
    reference_date: date = date(2026, 12, 8)

    def validate(self) -> None:
        if (
            not 0 <= self.seed <= 2**32 - 1
            or not 1 <= self.listings <= 1000
            or not 1 <= self.observations <= 12
            or self.reference_date.year < 1900
        ):
            raise IngestionError(
                "validation",
                "Use an unsigned 32-bit seed, 1–1,000 listings, 1–12 observations and a reference year of 1900 or later.",
            )


def money(cents: int) -> str:
    return format(Decimal(cents).scaleb(-2), ".2f")


def edge_cases(first: dict, later: dict, listing: dict) -> list[dict]:
    cases = [
        (
            "unknown_price",
            "valid",
            first
            | {
                "asking_price": None,
                "currency": None,
                "field_states": {"asking_price": "unknown"},
            },
        ),
        ("free_shipping", "valid", first | {"shipping_price": "0.00"}),
        ("exact_precision", "valid", first | {"asking_price": "13.98765432"}),
        ("duplicate_observation", "duplicate", [first, first]),
        ("historical_observation", "valid", [first, later]),
        ("missing_optional", "valid", first | {"pattern": None, "dimensions": None}),
        ("unsupported_currency", "invalid", first | {"currency": "ZZZ"}),
        (
            "invalid_unit",
            "invalid",
            first | {"dimensions": {"length": "60", "unit": "invalid"}},
        ),
        ("invalid_timestamp", "invalid", first | {"observed_at": "invalid"}),
        (
            "missing_identifier",
            "invalid",
            {key: value for key, value in listing.items() if key != "external_id"},
        ),
        ("inconsistent_provenance", "invalid", first | {"is_synthetic": False}),
        ("restricted_source", "invalid", first | {"source_code": "etsy"}),
        (
            "missing_trade_value",
            "valid",
            {
                "source_code": SOURCE,
                "is_synthetic": True,
                "indicator_code": "FICTIONAL.TRADE",
                "economy_code": "ZZ",
                "reporting_year": 2025,
                "observed_value": None,
                "observation_status": "missing",
                "unit": "fictional units",
            },
        ),
    ]
    return [
        {
            "case": name,
            "expected": expected,
            "classification": "synthetic_test_only",
            "payload": value,
        }
        for name, expected, value in cases
    ]


def generate(scope: SyntheticScope) -> tuple[list[Artifact], dict]:
    scope.validate()
    random = Random(scope.seed)
    counts = [scope.listings * category[-1] // 20 for category in CATALOGUE]
    order = sorted(
        range(len(CATALOGUE)), key=lambda i: -(scope.listings * CATALOGUE[i][-1] % 20)
    )
    for i in order[: scope.listings - sum(counts)]:
        counts[i] += 1
    size = sum(counts)
    listings = []
    observations = []
    as_of = datetime.combine(scope.reference_date, time(12), tzinfo=timezone.utc)
    namespace = f"synthetic-{GENERATOR}-{scope.seed}-{size}"
    common = {
        "source_code": SOURCE,
        "is_synthetic": True,
        "generator_version": GENERATOR,
    }
    for category, count in zip(CATALOGUE, counts, strict=True):
        name, taxonomy, product_type, technique, _ = category
        for _ in range(count):
            index = len(listings)
            external_id = f"{namespace}-{index + 1:04d}"
            market, currency = MARKETS[index % len(MARKETS)]
            listing = common | {"external_id": external_id, "market": market}
            listings.append(listing)
            colour = random.choice(
                ("blue", "red", "green", "yellow", "purple", "brown")
            )
            attributes = {
                "title": f"Synthetic {colour} {name.lower()} {index + 1:04d}",
                "category": taxonomy,
                "product_type": product_type,
                "craft_technique": technique,
                "materials": ["cotton"],
                "colours": [colour],
                "pattern": random.choice(("geometric", "floral", "striped")),
                "dimensions": {
                    "length": str(random.randrange(30, 171)),
                    "width": str(random.randrange(25, 61)),
                    "unit": "cm",
                },
                "currency": currency,
                "offer_kind": "fixed",
                "offer_basis": "each",
                "shipping_price": money(random.choice((0, 450, 650, 850, 1200))),
                "shipping_currency": currency,
                "shipping_destination": market,
            }
            price = random.randrange(1800, 10501)
            for observation in range(scope.observations):
                observed_at = as_of - timedelta(
                    days=30 * (scope.observations - observation - 1)
                )
                observations.append(
                    listing
                    | attributes
                    | {
                        "observation_key": f"{external_id}:{observed_at.date().isoformat()}",
                        "observed_at": observed_at.isoformat(),
                        "asking_price": money(price),
                        "availability": random.choice(("in_stock", "made_to_order")),
                    }
                )
                price += random.randrange(-100, 201)
    first = observations[0]
    if scope.observations == 1:
        earlier = as_of - timedelta(days=30)
        historical = first | {
            "observation_key": f"{first['external_id']}:{earlier.date().isoformat()}",
            "observed_at": earlier.isoformat(),
        }
        edges = edge_cases(historical, first, listings[0])
    else:
        edges = edge_cases(first, observations[1], listings[0])
    artifacts = [
        Artifact("listings", canonical_json(listings), len(listings)),
        Artifact("observations", canonical_json(observations), len(observations)),
        Artifact("edge_cases", canonical_json(edges), len(edges)),
    ]
    return artifacts, {
        "seed": scope.seed,
        "generator_version": GENERATOR,
        "reference_date": scope.reference_date.isoformat(),
        "listings": len(listings),
        "observations": len(observations),
        "observations_per_listing": scope.observations,
        "edge_cases": len(edges),
        "category_counts": {
            item[2]: count for item, count in zip(CATALOGUE, counts, strict=True)
        },
        "market_counts": dict(Counter(listing["market"] for listing in listings)),
    }
