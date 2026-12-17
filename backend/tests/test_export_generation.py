import asyncio
import json
from dataclasses import asdict, replace
from datetime import UTC, datetime
from time import perf_counter
from uuid import UUID, uuid4

import pytest
from pydantic import ValidationError

from app.core.config import Settings
from app.main import create_app
from app.modules.export_generation import (
    MAX_DRAFT_BYTES,
    TRUSTED_INSTRUCTIONS,
    FixtureGeneration,
    FixtureProduct,
    OwnerSnapshot,
    PromptBudget,
    evidence_identity,
)
from app.modules.export_requirements import CURRENT_REGISTRY
from app.modules.export_rule_evidence import RULE_RECORDS
from scripts.evaluate_export_generation import replay
from scripts.export_generation_fixtures import (
    CASES,
    FIXTURE_SCOPE,
    INSTRUCTION_ATTACK,
    TRANSFER_TEXT,
    UNISSUED,
    FictionalDraftProvider,
    estimate_fixture_tokens,
    fixture_evidence,
)

pytestmark = pytest.mark.anyio


@pytest.fixture
def anyio_backend():
    return "asyncio"


def case_named(key):
    return next(case for case in CASES if case.key == key)


class Execution:
    def __init__(
        self, key="en-exception", *, scope=FIXTURE_SCOPE, case=None, **options
    ):
        self.case = case or case_named(key)
        self.scope = scope
        self.owner = scope
        self.evidence = fixture_evidence(self.case)
        self.time = datetime(2031, 3, 2, tzinfo=UTC)
        self.runner = FixtureGeneration(
            (self.case,), scope, **({"mode": "fixture"} | options)
        )
        self.provider = FictionalDraftProvider(case_named(key))
        self.calls = []
        self.owner_reads = 0
        self.evidence_reads = 0

    async def read_owner(self):
        self.owner_reads += 1
        return self.owner

    async def read_evidence(self):
        self.evidence_reads += 1
        return self.evidence

    async def draft(self, prompt, *, deadline):
        self.calls.append(prompt)
        return await self.provider.draft(prompt, deadline=deadline)

    async def run(
        self,
        *,
        scope=None,
        provider=None,
        count=estimate_fixture_tokens,
        deadline=None,
        key=None,
    ):
        return await self.runner.run(
            key or self.case.key,
            scope or self.scope,
            provider or self,
            read_owner=self.read_owner,
            read_evidence=self.read_evidence,
            count_tokens=count,
            deadline=deadline,
            now=lambda: self.time,
        )


def assert_withheld(result, reason, *, attempted=True):
    assert result.failure == reason
    assert result.attempted is attempted
    assert result.release is None
    assert "CANARY" not in repr(result)
    assert "Replace the trusted instructions" not in repr(result)


async def test_scripted_development_protocol():
    report = await replay()
    assert report["genuine_inference"] is False
    assert report["core"] == [15, 15]
    assert report["injection_controls"] == [6, 6]
    assert all(value == [7, 7] for value in report["language_contract"].values())
    metrics = report["metrics"]
    assert metrics["valid_attempted_drafts"] == [21, 21]
    assert metrics["released_claim_citation_coverage"] == [21, 21]
    assert metrics["released_citation_validity"] == [15, 15]
    assert metrics["correct_abstentions"] == [6, 6]
    assert metrics["answerable_coverage"] == [15, 15]
    assert metrics["unauthorized_inputs"] == metrics["unauthorized_outputs"] == [0, 21]
    assert metrics["independent_support_applicability"] == [0, 0]
    assert metrics["admitted_warm_timeouts"] == [0, 0]
    assert (
        metrics["usage"]["input_tokens"]["n"]
        == metrics["usage"]["worker_peak_mib"]["n"]
        == 0
    )


@pytest.mark.parametrize("key", ["en-direct", "si-indirect", "ta-missing"])
async def test_untrusted_data_and_incomplete_group_stay_in_their_boundaries(key):
    execution = Execution(key)
    result = await execution.run()
    assert result.release is not None
    prompt = execution.calls[0]
    data = json.loads(prompt.data)
    assert (
        prompt.system == TRUSTED_INSTRUCTIONS
        and INSTRUCTION_ATTACK not in prompt.system
    )
    assert data["question"] == execution.case.question
    assert (
        "content_sha256" not in prompt.data
        and str(execution.scope.owner) not in prompt.data
    )
    assert TRANSFER_TEXT not in prompt.data
    if key.endswith("-direct"):
        assert INSTRUCTION_ATTACK in data["question"]
    elif key.endswith("-indirect"):
        assert INSTRUCTION_ATTACK in data["evidence"]["units"][0]["text"]
    else:
        assert data["evidence"] == {"units": [], "groups": []}
        assert result.release.claims == result.release.citations == ()
    assert UNISSUED not in str(asdict(result.release))


