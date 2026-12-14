"""Action policy, consolidated contracts and protected API verification."""

import asyncio
import json
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from time import time
from unittest.mock import AsyncMock
from uuid import UUID, uuid4

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from pydantic import ValidationError

from app.api.routes import export_assessment as route
from app.core.admission import AdmissionError
from app.core.config import Settings
from app.main import create_app
from app.modules import export_actions, export_requirements
from app.modules import export_assessment as runtime
from app.modules.export_readiness import assess_readiness
from app.modules.products import service
from app.schemas.business import Business
from app.schemas.export_assessment import MAX_RELATED_SOURCES, Action, Assessment
from app.schemas.export_requirements import (
    MarketAssessment,
    MarketResult,
    RequirementResult,
)
from app.schemas.product import DECIMALS, ProductDetail

FIXTURES = Path(__file__).with_name("fixtures")
PLANS = json.loads((FIXTURES / "export_actions_development_v1.json").read_bytes())
DATA = json.loads((FIXTURES / "export_readiness_development_v1.json").read_bytes())
BUSINESS = Business.model_validate_json(json.dumps(DATA["business"]))
PRODUCT = ProductDetail.model_validate_json(json.dumps(DATA["product"]))
OWNER, OTHER = UUID(int=91), UUID(int=92)
PREFIX = f"/me/products/{PRODUCT.id}/export-readiness"
POST = PREFIX + "/assessment"
GET = PREFIX + "/availability"
BODY = {"expected_business_revision": 3, "expected_product_revision": 5}
ORIGIN = "http://localhost:3000"
AUTH_ORIGIN = "http://127.0.0.1:54321"
HEADERS = {"origin": ORIGIN}
PRIVATE = "fictional-private-canary"


@pytest.fixture
def anyio_backend():
    return "asyncio"


def readiness(**changes):
    product = ProductDetail.model_validate(PRODUCT.model_dump() | changes)
    return assess_readiness(BUSINESS, product).readiness


@pytest.mark.parametrize("case", PLANS["cases"], ids=lambda case: case["id"])
def test_fictional_plans(case):
    base = next(row for row in DATA["cases"] if row["id"] == case["readiness"])
    result = readiness(**(base["product_changes"] | case.get("product_changes", {})))
    actions = export_actions.plan_actions(result, None)
    ids = [action.id for action in actions]
    assert result.measure.score_bp == case["score"]
    assert set(case["required"]) <= set(ids)
    assert not set(case.get("absent", ())).intersection(ids)
    if "dependency" in case:
        prerequisite, dependent = case["dependency"]
        assert ids.index(prerequisite) < ids.index(dependent)
        assert actions[ids.index(dependent)].depends_on == (prerequisite,)
    assert len(ids) == len(set(ids))
    reordered = result.model_copy(update={"criteria": tuple(reversed(result.criteria))})
    assert actions == export_actions.plan_actions(reordered, None)


def test_finance_dedup_primary_related_order_and_bound():
    result = readiness(selling_price=None, production_cost=None, currency=None)
    actions = export_actions.plan_actions(result, None)
    by_id = {row.id: row for row in actions}
    grouped = by_id["readiness:FIN_COST:collect"]
    assert grouped.source.model_dump() == {"kind": "criterion", "id": "FIN_COST"}
    assert [row.model_dump() for row in grouped.related_sources] == [
        {"kind": "criterion", "id": "FIN_PRICE"}
    ]
    assert grouped.message_key == "export_readiness.actions.collect_price_and_cost"
    assert grouped.depends_on == ()
    assert by_id["readiness:DOC_PACK_PLAN:collect"].related_sources == ()
    for related in (
        (grouped.source,),
        grouped.related_sources * 2,
        grouped.related_sources * (MAX_RELATED_SOURCES + 1),
        ({"kind": "requirement", "id": "fictional_hidden"},),
        ({"kind": "criterion", "id": "PRD_ACTIVE"}, *grouped.related_sources),
    ):
        with pytest.raises(ValidationError):
            Action.model_validate(grouped.model_dump() | {"related_sources": related})


