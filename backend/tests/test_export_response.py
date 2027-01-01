"""Fictional coverage of the Step 10.4C boundary without provider I/O."""

import hashlib
import json
import socket
import subprocess
import sys
from dataclasses import asdict, replace
from multiprocessing.process import BaseProcess
from pathlib import Path
from time import perf_counter
from types import SimpleNamespace
from typing import get_args
from unittest.mock import Mock
from uuid import UUID

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import Settings
from app.main import create_app
from app.modules import export_retrieval
from app.modules.export_evidence import (
    Component,
    DecisionTimings,
    EvidenceDecision,
    EvidencePackage,
    EvidenceRequest,
    ExportEvidenceDecider,
    Requirement,
    ScopeAssessment,
    SelectedEvidence,
    UnresolvedReference,
)
from app.modules.export_references import Reference
from app.modules.export_response import (
    ProviderConfigurationError,
    ProviderFailure,
    RenderedResponse,
    respond_to_evidence,
    response_provider,
)
from app.modules.export_response_messages import MESSAGES, TEMPLATE_VERSION
from app.schemas.export_response import ClarificationCode, PredefinedResponse

FIXTURE = Path(__file__).with_name("fixtures") / "export_response_development_v1.json"
FIXTURE_SHA = "496673aa061466044c3d059a59aaf8c4d579020f6164709551f31a250b43c4a3"
REQUEST_ID = UUID(int=101)
PRIVATE = "FICTIONAL-PERSONAL-DATA-MARKER"
SOURCE = "FICTIONAL-SOURCE-PASSAGE-MARKER"
LINK = "https://unapproved.example.invalid/fictional-draft"


def fictional_decision(
    *,
    language="en",
    status="insufficient_evidence",
    clarification=(),
    limitations=(),
    jurisdiction=None,
    error=None,
    issues=(),
    components=(),
    selected=(),
    mode="hybrid",
):
    return EvidenceDecision(
        EvidencePackage(
            original_question=f"Fictional question containing {PRIVATE}",
            response_language=language,
            status=status,
            scope=ScopeAssessment(
                "eu_level" if not jurisdiction else "unsupported", jurisdiction, ()
            ),
            components=components,
            references=(),
            unresolved=(),
            selected=selected,
            confirmed_context=(("fictional_product", PRIVATE),),
            limitations=limitations,
        ),
        clarification,
        mode,
        issues,
        False,
        error,
        DecisionTimings(),
    )


def uncleared_evidence():
    return SelectedEvidence(
        id="E1",
        official_id="FICTIONAL-REGISTRY-1",
        document_id=UUID(int=21),
        version_id=UUID(int=22),
        chunk_id=UUID(int=23),
        edition="invented-edition",
        edition_date="2026-12-11",
        locator="Article 22",
        section=SOURCE,
        source="fictional-unapproved",
        title=SOURCE,
        language="en",
        jurisdiction="EU",
        edition_url=LINK,
        issuing_authority="Fictional archive",
        attribution=PRIVATE,
        license_url=LINK,
        permission_revision="unapproved-revision",
        content_sha256="f" * 64,
        roles=((1, "primary"),),
        ranking=None,
    )


def render(decision, provider=None, **options):
    return respond_to_evidence(
        decision,
        provider if provider is not None else response_provider("deterministic"),
        request_id=options.pop("request_id", REQUEST_ID),
        deadline=options.pop("deadline", perf_counter() + 3),
        **options,
    )