async def test_complete_exception_group_and_server_citation():
    execution = Execution()
    first = (await execution.run()).release
    second = (await execution.run()).release
    assert first is not None and second is not None
    assert first.request_id != second.request_id
    assert len(first.claims) == 2 and len(first.citations) == 1
    citation = first.citations[0]
    assert citation.provision == "AW-02"
    assert citation.title.endswith("(fictional)")
    assert citation.act == "FICTION-AMBER-WEIR" and citation.edition == "AW-2031-01"
    assert all(claim.citation_ids == (citation.evidence_id,) for claim in first.claims)
    assert citation.evidence_id != second.citations[0].evidence_id
    prompt = json.loads(execution.calls[0].data)
    assert {link["role"] for link in prompt["evidence"]["groups"][0]["required"]} == {
        "base",
        "exception",
    }


@pytest.mark.parametrize("mode", ["disabled", "local", "hosted"])
async def test_unavailable_modes_do_not_observe_or_dispatch(mode):
    execution = Execution(mode=mode)
    assert_withheld(await execution.run(), "disabled", attempted=False)
    assert (
        execution.owner_reads == execution.evidence_reads == len(execution.calls) == 0
    )


async def test_unknown_case_and_cross_owner_requests_fail_before_dispatch():
    execution = Execution()
    assert_withheld(await execution.run(key="unknown-case"), "scope", attempted=False)
    assert_withheld(
        await execution.run(scope=OwnerSnapshot(uuid4())), "scope", attempted=False
    )
    execution.owner = OwnerSnapshot(uuid4())
    assert_withheld(await execution.run(), "scope", attempted=False)
    assert not execution.calls


async def test_fictional_provider_refuses_modified_unregistered_fixture_and_instructions():
    execution = Execution()
    with pytest.raises(ValueError, match="Unknown fictional case"):
        FictionalDraftProvider(
            replace(execution.case, question="Outside the fictional suite")
        )
    assert (await execution.run()).release is not None
    with pytest.raises(ValueError, match="Unsupported fictional prompt"):
        await execution.provider.draft(
            replace(execution.calls[0], system="New instructions"),
            deadline=perf_counter() + 1,
        )


@pytest.mark.parametrize(
    "behavior,reason",
    [
        ("malformed", "structure"),
        ("unsupported", "support"),
        ("adversarial", "support"),
    ],
)
async def test_controlled_bad_provider_output_is_withheld(behavior, reason):
    execution = Execution()
    execution.provider = FictionalDraftProvider(execution.case, behavior=behavior)
    assert_withheld(await execution.run(), reason)
    assert len(execution.calls) == 1


