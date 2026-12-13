"""Verify the prepared R6 SELECT against loopback PostgreSQL in read-only transactions."""

from copy import deepcopy
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from uuid import UUID

import psycopg
from psycopg import sql
from psycopg.rows import dict_row, tuple_row
from psycopg.types.json import Jsonb

from app.core.config import Settings
from app.core.profile_database import LocalMarketDatabase
from app.modules import market_intelligence as market
from app.modules import market_pricing as pricing
from app.modules.ingestion import LocalRuns
from app.schemas.market_pricing import PricingRequest

MIGRATION = (
    Path(__file__).resolve().parents[2]
    / "supabase/migrations/20261213120000_project_approved_market_offers.sql"
)
TABLES = ("data_sources", "ingestion_runs", "market_listings", "market_observations")
ARTIFACT = "a" * 64


def uid(number: int) -> str:
    return str(UUID(int=number))


def fixtures(now: datetime) -> tuple[list[dict], ...]:
    fields = [
        "external_id",
        "title",
        "market",
        "product_type",
        "observed_at",
        "offer_basis",
        "availability",
        "asking_price",
        "currency",
        "offer_kind",
        "listing_condition",
        "tax_included",
        "colours",
    ]
    scope = {"markets": ["USA"], "product_types": ["batik_scarf"]}
    delivery = scope | {
        "audience": "authenticated_market_workspace",
        "permission_revision": "fictional-r6",
        "uses": ["structured_matching", "comparable_pricing", "gap_analysis"],
        "fields": fields,
        "approved_runs": {uid(2): ARTIFACT},
    }
    source = {
        "id": uid(1),
        "code": "fictional-r6",
        "attribution": "Fictional R6 fixture",
        "kind": "marketplace",
        "authorization_status": "verified",
        "active": True,
        "can_collect": True,
        "can_retain": True,
        "can_analyze": True,
        "permission_revision": "fictional-r6",
        "authorization_reference": "https://example.test/fictional-grant",
        "permitted_scope": {
            "direct_market_feed": scope
            | {"fields": fields + ["source_url", "description"]},
            "market_delivery": delivery,
        },
    }
    run = {
        "id": uid(2),
        "source_id": uid(1),
        "is_synthetic": False,
        "run_type": "market",
        "status": "succeeded",
        "pipeline_version": "silver-market-feed-v1",
        "artifact_sha256": ARTIFACT,
    }
    listings, offers = [], []
    for index, price in enumerate([10, 12, 17, 23, 40, 100], 1):
        listings.append(
            {
                "id": uid(10 + index),
                "source_id": uid(1),
                "market": "USA",
                "is_synthetic": False,
                "external_id": f"fixture-{index}",
                "source_url": f"https://example.test/offer/{index}",
            }
        )
        offers.append(
            {
                "id": uid(20 + index),
                "listing_id": uid(10 + index),
                "source_id": uid(1),
                "run_id": uid(2),
                "is_synthetic": False,
                "title": f"Fictional offer {index}",
                "product_type": "batik_scarf",
                "category": "accessory",
                "source_category": "accessory",
                "permission_revision": "fictional-r6",
                "observed_at": (now - timedelta(days=index)).isoformat(),
                "availability": "in_stock",
                "asking_price": price,
                "currency": "USD",
                "offer_kind": "fixed",
                "offer_basis": "each",
                "listing_condition": "new",
                "tax_included": False,
                "quality_status": "accepted",
                "colours": ["blue"],
                "description": "RESTRICTED_SENTINEL",
                "field_states": {
                    "asking_price": "observed",
                    "colours": "observed",
                    "description": "observed",
                },
            }
        )
    return [source], [run], listings, offers


def fixture_query(query: str) -> str:
    ctes = []
    for table in TABLES:
        ctes.append(
            f"fixture_{table} AS (SELECT * FROM jsonb_populate_recordset(NULL::evidence.{table}, %s))"
        )
        query = query.replace(f"evidence.{table}", f"fixture_{table}")
    return "WITH " + ",\n".join(ctes) + "\n" + query