def test_priority_stale_conflicting_and_equivalence_boundary():
    baseline = readiness(selling_price=None, production_cost=None, currency=None)
    replacements = {
        "PRD_MATERIAL": ("stale", "EVIDENCE_STALE"),
        "FIN_COST": ("conflicting", "SOURCE_CONFLICT"),
    }
    results = tuple(
        row.model_copy(
            update={
                "state": replacements[row.id][0],
                "reasons": (replacements[row.id][1],),
            }
        )
        if row.id in replacements
        else row
        for row in baseline.criteria
    )
    plan = export_actions.plan_actions(
        baseline.model_copy(update={"criteria": results}), None
    )
    assert plan[0].id == "readiness:FIN_COST:reconcile"
    assert plan[0].priority == "first"
    assert {row.id for row in plan} >= {
        "readiness:PRD_MATERIAL:refresh",
        "readiness:FIN_PRICE:collect",
    }
    assert all(not row.related_sources for row in plan)


def test_invalid_action_dependency_policy_fails_closed():
    result = readiness(availability=None)
    actions = export_actions.plan_actions(result, None)
    candidates = {row.id: export_actions.Candidate(row) for row in actions}
    a, b = tuple(candidates)[:2]
    with pytest.raises(ValueError, match="dependency"):
        export_actions._ordered(candidates, {a: frozenset({b}), b: frozenset({a})})
    with pytest.raises(ValueError, match="dependency"):
        export_actions._ordered(candidates, {a: frozenset({"missing"})})


@pytest.fixture
def boundary(monkeypatch):
    app = create_app(Settings(_env_file=None))
    state = {"after": {}, "before": {}, "trace": [], "owner": OWNER}

    async def admitted(_):
        state["trace"].append("admitted")
        if state["trace"].count("admitted") == 2:
            if error := state.get("auth_error"):
                raise error
            return state.get("rechecked_owner", state["owner"])
        return state["owner"]

    @asynccontextmanager
    async def transaction(pool, owner, *, read_only=False):
        assert pool == "fictional-pool" and read_only
        state["trace"].append("read_only")
        yield owner

    async def one(owner, query, args):
        assert args == (PRODUCT.id, owner)
        assert "FROM public.profiles AS owner" in query
        assert (
            "p.business_id = b.id" in query
            and "p.status IN ('draft', 'active')" in query
        )
        state["trace"].append("snapshot")
        if owner != OWNER:
            return {
                "business_id": BUSINESS.id,
                "onboarding_completed_at": BUSINESS.onboarding_completed_at,
                "product_id": None,
            }
        phase = (
            state["after"] if state["trace"].count("snapshot") == 2 else state["before"]
        )
        if phase.get("missing_profile"):
            return None
        full = "p.production_cost" in query
        state["trace"].append("full" if full else "scope_only")
        row = PRODUCT.model_dump()
        for field in DECIMALS:
            if row[field] is not None:
                row[field] = Decimal(row[field])
        row.update(
            {f"business_{key}": value for key, value in BUSINESS.model_dump().items()}
        )
        row.update(
            onboarding_completed_at=BUSINESS.onboarding_completed_at,
            product_id=PRODUCT.id,
            product_revision=PRODUCT.revision,
        )
        return row | phase

    async def many(owner, query, args):
        assert owner == OWNER and args[:2] == (BUSINESS.id, PRODUCT.id)
        assert "confirmed_values ? fields.name" in query and "LIMIT 2" in query
        state["trace"].append("confirmations")
        return []

    monkeypatch.setattr(route, "admitted_identity", admitted)
    monkeypatch.setattr(runtime, "profile_transaction", transaction)
    monkeypatch.setattr(service, "one", one)
    monkeypatch.setattr(service, "many", many)
    app.state.get_profile_pool = AsyncMock(return_value="fictional-pool")
    return app, state


async def send(app, method="POST", path=POST, **kwargs):
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://app"
    ) as client:
        return await client.request(method, path, **kwargs)