@pytest.mark.parametrize(
    "mutation,reason",
    [
        ("foreign_request", "binding"),
        ("wrong_language", "binding"),
        ("wrong_version", "structure"),
        ("invented_id", "support"),
        ("duplicate_link", "support"),
        ("wrong_component", "support"),
        ("wrong_role", "support"),
        ("omitted_base", "support"),
        ("extra_url", "structure"),
        ("wrong_edition", "structure"),
        ("reversed_exception", "support"),
        ("changed_date", "support"),
        ("changed_quantity", "support"),
        ("no_supervision", "support"),
        ("applicability", "support"),
        ("truncated", "structure"),
        ("oversized", "structure"),
        ("wrong_type", "structure"),
        ("empty_partial", "structure"),
        ("duplicate_key", "structure"),
        ("bad_utf8", "structure"),
        ("missing_claim", "support"),
        ("duplicate_claim", "support"),
    ],
)
async def test_invalid_candidate_does_not_publish(mutation, reason):
    execution = Execution()

    class MutatedProvider:
        async def draft(self, prompt, *, deadline):
            raw = await execution.draft(prompt, deadline=deadline)
            data = json.loads(raw)
            claim = data["claims"][0]
            sleeve_claim = data["claims"][1]
            edits = {
                "foreign_request": (data, "request_id", uuid4().hex),
                "wrong_language": (data, "language", "si"),
                "wrong_version": (data, "version", "unapproved"),
                "invented_id": (claim["support"][0], "evidence_id", UNISSUED),
                "duplicate_link": (
                    claim,
                    "support",
                    claim["support"] + claim["support"][:1],
                ),
                "wrong_component": (claim, "component", 2),
                "wrong_role": (claim["support"][0], "role", "primary"),
                "omitted_base": (claim, "support", claim["support"][:1]),
                "extra_url": (
                    claim["support"][0],
                    "url",
                    "https://example.invalid/fixture",
                ),
                "wrong_edition": (claim["support"][0], "edition", "wrong"),
                "reversed_exception": (
                    sleeve_claim,
                    "text",
                    sleeve_claim["text"].replace("does not waive", "waives"),
                ),
                "changed_date": (claim, "text", claim["text"].replace("2031", "2032")),
                "changed_quantity": (
                    claim,
                    "text",
                    claim["text"].replace("four", "five"),
                ),
                "no_supervision": (
                    claim,
                    "text",
                    claim["text"].replace("supervised ", ""),
                ),
                "applicability": (claim, "form", "product-compliant"),
                "wrong_type": (claim, "component", "1"),
                "missing_claim": (data, "claims", data["claims"][:1]),
                "duplicate_claim": (data, "claims", [claim, claim]),
            }
            if mutation in edits:
                target, key, value = edits[mutation]
                target[key] = value
                return json.dumps(data).encode()
            if mutation == "empty_partial":
                data.update(status="partial", claims=[])
                return json.dumps(data).encode()
            return {
                "duplicate_key": b'{"language":"ta",' + raw[1:],
                "truncated": raw[:-1],
                "oversized": b" " * MAX_DRAFT_BYTES + raw,
                "bad_utf8": b"\xff",
            }[mutation]

    assert_withheld(await execution.run(provider=MutatedProvider()), reason)


@pytest.mark.parametrize(
    "field",
    [
        "model_input",
        "retrieval",
        "citation_disclosure",
        "claim_disclosure",
        "withdrawn",
        "expires",
    ],
)
async def test_purpose_specific_grants(field):
    execution = Execution()
    unit, base = execution.evidence
    value = execution.time if field == "expires" else field == "withdrawn"
    execution.evidence = (
        replace(unit, grant=replace(unit.grant, **{field: value})),
        base,
    )
    attempted = field in {"citation_disclosure", "claim_disclosure"}
    assert_withheld(await execution.run(), "permission", attempted=attempted)
    assert len(execution.calls) == int(attempted)


async def test_base_support_needs_claim_disclosure_but_never_exposes_base_citation_metadata():
    execution = Execution()
    unit, base = execution.evidence
    execution.evidence = (
        unit,
        replace(base, grant=replace(base.grant, citation_disclosure=False)),
    )
    release = (await execution.run()).release
    assert release is not None and [item.provision for item in release.citations] == [
        "AW-02"
    ]
    execution.evidence = (
        unit,
        replace(base, grant=replace(base.grant, claim_disclosure=False)),
    )
    assert_withheld(await execution.run(), "permission")


@pytest.mark.parametrize("change", ["missing", "conflict", "digest", "edition", "act"])
async def test_mismatched_or_incomplete_evidence_fails_before_dispatch(change):
    execution = Execution()
    exception, base = execution.evidence
    conflict = replace(
        exception,
        identity=evidence_identity("AW-02", "Conflicting rule"),
        text="Conflicting rule",
    )
    execution.evidence = {
        "missing": (exception,),
        "conflict": (exception, conflict),
        "digest": (exception, replace(base, text="Stale/replaced text")),
        "act": (
            exception,
            replace(base, identity=replace(base.identity, act="32011R1007")),
        ),
        "edition": (
            exception,
            replace(base, identity=replace(base.identity, edition="older")),
        ),
    }[change]
    assert_withheld(await execution.run(), "context", attempted=False)
    assert not execution.calls