@pytest.mark.parametrize(
    "case", json.loads(FIXTURE.read_bytes())["cases"], ids=lambda case: case["id"]
)
def test_frozen_development_cases(case):
    detail = case.get("detail")
    components = ()
    if detail == "annex":
        missing = Requirement(("fictional-archive", "ANNEX IV"), "exception")
        components = (
            Component(1, "unreviewed", required=(missing,), missing=(missing,)),
        )
    elif detail == "bounded_group":
        required = Requirement(("fictional-archive", "Article 22"))
        components = (
            Component(
                1, "unreviewed", required=(required,), limitations=("RESOURCE_LIMIT",)
            ),
        )
    decision = fictional_decision(
        language=case["language"],
        status=case["status"],
        clarification=tuple(case.get("clarification", ())),
        limitations=tuple(case.get("limitations", ())),
        jurisdiction=case.get("target"),
        error=case.get("upstream_error"),
        components=components,
        selected=(uncleared_evidence(),) if detail == "uncleared_metadata" else (),
    )
    if detail == "malformed_package":
        decision = replace(decision, package={"content": SOURCE})
    result = render(
        decision,
        deadline=0 if detail == "deadline" else perf_counter() + 3,
        cancelled=lambda: detail == "cancelled",
    )
    expected = case["expected"]
    if "failure" in expected:
        assert isinstance(result, ProviderFailure)
        assert (result.kind, result.code, result.http_status) == (
            expected["failure"],
            expected["code"],
            expected["http"],
        )
        if result.code is None:
            assert result.envelope(REQUEST_ID) is None
        else:
            envelope = result.envelope(REQUEST_ID).model_dump(mode="json")
            assert set(envelope) == {"error"}
            assert set(envelope["error"]) == {"code", "message", "request_id"}
            assert envelope["error"]["code"] == expected["code"]
            assert envelope["error"]["request_id"] == str(REQUEST_ID)
            assert envelope["error"]["message"] in MESSAGES[result.code]
        serialized = repr(result.envelope(REQUEST_ID))
    else:
        assert isinstance(result, RenderedResponse)
        wire = result.payload.model_dump(mode="json")
        assert set(wire) == {
            "request_id",
            "status",
            "mode",
            "language",
            "target_jurisdiction",
            "product_context",
            "retrieval",
            "message_code",
            "claims",
            "next_steps",
            "citations",
            "limitations",
            "clarification",
            "model",
        }
        assert wire["status"] == expected["status"]
        assert wire["message_code"] == expected["code"]
        assert wire["clarification"] == expected.get("clarification", [])
        assert wire["target_jurisdiction"] == expected.get("target", "EU")
        assert wire["language"] == case["language"]
        assert (
            result.message
            == MESSAGES[expected["code"]][("en", "si", "ta").index(wire["language"])]
        )
        assert wire["retrieval"] == {
            "mode": "hybrid",
            "policy_version": "export-retrieval-v2",
        }
        assert wire["mode"] == "predefined"
        assert wire["claims"] == wire["next_steps"] == wire["citations"] == []
        assert wire["model"] is wire["product_context"] is None
        assert result.template_version == TEMPLATE_VERSION
        assert [detail.code for detail in result.details] == expected.get(
            "detail_keys", []
        )
        serialized = repr(result)
    for marker in (
        PRIVATE,
        SOURCE,
        LINK,
        "unapproved-revision",
        "invented-edition",
        "f" * 64,
    ):
        assert marker not in serialized


def test_fixture_hash_and_catalog_bounds():
    assert (
        hashlib.sha256(FIXTURE.read_bytes().replace(b"\r\n", b"\n")).hexdigest()
        == FIXTURE_SHA
    )
    for translations in MESSAGES.values():
        assert len(set(translations)) == 3
        assert all(1 <= len(text) <= 240 and "\n" not in text for text in translations)


@pytest.mark.parametrize("reason", get_args(ClarificationCode))
def test_existing_clarification_reasons_ask_only_for_selected_detail(reason):
    decision = fictional_decision(
        status="clarification_required", clarification=(reason,)
    )
    result = render(decision)
    assert result.payload.clarification == (reason,)
    assert len(result.clarification) == 1
    assert result.clarification[0].text == MESSAGES[reason][0]


def test_clarification_deduplicates_and_preserves_bounded_source_order():
    reasons = (
        "PRODUCT_USE_REQUIRED",
        "PRODUCT_USE_REQUIRED",
        "SALES_CONTEXT_REQUIRED",
        "PRODUCT_MATERIAL_REQUIRED",
        "REGULATION_REFERENCE_REQUIRED",
    )
    result = render(
        fictional_decision(status="clarification_required", clarification=reasons)
    )
    assert result.payload.clarification == (reasons[0], reasons[2], reasons[3])