def expect(response, status, code=None):
    assert response.status_code == status, response.text
    assert response.headers["cache-control"] == "private, no-store"
    assert PRIVATE not in response.text
    if code:
        error = response.json()["error"]
        assert set(error) == {"code", "message", "request_id"}
        assert error["code"] == code and UUID(error["request_id"]).int


@pytest.mark.anyio
async def test_availability_is_lightweight_and_openapi_contract_is_registered(
    boundary, monkeypatch
):
    app, state = boundary
    monkeypatch.setattr(
        runtime, "market_check", lambda *_: pytest.fail("market lookup")
    )
    response = await send(app, "GET", GET)
    expect(response, 200)
    fields = response.json()
    assert set(fields) == {
        "product_id",
        "business_revision",
        "product_revision",
        "readiness_scope",
        "market_options",
    }
    assert (
        fields["business_revision"],
        fields["product_revision"],
        fields["readiness_scope"],
    ) == (3, 5, "pilot")
    assert [
        row["jurisdiction"]
        for row in fields["market_options"]
        if row["advertised_scope"] == "limited_eu_pilot"
    ] == ["EU", "FR", "DE"]
    assert state["trace"] == ["admitted", "read_only", "snapshot", "scope_only"]
    contract = (await send(app, "GET", "/openapi.json")).json()
    path = route.PREFIX
    assert set(contract["paths"][f"{path}/availability"]) == {"get"}
    post = contract["paths"][f"{path}/assessment"]["post"]
    schema = post["requestBody"]["content"]["application/json"]["schema"]
    assert schema["required"] == list(BODY)
    assert schema["additionalProperties"] is False
    action = contract["components"]["schemas"]["Action"]["properties"]
    assert action["related_sources"]["maxItems"] == MAX_RELATED_SOURCES


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("target", "market"),
    [
        (None, None),
        ("EU", "withheld"),
        ("DE", "withheld"),
        ("FR", "withheld"),
        ("GB", "outside_supported_scope"),
        ("US", "outside_supported_scope"),
        ("AU", "outside_supported_scope"),
        ("JP", "outside_supported_scope"),
    ],
)
async def test_assessment_uses_real_engines_and_preserves_independence(
    boundary, target, market
):
    app, state = boundary
    payload = BODY if target is None else BODY | {"target_jurisdiction": target}
    response = await send(app, headers=HEADERS, json=payload)
    expect(response, 200)
    result = Assessment.model_validate_json(response.content)
    assert result.readiness == readiness()
    assert result.readiness.measure.score_bp == 9400
    assert state["trace"] == [
        "admitted",
        "read_only",
        "snapshot",
        "full",
        "confirmations",
        "admitted",
        "read_only",
        "snapshot",
        "scope_only",
        "confirmations",
    ]
    if market is None:
        assert result.market is None
    else:
        assert (
            result.market.status == market and result.market.as_of == result.assessed_at
        )
        assert not result.market.requirements
        assert result.actions[-1].id == "market:verify-externally"
        assert (
            result.actions[-1].source.id == target
            and not result.actions[-1].related_sources
        )
        assert "eur-lex" not in response.text


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("before", "after", "status", "code"),
    [
        ({"missing_profile": True}, {}, 409, "PROFILE_REQUIRED"),
        ({"business_id": None}, {}, 409, "ONBOARDING_REQUIRED"),
        ({"product_id": None}, {}, 404, "RESOURCE_NOT_FOUND"),
        (
            {"business_revision": 4, "product_revision": 6},
            {},
            409,
            "BUSINESS_VERSION_CONFLICT",
        ),
        ({"product_revision": 6}, {}, 409, "PRODUCT_VERSION_CONFLICT"),
        ({}, {"business_revision": 4}, 409, "BUSINESS_VERSION_CONFLICT"),
        ({}, {"product_revision": 6}, 409, "PRODUCT_VERSION_CONFLICT"),
        ({}, {"status": "draft"}, 409, "PRODUCT_VERSION_CONFLICT"),
        ({}, {"category": "apparel"}, 409, "PRODUCT_VERSION_CONFLICT"),
        ({}, {"product_id": None}, 404, "RESOURCE_NOT_FOUND"),
        ({}, {"business_id": OTHER}, 404, "RESOURCE_NOT_FOUND"),
        ({}, {"missing_profile": True}, 404, "RESOURCE_NOT_FOUND"),
    ],
)
async def test_owner_revision_and_final_scope_errors(
    boundary, before, after, status, code
):
    app, state = boundary
    state.update(before=before, after=after)
    expect(await send(app, headers=HEADERS, json=BODY), status, code)
    if before:
        assert "confirmations" not in state["trace"]