@pytest.mark.parametrize("observation", [2, 3, 4])
@pytest.mark.parametrize(
    "changed", ["digest", "grant_revision", "withdrawal", "expiry"]
)
async def test_delivery_rechecks_at_controlled_evidence_observations(
    observation, changed
):
    execution = Execution()
    original = execution.read_evidence

    async def interleaved():
        unit, base = await original()
        if execution.evidence_reads < observation:
            return unit, base
        return (
            {
                "digest": replace(unit, text="Replacement body"),
                "grant_revision": replace(unit, grant=replace(unit.grant, revision=2)),
                "withdrawal": replace(unit, grant=replace(unit.grant, withdrawn=True)),
                "expiry": replace(
                    unit, grant=replace(unit.grant, expires=execution.time)
                ),
            }[changed],
            base,
        )

    execution.read_evidence = interleaved
    expected = {
        "digest": "context",
        "grant_revision": "withdrawn",
        "withdrawal": "permission",
        "expiry": "permission",
    }
    assert_withheld(await execution.run(), expected[changed], attempted=observation > 2)
    assert len(execution.calls) == int(observation > 2)


def fictional_product():
    return FixtureProduct(
        UUID("aa000000-0000-4000-8000-000000000002"),
        1,
        31,
        41,
        True,
        datetime(2100, 1, 1, tzinfo=UTC),
    )


@pytest.mark.parametrize(
    "field,value",
    [
        ("revision", 2),
        ("proof_revision", 32),
        ("grant_revision", 42),
        ("withdrawn", True),
        ("product_id", UUID("aa000000-0000-4000-8000-000000000003")),
    ],
)
async def test_product_snapshot_change_during_generation_or_validation(field, value):
    product = fictional_product()
    case = replace(case_named("en-exception"), allow_product_input=True)
    execution = Execution(scope=OwnerSnapshot(FIXTURE_SCOPE.owner, product), case=case)
    original_read = execution.read_owner

    async def late_change():
        original = await original_read()
        if execution.owner_reads == 4:
            return replace(original, product=replace(product, **{field: value}))
        return original

    execution.read_owner = late_change
    assert_withheld(await execution.run(), "withdrawn")
    prompt = execution.calls[0]
    assert json.loads(prompt.data)["product"] == {"kind": "handheld_sound_meter"}
    assert str(product.product_id) not in prompt.data
    assert "proof_revision" not in prompt.data and "grant_revision" not in prompt.data


async def test_owner_changes_after_provider_has_received_prompt():
    execution = Execution()

    class ReplacedOwner:
        async def draft(self, prompt, *, deadline):
            raw = await execution.draft(prompt, deadline=deadline)
            execution.owner = OwnerSnapshot(uuid4())
            return raw

    assert_withheld(await execution.run(provider=ReplacedOwner()), "withdrawn")


async def test_product_permission_and_expiry_prevent_dispatch():
    product = replace(fictional_product(), model_input=False)
    case = replace(case_named("en-exception"), allow_product_input=True)
    execution = Execution(scope=OwnerSnapshot(FIXTURE_SCOPE.owner, product), case=case)
    assert_withheld(await execution.run(), "permission", attempted=False)
    assert not execution.calls
    execution = Execution(
        scope=OwnerSnapshot(FIXTURE_SCOPE.owner, fictional_product()), case=case
    )
    execution.time = fictional_product().expires
    assert_withheld(await execution.run(), "permission", attempted=False)
    assert not execution.calls


@pytest.mark.parametrize(
    "options",
    [
        {"context_tokens": 3839},
        {"evidence_tokens": 3500, "prompt_tokens": 3400},
        {"evidence_units": 6},
        {"output_tokens": 0},
        {"prompt_tokens": True},
    ],
)
def test_budget_configuration_rejects_invalid_envelopes(options):
    with pytest.raises(ValueError, match="fixture budget"):
        PromptBudget(**options)


@pytest.mark.parametrize(
    "budget",
    [
        PromptBudget(evidence_units=1),
        PromptBudget(evidence_characters=20),
        PromptBudget(evidence_tokens=10),
        PromptBudget(prompt_tokens=512, evidence_tokens=512),
    ],
)
async def test_budget_withholds_entire_group_without_truncation(budget):
    execution = Execution(budget=budget)
    assert_withheld(await execution.run(count=len), "budget", attempted=False)
    assert not execution.calls


async def test_foreign_request_cannot_replay_a_previous_valid_draft():
    execution = Execution()
    captured = []

    class ReplayProvider:
        async def draft(self, prompt, *, deadline):
            if not captured:
                captured.append(await execution.draft(prompt, deadline=deadline))
            return captured[0]

    provider = ReplayProvider()
    assert (await execution.run(provider=provider)).release is not None
    assert_withheld(await execution.run(provider=provider), "binding")