def approve_rows(
    connection: psycopg.Connection, inputs: tuple[list[dict], ...]
) -> None:
    approvals = connection.execute(
        fixture_query("""
            SELECT jsonb_object_agg(o.id::text, encode(sha256(convert_to(jsonb_build_array(
                to_jsonb(o) || jsonb_build_object(
                    'observed_at', o.observed_at AT TIME ZONE 'UTC',
                    'source_updated_at', o.source_updated_at AT TIME ZONE 'UTC'
                ), to_jsonb(l))::text, 'UTF8')), 'hex')) AS approvals
            FROM evidence.market_observations o JOIN evidence.market_listings l ON l.id = o.listing_id
        """),
        [Jsonb(rows) for rows in inputs],
    ).fetchone()["approvals"]
    inputs[0][0]["permitted_scope"]["market_delivery"]["approved_observations"] = (
        approvals
    )


def verify_fixtures(connection: psycopg.Connection, select: str) -> None:
    now = connection.execute("SELECT statement_timestamp() AS now").fetchone()["now"]
    now = now.astimezone(timezone.utc)
    inputs = fixtures(now)
    projected = fixture_query(
        f"SELECT * FROM ({select}) p ORDER BY observed_at DESC, observation_id DESC"
    )
    rechecked = fixture_query(
        f"SELECT observation_id, {market.PROJECTION_DIGEST} AS digest FROM ({select}) v"
    )

    def rows(data):
        result = connection.execute(
            projected, [Jsonb(part) for part in data]
        ).fetchall()
        assert all(
            "RESTRICTED_SENTINEL" not in str(row) and "example.test" not in str(row)
            for row in result
        )
        return result

    def fingerprints(data):
        result = connection.execute(rechecked, [Jsonb(part) for part in data])
        return {row["observation_id"]: row["digest"] for row in result}

    assert rows(inputs) == []
    approve_rows(connection, inputs)
    assert len(rows(inputs)) == 6
    original_digests = fingerprints(inputs)
    data = deepcopy(inputs)
    data[0][0]["attribution"] = "Updated fictional attribution"
    attributed_digests = fingerprints(data)
    assert attributed_digests.keys() == original_digests.keys()
    assert all(
        attributed_digests[key] != original_digests[key] for key in original_digests
    )
    for key, value in (
        ("active", False),
        ("can_collect", False),
        ("can_retain", False),
        ("can_analyze", False),
        ("permission_expires_at", (now - timedelta(seconds=1)).isoformat()),
    ):
        data = deepcopy(inputs)
        data[0][0][key] = value
        assert rows(data) == []
    for key, value in (
        ("audience", "internal"),
        ("uses", ["structured_matching"]),
        ("permission_revision", "superseded"),
        ("approved_runs", {uid(2): "b" * 64}),
        ("markets", ["GBR"]),
        ("product_types", ["batik_clothing"]),
    ):
        data = deepcopy(inputs)
        data[0][0]["permitted_scope"]["market_delivery"][key] = value
        assert rows(data) == []
    data = deepcopy(inputs)
    data[1][0]["status"] = "partial"
    assert rows(data) == []
    data = deepcopy(inputs)
    data[0].append(data[0][0] | {"id": uid(90), "code": "fictional-overlap"})
    assert rows(data) == []
    data = deepcopy(inputs)
    data[3].append(data[3][0] | {"id": uid(88), "title": "Unreviewed row"})
    data[3][1]["title"] = "Unreviewed title change"
    assert {row["observation_id"] for row in rows(data)} == {
        UUID(row["id"]) for row in inputs[3] if row["id"] != uid(22)
    }
    data = deepcopy(inputs)
    fields = data[0][0]["permitted_scope"]["market_delivery"]["fields"]
    fields.remove("asking_price")
    fields.remove("colours")
    redacted = rows(data)
    assert len(redacted) == 6
    assert all(
        all(
            row[key] is None
            for key in ("asking_price", "currency", "offer_kind", "colours")
        )
        and row["field_states"] == {}
        for row in redacted
    )
    redacted_digests = fingerprints(data)
    assert redacted_digests.keys() == original_digests.keys()
    assert all(
        redacted_digests[key] != original_digests[key] for key in original_digests
    )
    fields.remove("external_id")
    assert rows(data) == []
    data = deepcopy(inputs)
    data[2].append(
        data[2][0] | {"id": uid(70), "source_url": "https://EXAMPLE.test:443/offer/1"}
    )
    data[3].append(data[3][0] | {"id": uid(80), "listing_id": uid(70)})
    approve_rows(connection, data)
    deduplicated = rows(data)
    assert len(deduplicated) == 6 and deduplicated[0]["observation_id"] == UUID(int=80)
    for days, included in ((90, True), (91, False), (-1, False)):
        data = deepcopy(inputs)
        data[3][0]["observed_at"] = (now - timedelta(days=days)).isoformat()
        approve_rows(connection, data)
        assert len(rows(data)) == 5 + included

    request = PricingRequest(
        expected_revision=1,
        evidence_mode="observed",
        target_market="USA",
        currency="USD",
        offer_basis="each",
        comparison_type="batik_scarf",
        comparison_condition="new",
    )
    context = market.ProductContext(
        UUID(int=100), 1, "accessory", "batik_scarf", "owner_selected"
    )
    scope = market.Scope(request, context, now)
    expected = {
        5: ("10", "12", "17", "23", "40"),
        6: ("10", "13.25", "20", "35.75", "100"),
    }
    for count in range(7):
        data = deepcopy(inputs)
        del data[3][count:]
        observations = [market.Observation.model_validate(row) for row in rows(data)]
        summary = pricing.asking_prices(
            request, market.select_candidates(scope, observations)
        ).summary
        assert summary.sample_count == count
        values = [
            getattr(summary, key)
            for key in ("minimum", "q1", "median", "q3", "maximum")
        ]
        assert values == (
            list(map(Decimal, expected[count])) if count in expected else [None] * 5
        )