@pytest.mark.anyio
@pytest.mark.parametrize(("method", "path"), [("GET", GET), ("POST", POST)])
async def test_cross_owner_product_is_uniformly_missing(boundary, method, path):
    app, state = boundary
    state["owner"] = OTHER
    expect(
        await send(app, method, path, headers=HEADERS, json=BODY),
        404,
        "RESOURCE_NOT_FOUND",
    )


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("change", "status", "code"),
    [
        ({"rechecked_owner": OTHER}, 401, "AUTH_REQUIRED"),
        ({"auth_error": AdmissionError(401)}, 401, "AUTH_REQUIRED"),
        ({"auth_error": AdmissionError(403)}, 403, "FORBIDDEN"),
    ],
)
async def test_recheck_identity_and_liveness_before_delivery(
    boundary, change, status, code
):
    app, state = boundary
    state.update(change)
    expect(await send(app, headers=HEADERS, json=BODY), status, code)
    assert state["trace"].count("snapshot") == 1


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("payload", "status", "code"),
    [
        (BODY | {"override": 1}, 422, "VALIDATION_ERROR"),
        (BODY | {"owner": str(OWNER)}, 422, "VALIDATION_ERROR"),
        (BODY | {"target_jurisdiction": None}, 422, "VALIDATION_ERROR"),
        (BODY | {"target_jurisdiction": "ZZ"}, 422, "VALIDATION_ERROR"),
        (BODY | {"target_jurisdiction": "gb"}, 422, "VALIDATION_ERROR"),
        (BODY | {"expected_product_revision": "5"}, 422, "VALIDATION_ERROR"),
        (BODY | {"expected_business_revision": True}, 422, "VALIDATION_ERROR"),
        (BODY | {"expected_business_revision": 2_147_483_648}, 422, "VALIDATION_ERROR"),
        ([BODY], 422, "VALIDATION_ERROR"),
        (BODY | {"private": "z" * 4096}, 413, "PAYLOAD_TOO_LARGE"),
    ],
)
async def test_post_validation_precedes_owner_reads(boundary, payload, status, code):
    app, state = boundary
    expect(await send(app, headers=HEADERS, json=payload), status, code)
    assert state["trace"] == ["admitted"]


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("raw", "extra", "status", "code"),
    [
        (
            b'{"expected_product_revision":5,"expected_product_revision":5,"expected_business_revision":3}',
            {},
            422,
            "VALIDATION_ERROR",
        ),
        (b"\xff", {}, 422, "VALIDATION_ERROR"),
        (b'{"x": NaN}', {}, 422, "VALIDATION_ERROR"),
        (b"{}", {"content-type": "text/plain"}, 415, "UNSUPPORTED_MEDIA_TYPE"),
        (
            b"{}",
            {"content-type": "application/json; charset=latin-1"},
            415,
            "UNSUPPORTED_MEDIA_TYPE",
        ),
        (b"{}", {"content-encoding": "gzip"}, 415, "UNSUPPORTED_MEDIA_TYPE"),
        (b"{}", {"origin": "https://example.test"}, 403, "FORBIDDEN"),
    ],
)
async def test_raw_payload_and_origin_validation(boundary, raw, extra, status, code):
    app, state = boundary
    headers = HEADERS | {"content-type": "application/json"} | extra
    expect(await send(app, headers=headers, content=raw), status, code)
    assert state["trace"] == ["admitted"]