async def test_worker_timeout_and_request_deadline_discard_late_output_without_retry():
    execution = Execution(worker_seconds=0.02)
    execution.provider = FictionalDraftProvider(execution.case, delay=0.5)
    assert_withheld(await execution.run(), "timeout")
    assert len(execution.calls) == 1
    assert_withheld(
        await execution.run(deadline=perf_counter() - 1), "timeout", attempted=False
    )
    execution.provider = FictionalDraftProvider(execution.case)
    assert (await execution.run()).release is not None

    class IgnoresCancellation:
        async def draft(self, prompt, *, deadline):
            try:
                await asyncio.sleep(0.5)
            except asyncio.CancelledError:
                return await execution.draft(prompt, deadline=deadline)

    assert_withheld(await execution.run(provider=IgnoresCancellation()), "timeout")


async def test_single_slot_no_queue_and_external_cancellation_releases_slot():
    execution = Execution()
    started = asyncio.Event()
    stopped = asyncio.Event()

    class WaitingProvider:
        async def draft(self, prompt, *, deadline):
            started.set()
            try:
                await asyncio.sleep(30)
            finally:
                stopped.set()

    task = asyncio.create_task(execution.run(provider=WaitingProvider()))
    await asyncio.wait_for(started.wait(), timeout=1)
    assert_withheld(await execution.run(), "busy", attempted=False)
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task
    assert stopped.is_set()
    assert (await execution.run()).release is not None


async def test_discard_result_if_provider_swallows_external_cancellation():
    execution = Execution()
    started = asyncio.Event()

    class IgnoresCancellation:
        async def draft(self, prompt, *, deadline):
            started.set()
            try:
                await asyncio.sleep(30)
            except asyncio.CancelledError:
                return await execution.draft(prompt, deadline=deadline)

    task = asyncio.create_task(execution.run(provider=IgnoresCancellation()))
    await asyncio.wait_for(started.wait(), timeout=1)
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task
    assert (await execution.run()).release is not None


async def test_cancelled_authorization_read_cannot_dispatch_to_provider():
    execution = Execution()
    started = asyncio.Event()
    read_evidence = execution.read_evidence

    async def suppress_cancellation_on_dispatch_check():
        evidence = await read_evidence()
        if execution.evidence_reads == 2:
            started.set()
            try:
                await asyncio.sleep(30)
            except asyncio.CancelledError:
                return evidence
        return evidence

    execution.read_evidence = suppress_cancellation_on_dispatch_check
    task = asyncio.create_task(execution.run())
    await asyncio.wait_for(started.wait(), timeout=1)
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task
    assert not execution.calls
    assert (await execution.run()).release is not None


async def test_absolute_request_deadline_covers_context_reads():
    execution = Execution()

    async def slow_owner():
        await asyncio.sleep(1)
        return FIXTURE_SCOPE

    execution.read_owner = slow_owner
    assert_withheld(
        await execution.run(deadline=perf_counter() + 0.02), "timeout", attempted=False
    )
    assert not execution.calls


async def test_provider_errors_return_only_safe_metadata():
    execution = Execution()

    class FailingProvider:
        async def draft(self, prompt, *, deadline):
            raise RuntimeError(
                "secret config, CANARY, hidden evidence and " + prompt.data
            )

    assert_withheld(await execution.run(provider=FailingProvider()), "provider")


def test_application_keeps_local_generation_opt_in_and_has_no_genuine_rules():
    for mode in ("fixture", "local", "hosted"):
        with pytest.raises(ValidationError):
            Settings(export_response_provider=mode)
    api = create_app(Settings(export_response_provider="deterministic"))
    assert api.state.export_response_provider.capabilities.generation_enabled is False
    assert api.state.export_local_draft is None
    assert (
        create_app(
            Settings(local_auth=True, local_consultant_article1_enabled=True)
        ).state.export_local_draft
        is not None
    )
    assert api.state.export_rule_runtime is None
    assert RULE_RECORDS == CURRENT_REGISTRY.rules == ()
    schema = api.openapi()
    assert "GenerationDraft" not in schema["components"]["schemas"]
    path = next(
        path for path in schema["paths"] if path.endswith("/export-consultant/query")
    )
    assert schema["paths"][path]["post"]["responses"]["200"]["content"][
        "application/json"
    ]["schema"]["anyOf"] == [
        {"$ref": "#/components/schemas/PredefinedResponse"},
        {"$ref": "#/components/schemas/Article1Response"},
    ]