@pytest.mark.parametrize(
    ("limits", "details", "wire"),
    [
        (("DEPENDENCY_UNAVAILABLE",), ("DEPENDENCY_UNAVAILABLE",), ("COVERAGE_GAP",)),
        (("EDITION_UNAVAILABLE",), ("EDITION_UNAVAILABLE",), ("COVERAGE_GAP",)),
        (("PROVISION_UNAVAILABLE",), ("PROVISION_UNAVAILABLE",), ("COVERAGE_GAP",)),
        (("DOCUMENT_OUTSIDE_CORPUS",), ("DOCUMENT_OUTSIDE_CORPUS",), ("COVERAGE_GAP",)),
        (
            ("REFERENCE_FORMAT_UNSUPPORTED",),
            ("REFERENCE_FORMAT_UNSUPPORTED",),
            ("COVERAGE_GAP",),
        ),
        (
            ("SEMANTIC_UNAVAILABLE", "COVERAGE_GAP", "EDITION_UNAVAILABLE"),
            ("SEMANTIC_UNAVAILABLE", "COVERAGE_GAP", "EDITION_UNAVAILABLE"),
            ("SEMANTIC_UNAVAILABLE", "COVERAGE_GAP"),
        ),
        (("STORED_EDITION_ONLY",), (), ()),
    ],
)
def test_detailed_messages_map_to_existing_wire_limits(limits, details, wire):
    result = render(fictional_decision(limitations=limits))
    assert isinstance(result, RenderedResponse)
    assert tuple(item.code for item in result.details) == details
    assert result.payload.limitations == wire


@pytest.mark.parametrize(
    ("limits", "issues", "error", "kind", "code", "http"),
    [
        (
            (),
            (),
            "RETRIEVAL_UNAVAILABLE",
            "retrieval_unavailable",
            "RETRIEVAL_UNAVAILABLE",
            503,
        ),
        (
            ("EVIDENCE_INTEGRITY_FAILURE",),
            (),
            "RETRIEVAL_UNAVAILABLE",
            "evidence_integrity",
            "RETRIEVAL_UNAVAILABLE",
            503,
        ),
        (
            ("RESOURCE_LIMIT",),
            (),
            "RETRIEVAL_UNAVAILABLE",
            "retrieval_deadline",
            "RETRIEVAL_UNAVAILABLE",
            503,
        ),
        (
            (),
            ("deadline",),
            "RETRIEVAL_UNAVAILABLE",
            "retrieval_deadline",
            "RETRIEVAL_UNAVAILABLE",
            503,
        ),
        (("CANCELLED",), (), "SERVICE_UNAVAILABLE", "cancelled", None, None),
        ((), ("cancelled",), "RETRIEVAL_UNAVAILABLE", "cancelled", None, None),
        (("QUERY_TOO_LONG",), (), None, "query_too_long", "QUERY_TOO_LONG", 422),
        (
            (),
            ("rights_unavailable",),
            "RETRIEVAL_UNAVAILABLE",
            "permission",
            "RETRIEVAL_UNAVAILABLE",
            503,
        ),
    ],
)
def test_upstream_failures_keep_distinct_internal_kinds(
    limits, issues, error, kind, code, http
):
    result = render(
        fictional_decision(
            status="service_unavailable" if error else "insufficient_evidence",
            limitations=limits,
            error=error,
            issues=issues,
        )
    )
    assert isinstance(result, ProviderFailure)
    assert (result.kind, result.code, result.http_status) == (kind, code, http)


@pytest.mark.parametrize("environment", ["development", "production"])
def test_generation_disabled_by_default_in_each_environment(monkeypatch, environment):
    monkeypatch.delenv("CEYLON_EXPORT_RESPONSE_PROVIDER", raising=False)
    config = Settings(environment=environment, _env_file=None)
    provider = create_app(config).state.export_response_provider
    assert provider.capabilities.mode == "deterministic"
    assert provider.capabilities.availability == "available"
    assert provider.capabilities.languages == ("en", "si", "ta")
    assert provider.capabilities.generation_enabled is False


@pytest.mark.parametrize("name", ["local", "hosted", "qwen", "DETERMINISTIC", ""])
def test_unimplemented_provider_names_fail_closed(monkeypatch, name):
    monkeypatch.setenv("CEYLON_EXPORT_RESPONSE_PROVIDER", name)
    with pytest.raises(ValidationError):
        Settings(_env_file=None)
    with pytest.raises(
        ProviderConfigurationError, match="Unsupported export response provider"
    ):
        response_provider(name)