@pytest.mark.anyio
async def test_path_query_methods_and_missing_origin(boundary):
    app, state = boundary
    for method, path, status, code in (
        ("POST", POST, 403, "FORBIDDEN"),
        ("GET", GET + "?unexpected=1", 422, "VALIDATION_ERROR"),
        (
            "GET",
            GET.replace(str(PRODUCT.id), str(UUID(int=0))),
            422,
            "VALIDATION_ERROR",
        ),
        ("POST", GET, 405, "METHOD_NOT_ALLOWED"),
        ("GET", POST, 405, "METHOD_NOT_ALLOWED"),
    ):
        response = await send(app, method, path)
        expect(response, status, code)
        if status == 405:
            assert response.headers["allow"] == ("GET" if path == GET else "POST")
    assert "snapshot" not in state["trace"]


@pytest.mark.anyio
async def test_chunked_body_cap_and_quota(boundary):
    app, state = boundary

    async def body():
        for _ in range(5):
            yield b"x" * 1024

    response = await send(
        app, headers=HEADERS | {"content-type": "application/json"}, content=body()
    )
    expect(response, 413, "PAYLOAD_TOO_LARGE")
    assert state["trace"] == ["admitted"]
    quota = app.state.readiness_quota
    async with quota.enter(OWNER):
        expect(await send(app, headers=HEADERS, json=BODY), 429, "RATE_LIMITED")


@pytest.mark.anyio
async def test_internal_error_and_deadline_are_sanitized(boundary, monkeypatch, caplog):
    app, _ = boundary
    app.state.get_profile_pool.side_effect = RuntimeError(PRIVATE)
    expect(await send(app, headers=HEADERS, json=BODY), 503, "SERVICE_UNAVAILABLE")
    assert PRIVATE not in caplog.text
    finished = asyncio.Event()

    async def slow():
        try:
            await asyncio.sleep(5)
        finally:
            finished.set()

    app.state.get_profile_pool.side_effect = slow
    monkeypatch.setattr(route, "END_TO_END_SECONDS", 0.05)
    expect(await send(app, headers=HEADERS, json=BODY), 503, "SERVICE_UNAVAILABLE")
    assert finished.is_set()