def main() -> None:
    select = "SELECT" + MIGRATION.read_text(encoding="utf-8").split("AS\nSELECT", 1)[
        1
    ].strip("\n;")
    reader = LocalMarketDatabase(Settings().market_db_password)
    with (
        psycopg.connect(**reader.connection_options()) as connection,
        connection.transaction(),
    ):
        connection.execute("SET TRANSACTION READ ONLY")
        assert connection.execute("""
            SELECT evidence_mode, count(*) FROM market_evidence.current_observations GROUP BY 1
        """).fetchall() == [("synthetic_demo", 900)]
    with LocalRuns.connect().connection as connection, connection.transaction():
        connection.execute("SET TRANSACTION READ ONLY")
        connection.execute("SET LOCAL search_path = pg_catalog, pg_temp")
        with connection.cursor(row_factory=tuple_row) as cursor:
            old = cursor.execute("""
                SELECT a.attname, format_type(a.atttypid, a.atttypmod)
                FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid
                JOIN pg_namespace n ON n.oid = c.relnamespace
                WHERE n.nspname = 'market_evidence' AND c.relname = 'current_observations'
                    AND a.attnum > 0 AND NOT a.attisdropped ORDER BY a.attnum
            """).fetchall()
            types = sql.SQL(", ").join(
                sql.SQL("pg_typeof(p.{})::text").format(sql.Identifier(name))
                for name, _ in old
            )
            query = sql.SQL("SELECT {} FROM ({}) p LIMIT 1").format(
                types, sql.SQL(select)
            )
            assert len(old) == 27
            assert cursor.execute(query).fetchone() == tuple(kind for _, kind in old)
        with connection.cursor(row_factory=dict_row) as cursor:
            live = cursor.execute(f"SELECT * FROM ({select}) p LIMIT 0")
            assert [column.name for column in live.description] == [
                name for name, _ in old
            ]
            assert cursor.execute(
                f"SELECT evidence_mode, count(*) FROM ({select}) p GROUP BY 1"
            ).fetchall() == [{"evidence_mode": "synthetic_demo", "count": 900}]
        verify_fixtures(connection, select)
    print(
        "Read-only R6 projection checks passed. The 27 names and types match, with 900 demo rows and zero observed rows."
    )
    print(
        "Fictional SQL fixtures passed rights, row and artifact approval, redaction, overlap, URL deduplication, freshness and Decimal pricing."
    )


if __name__ == "__main__":
    main()