def test_explicitly_disabled_provider_cannot_render():
    provider = response_provider("disabled")
    assert provider.capabilities.availability == "disabled"
    assert provider.capabilities.languages == ()
    assert provider.capabilities.generation_enabled is False
    assert render(fictional_decision(), provider).kind == "service_unavailable"
    assert (
        render(fictional_decision(status="answered"), provider).kind
        == "generation_unavailable"
    )
    assert (
        render(fictional_decision(), provider, cancelled=lambda: True).kind
        == "cancelled"
    )


@pytest.mark.parametrize(
    "updates",
    [
        {"status": "approved"},
        {"decision_strategy": "unexpected"},
        {"retrieval_strategy": "unexpected"},
        {"scope": ScopeAssessment("eu_level", "../internal", ())},
        {"generation_processing": "approved"},
        {"generator_token_count": 3},
        {"components": ("private",)},
        {"components": (Component(1, "unreviewed", missing=("private",)),)},
        {"unresolved": ("private",)},
        {"limitations": ({"raw": SOURCE},)},
    ],
)
def test_malformed_decisions_fail_closed(updates):
    decision = fictional_decision()
    result = render(replace(decision, package=replace(decision.package, **updates)))
    assert result.kind == "invalid_decision"


@pytest.mark.parametrize(
    "updates",
    [
        {"message_code": "OUT_OF_SCOPE"},
        {"status": "answered"},
        {"language": "xx"},
        {"mode": "generated"},
        {"claims": ({"text": SOURCE},)},
        {"citations": ({"url": LINK},)},
        {"clarification": ("PRODUCT_USE_REQUIRED",)},
        {"limitations": ("UNKNOWN",)},
        {"model": {"provider": "fictional"}},
        {"source_text": SOURCE},
    ],
)
def test_predefined_schema_rejects_unapproved_payloads(updates):
    payload = render(fictional_decision()).payload.model_dump()
    with pytest.raises(ValidationError):
        PredefinedResponse.model_validate({**payload, **updates})


def test_replaceable_provider_receives_minimal_input_and_existing_deadline(monkeypatch):
    clock = Mock(return_value=5.0)
    monkeypatch.setattr(export_retrieval, "perf_counter", clock)
    cancelled = Mock(return_value=False)
    deterministic = response_provider("deterministic")

    def late(request, *, deadline, cancelled):
        result = deterministic.render(request, deadline=deadline, cancelled=cancelled)
        clock.return_value = deadline
        return result

    provider = SimpleNamespace(render=Mock(side_effect=late))
    decision = fictional_decision(selected=(uncleared_evidence(),), language="ta")
    result = render(decision, provider, deadline=8.0, cancelled=cancelled)
    assert result == ProviderFailure("deadline", "ta")
    args, kwargs = provider.render.call_args
    assert kwargs == {"deadline": 8.0, "cancelled": cancelled}
    assert set(asdict(args[0])) == {
        "request_id",
        "status",
        "language",
        "jurisdiction",
        "retrieval_mode",
        "clarification",
        "details",
    }
    assert PRIVATE not in repr(args[0]) and SOURCE not in repr(args[0])


def test_late_cancellation_discards_completed_local_response():
    calls = []
    cancelled = lambda: bool(calls)
    deterministic = response_provider("deterministic")

    def late(request, **kwargs):
        response = deterministic.render(request, **kwargs)
        calls.append(response)
        return response

    result = render(
        fictional_decision(), SimpleNamespace(render=late), cancelled=cancelled
    )
    assert isinstance(calls[0], RenderedResponse)
    assert result == ProviderFailure("cancelled", "en")


def test_unavailable_annex_reference_does_not_echo_reference_text():
    decision = fictional_decision(limitations=("PROVISION_UNAVAILABLE",))
    reference = UnresolvedReference(
        Reference("annex", PRIVATE, 0, len(PRIVATE)), "PROVISION_UNAVAILABLE"
    )
    result = render(
        replace(decision, package=replace(decision.package, unresolved=(reference,)))
    )
    assert tuple(detail.code for detail in result.details) == ("ANNEX_UNAVAILABLE",)
    assert PRIVATE not in repr(result)