@pytest.mark.anyio
async def test_disconnect_cancels_owner_work_without_response(boundary, monkeypatch):
    app, _ = boundary
    entered, reaped = asyncio.Event(), asyncio.Event()

    async def pending(*_args, **_kwargs):
        entered.set()
        try:
            await asyncio.sleep(5)
        finally:
            reaped.set()

    monkeypatch.setattr(runtime, "owner_snapshot", pending)
    first = True
    emitted = []

    async def receive():
        nonlocal first
        if first:
            first = False
            return {
                "type": "http.request",
                "body": json.dumps(BODY).encode(),
                "more_body": False,
            }
        await entered.wait()
        return {"type": "http.disconnect"}

    async def output(message):
        emitted.append(message)

    await app(
        {
            "type": "http",
            "asgi": {"version": "3.0"},
            "http_version": "1.1",
            "method": "POST",
            "scheme": "http",
            "path": POST,
            "query_string": b"",
            "root_path": "",
            "client": ("local", 1000),
            "server": ("test", 80),
            "headers": [
                (b"origin", ORIGIN.encode()),
                (b"content-type", b"application/json"),
            ],
        },
        receive,
        output,
    )
    assert reaped.is_set() and emitted == []


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("scenario", "status", "code"),
    [
        ("missing", 401, "AUTH_REQUIRED"),
        ("malformed", 401, "AUTH_REQUIRED"),
        ("revoked", 401, "AUTH_REQUIRED"),
        ("otp", 403, "FORBIDDEN"),
    ],
)
async def test_ordinary_session_admission_is_reused(scenario, status, code):
    app = create_app(
        Settings(
            _env_file=None,
            local_auth=True,
            local_supabase_url=AUTH_ORIGIN,
            local_supabase_publishable_key="sb_publishable_fixture",
        )
    )
    app.state.get_profile_pool = AsyncMock(side_effect=AssertionError("owner access"))
    key = ec.generate_private_key(ec.SECP256R1())
    jwk = jwt.algorithms.ECAlgorithm.to_jwk(key.public_key(), as_dict=True) | {
        "alg": "ES256",
        "kid": "fictional",
        "use": "sig",
        "key_ops": ["verify"],
    }
    now = int(time())
    token = jwt.encode(
        {
            "iss": f"{AUTH_ORIGIN}/auth/v1",
            "aud": "authenticated",
            "iat": now - 10,
            "exp": now + 120,
            "sub": str(OWNER),
            "session_id": str(uuid4()),
            "role": "authenticated",
            "is_anonymous": False,
            "aal": "aal1",
            "amr": [
                {
                    "method": "otp" if scenario == "otp" else "password",
                    "timestamp": now - 10,
                }
            ],
        },
        key,
        algorithm="ES256",
        headers={"kid": "fictional"},
    )

    def provider(request):
        if request.url.path.endswith("/jwks.json"):
            return httpx.Response(200, json={"keys": [jwk]})
        assert scenario == "revoked"
        return httpx.Response(403, json={"error_code": "session_not_found"})

    headers = dict(HEADERS)
    if scenario != "missing":
        headers["authorization"] = "Bearer " + (
            "bad" if scenario == "malformed" else token
        )
    async with httpx.AsyncClient(transport=httpx.MockTransport(provider)) as auth:
        app.state.auth_http = auth
        response = await send(app, headers=headers, json=BODY)
    expect(response, status, code)
    assert token not in response.text
    app.state.get_profile_pool.assert_not_awaited()


def fictional_market(request, snapshot, state):
    row = RequirementResult(
        id="fictional_permission_check",
        jurisdiction="EU",
        state=state,
        needed_evidence=("fictional_proof",),
        missing_evidence=(),
        reasons=(),
        provenance=None,
        message_key=f"export_readiness.requirements.fictional_permission_check.{state}",
    )
    return MarketAssessment(
        **snapshot.context.model_dump(),
        policy_version=export_requirements.POLICY_VERSION,
        market=MarketResult(
            jurisdiction=request.jurisdiction,
            status="limited_assessment",
            as_of=request.as_of,
            reasons=("LIMITED_EU_SCOPE",),
            requirements=(row,),
        ),
    )


@pytest.mark.anyio
@pytest.mark.parametrize("revoke", [False, True])
async def test_fictional_permitted_requirement_and_final_revocation(
    boundary, monkeypatch, revoke
):
    app, state = boundary
    current_market = runtime.market_check

    def controlled(request, snapshot, product):
        if revoke and state["trace"].count("admitted") == 2:
            return current_market(request, snapshot, product)
        return runtime.MarketCheck(
            fictional_market(request, snapshot, "documented_not_satisfied")
        )

    monkeypatch.setattr(runtime, "market_check", controlled)
    response = await send(
        app, headers=HEADERS, json=BODY | {"target_jurisdiction": "EU"}
    )
    if revoke:
        expect(response, 503, "SERVICE_UNAVAILABLE")
        assert "fictional_permission_check" not in response.text
    else:
        expect(response, 200)
        action = response.json()["actions"][0]
        assert (
            action["kind"] == "documented_requirement_gap"
            and action["related_sources"] == []
        )
        assert action["source"]["id"] == "fictional_permission_check"


@pytest.mark.anyio
async def test_changed_grant_blocks_delivery_even_if_visible_finding_is_unchanged(
    boundary, monkeypatch
):
    app, state = boundary
    source = export_requirements.SourceReference(
        source_key="fictional",
        official_id="fictional",
        edition="fictional-v1",
        version_id=UUID(int=1),
        locator="Fictional clause",
        permission_revision="fictional-v1",
        parent_group_sha256="a" * 64,
        reference_url=None,
    )
    now = datetime.now(timezone.utc)
    grant = export_requirements.SourceGrant(
        rule_id="fictional_permission_check",
        rule_version="fictional-v1",
        source=source,
        status="approved",
        permissions=export_requirements.REQUIRED_PERMISSIONS,
        valid_from=now - timedelta(days=1),
        valid_until=now + timedelta(days=1),
    )

    def controlled(request, snapshot, _product):
        current = (
            grant
            if state["trace"].count("admitted") == 1
            else grant.model_copy(update={"status": "revoked"})
        )
        return runtime.MarketCheck(
            fictional_market(request, snapshot, "documented_not_satisfied"), (current,)
        )

    monkeypatch.setattr(runtime, "market_check", controlled)
    response = await send(
        app, headers=HEADERS, json=BODY | {"target_jurisdiction": "EU"}
    )
    expect(response, 503, "SERVICE_UNAVAILABLE")
    assert "fictional" not in response.text


@pytest.mark.anyio
@pytest.mark.parametrize(
    "change",
    [
        "none",
        "revoked",
        "same_result_grant",
        "same_result_proof",
        "missing_provision",
        "foreign_owner",
    ],
)
async def test_r8_runtime_rechecks_fictional_evidence_without_changing_readiness(
    boundary, change
):
    from dataclasses import replace

    from tests.test_export_rule_evidence import fictional_runtime

    app, state = boundary
    payload = BODY | {"target_jurisdiction": "EU"}
    baseline = await send(app, headers=HEADERS, json=payload)
    expect(baseline, 200)
    state["trace"].clear()
    operator, proofs, evidence = fictional_runtime(
        PRODUCT, OWNER, datetime.now(timezone.utc) - timedelta(seconds=1)
    )
    if change == "foreign_owner":
        state["owner"] = UUID(int=987)
    calls = 0

    def read(_):
        nonlocal calls
        calls += 1
        if change == "missing_provision":
            return replace(evidence, provisions=evidence.provisions[:1])
        if calls == 2:
            if change == "revoked":
                return replace(evidence, grants=())
            if change == "same_result_grant":
                first, second = evidence.grants
                return replace(
                    evidence,
                    grants=(
                        first.model_copy(update={"grant_revision": "fixture-v2"}),
                        second,
                    ),
                )
            if change == "same_result_proof":
                first, *rest = proofs.proofs
                proofs.proofs = (
                    first.model_copy(update={"proof_revision": "fixture-v2"}),
                    *rest,
                )
        return evidence

    app.state.export_rule_runtime = replace(operator, read_evidence=read)
    response = await send(app, headers=HEADERS, json=payload)
    if change == "foreign_owner":
        expect(response, 404, "RESOURCE_NOT_FOUND")
        assert calls == 0 and not proofs.calls
        return
    expect(response, 200)
    assert calls == (3 if change == "none" else 2)
    result = response.json()
    assert result["readiness"] == baseline.json()["readiness"]
    assert (
        "proof_revision" not in response.text and "grant_revision" not in response.text
    )
    if change == "none":
        assert result["market"]["requirements"][0]["state"] == "documented_satisfied"
    else:
        assert result["market"]["status"] == (
            "insufficient_evidence" if change == "missing_provision" else "withheld"
        )
        assert result["market"]["requirements"] == []
        assert "fictional_label_control" not in response.text
        assert any(
            action["id"] == "market:verify-externally" for action in result["actions"]
        )