def test_unavailable_rights_cannot_produce_success_from_completed_decision():
    decision = fictional_decision(limitations=("SOURCE_RIGHTS_UNAVAILABLE",))
    provider = Mock()
    assert render(decision, provider) == ProviderFailure("permission", "en")
    provider.render.assert_not_called()


def test_evidence_pipeline_preserves_locale_and_original_without_echo():
    original = "මේ පිළිබඳ වැඩි විස්තර අවශ්‍යයි"
    retriever = Mock()
    deadline = perf_counter() + 10
    decision = ExportEvidenceDecider(retriever).assess(
        EvidenceRequest(question=original),
        deadline=deadline,
    )
    assert decision.package.original_question == original
    assert decision.package.response_language == "si"
    result = render(decision, deadline=deadline)
    assert result.payload.language == "si"
    assert result.payload.clarification == ("TARGET_JURISDICTION_REQUIRED",)
    assert original not in repr(result)
    retriever.retrieve.assert_not_called()


def test_provider_does_not_perform_io_or_start_inference(monkeypatch):
    def forbidden(*args, **kwargs):
        pytest.fail("Response rendering attempted external I/O or resource startup")

    monkeypatch.setattr(socket, "socket", forbidden)
    monkeypatch.setattr(subprocess, "Popen", forbidden)
    monkeypatch.setattr(BaseProcess, "start", forbidden)
    monkeypatch.setattr(httpx.Client, "send", forbidden)
    monkeypatch.setattr(httpx.AsyncClient, "send", forbidden)
    monkeypatch.setattr(Path, "open", forbidden)
    modules = set(sys.modules)
    for name in ("deterministic", "disabled"):
        provider = response_provider(name)
        assert (
            render(fictional_decision(status="partial"), provider).code
            == "GENERATION_UNAVAILABLE"
        )
        render(fictional_decision(), provider)
    assert not {
        "torch",
        "transformers",
        "sentence_transformers",
        "llama_cpp",
        "onnxruntime",
    } & (sys.modules.keys() - modules)


def test_backend_startup_and_openapi_remain_inference_disabled(monkeypatch):
    for name in (
        "CEYLON_EXPORT_RESPONSE_PROVIDER",
        "CEYLON_LOCAL_VISION_ENABLED",
        "CEYLON_LOCAL_AUTH",
    ):
        monkeypatch.delenv(name, raising=False)
    app = create_app(Settings(_env_file=None))
    with TestClient(app) as client:
        assert client.get("/health").json()["status"] == "ok"
        spec = client.get("/openapi.json").json()
        assert len(spec["paths"]) == 57
        assert set(spec["paths"]["/me/ai/product-configuration"]) == {"get"}
        methods = {"get", "post", "put", "patch", "delete", "options", "head", "trace"}
        assert sum(len(methods & path.keys()) for path in spec["paths"].values()) == 70
        for path in (
            "/auth/enrol/artisan/password",
            "/auth/enrol/buyer/password",
            "/auth/enrol/complete-password",
        ):
            assert set(spec["paths"][path]) == {"post"}
        assert set(spec["paths"]["/me/portfolio/description"]) == {"post"}
        history = "/me/export-consultant/history"
        assert set(spec["paths"][history]) == {"get"}
        assert set(spec["paths"][f"{history}/{{consultation_id}}"]) == {"get", "delete"}
        assert set(spec["paths"]["/me/products/{product_id}/ai-analyses"]) == {
            "get",
            "post",
        }
        assert set(spec["paths"]["/me/export-consultant/query"]) == {"post"}
        readiness = "/me/products/{product_id}/export-readiness"
        consultant = spec["paths"]["/me/export-consultant/query"]["post"]["responses"]
        assessment = spec["paths"][f"{readiness}/assessment"]["post"]["responses"]
        availability = spec["paths"][f"{readiness}/availability"]["get"]["responses"]
        for responses in (consultant, assessment):
            assert responses["413"]["description"] == "Request Entity Too Large"
        for responses in (consultant, assessment, availability):
            assert responses["422"]["description"] == "Unprocessable Entity"
        for status in ("413", "422"):
            assert tuple(consultant[status]) == ("description", "content")
            assert tuple(assessment[status]) == ("content", "description")
        assert tuple(availability["422"]) == ("content", "description")
        assert (
            app.state.export_response_provider.capabilities.generation_enabled is False
        )