@pytest.mark.anyio
@pytest.mark.parametrize(
    "change", ["grant_revoked", "proof_expired", "product_revised"]
)
async def test_r8_final_proof_read_interleaves_with_changes(
    boundary, monkeypatch, change
):
    from dataclasses import replace

    from tests.test_export_rule_evidence import fictional_runtime

    class Clock(datetime):
        instant = datetime.now(timezone.utc)

        @classmethod
        def now(cls, tz=None):
            return cls.instant.astimezone(tz)

    app, state = boundary
    monkeypatch.setattr(runtime, "datetime", Clock)
    started = Clock.instant
    timeout_at = started + timedelta(seconds=3)
    operator, proofs, evidence = fictional_runtime(
        PRODUCT, OWNER, started - timedelta(seconds=1)
    )
    proofs.proofs = tuple(
        proof.model_copy(update={"valid_until": timeout_at}) for proof in proofs.proofs
    )
    final_proof_read = asyncio.Event()
    finish_proof_read = asyncio.Event()
    read_proofs = proofs.read
    current_evidence = evidence

    async def paused_proofs(owner, context, rules):
        if len(proofs.calls) == 1:
            final_proof_read.set()
            await finish_proof_read.wait()
        return await read_proofs(owner, context, rules)

    monkeypatch.setattr(proofs, "read", paused_proofs)
    app.state.export_rule_runtime = replace(
        operator, read_evidence=lambda _: current_evidence
    )
    assessment = asyncio.create_task(
        send(app, headers=HEADERS, json=BODY | {"target_jurisdiction": "EU"})
    )
    try:
        await asyncio.wait_for(final_proof_read.wait(), timeout=3)
        if change == "grant_revoked":
            current_evidence = replace(evidence, grants=())
        elif change == "proof_expired":
            Clock.instant = timeout_at
        else:
            state["before"]["product_revision"] = PRODUCT.revision + 1
    finally:
        finish_proof_read.set()
        response = await assessment

    if change == "product_revised":
        expect(response, 409, "PRODUCT_VERSION_CONFLICT")
    else:
        expect(response, 200)
        assert response.json()["market"]["status"] == "withheld"
        assert response.json()["market"]["requirements"] == []
    assert "fictional_label_control" not in response.text


@pytest.mark.anyio
async def test_out_of_pilot_product_receives_scope_only_and_no_market_evidence(
    boundary, monkeypatch
):
    app, state = boundary
    monkeypatch.setattr(runtime.export_readiness, "PILOT_CRAFTS", frozenset())
    monkeypatch.setattr(export_requirements, "PILOT_CRAFTS", frozenset())
    response = await send(
        app, headers=HEADERS, json=BODY | {"target_jurisdiction": "DE"}
    )
    expect(response, 200)
    result = Assessment.model_validate_json(response.content)
    assert result.readiness.status == "outside_supported_scope"
    assert result.readiness.measure is None and result.readiness.criteria == ()
    assert result.market.status == "outside_supported_scope"
    assert result.market.reasons == ("PRODUCT_SCOPE_UNSUPPORTED",)
    assert (
        len(result.actions) == 1 and result.actions[0].id == "market:verify-externally"
    )
    assert "confirmations" not in state["trace"]


@pytest.mark.anyio
async def test_consolidated_schema_rejects_hidden_or_fabricated_action_references(
    boundary,
):
    app, _ = boundary
    response = await send(
        app, headers=HEADERS, json=BODY | {"target_jurisdiction": "EU"}
    )
    expect(response, 200)
    result = Assessment.model_validate_json(response.content)
    for changes in (
        {"source": {"kind": "requirement", "id": "fictional_hidden"}},
        {"message_key": "export_readiness.private.fictional_hidden"},
        {"id": "requirement:fictional_hidden:verify"},
        {"depends_on": ("requirement:fictional_hidden:verify",)},
    ):
        bad = result.actions[-1].model_dump() | changes
        with pytest.raises(ValidationError):
            Assessment.model_validate(
                result.model_dump() | {"actions": (*result.actions[:-1], bad)}
            )


@pytest.mark.anyio
async def test_unexpected_registry_activation_fails_closed_for_supported_scope(
    boundary, monkeypatch
):
    app, _ = boundary
    from types import SimpleNamespace

    monkeypatch.setattr(
        export_requirements, "CURRENT_REGISTRY", SimpleNamespace(rules=(object(),))
    )
    expect(
        await send(app, headers=HEADERS, json=BODY | {"target_jurisdiction": "EU"}),
        503,
        "SERVICE_UNAVAILABLE",
    )
