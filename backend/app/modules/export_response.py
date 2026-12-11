"""Minimized response boundary for the internal export evidence decision."""

import re
from collections.abc import Callable
from dataclasses import dataclass
from typing import Literal, Protocol, cast, get_args
from uuid import UUID

from app.modules.export_evidence import (
    DECISION_VERSION,
    MAX_LOOKUPS,
    MAX_PARTS,
    Component,
    EvidenceDecision,
    EvidencePackage,
    Reason,
    Requirement,
    Scope,
    ScopeAssessment,
    Status,
    UnresolvedReference,
)
from app.modules.export_references import MAX_REFERENCES, Reference
from app.modules.export_response_messages import TEMPLATE_VERSION, DetailCode, message
from app.modules.export_retrieval import (
    STRATEGY_VERSION,
    Issue,
    Mode,
    RetrievalCancelled,
    RetrievalDeadline,
    not_cancelled,
    remaining,
)
from app.modules.knowledge_embeddings import Language
from app.schemas.export_response import (
    MESSAGE_CODES,
    ClarificationCode,
    ErrorCode,
    LimitationCode,
    PredefinedResponse,
    PredefinedStatus,
    ResponseErrorEnvelope,
    ResponseProblem,
    ResponseRetrieval,
)

ProviderMode = Literal["disabled", "deterministic"]
FailureKind = Literal[
    "generation_unavailable",
    "service_unavailable",
    "retrieval_unavailable",
    "evidence_integrity",
    "permission",
    "deadline",
    "retrieval_deadline",
    "cancelled",
    "invalid_decision",
    "query_too_long",
]
ERROR_CODES: dict[FailureKind, ErrorCode] = {
    "generation_unavailable": "GENERATION_UNAVAILABLE",
    "service_unavailable": "SERVICE_UNAVAILABLE",
    "retrieval_unavailable": "RETRIEVAL_UNAVAILABLE",
    "evidence_integrity": "RETRIEVAL_UNAVAILABLE",
    "permission": "RETRIEVAL_UNAVAILABLE",
    "deadline": "SERVICE_UNAVAILABLE",
    "retrieval_deadline": "RETRIEVAL_UNAVAILABLE",
    "invalid_decision": "SERVICE_UNAVAILABLE",
    "query_too_long": "QUERY_TOO_LONG",
}
LANGUAGES: tuple[Language, ...] = get_args(Language)
REASONS = frozenset(get_args(Reason))
CLARIFICATION_CODES = frozenset(get_args(ClarificationCode))
LIMITATION_CODES: dict[DetailCode, LimitationCode] = {
    "COVERAGE_GAP": "COVERAGE_GAP",
    "DEPENDENCY_UNAVAILABLE": "COVERAGE_GAP",
    "ANNEX_UNAVAILABLE": "COVERAGE_GAP",
    "EVIDENCE_GROUP_INCOMPLETE": "COVERAGE_GAP",
    "RESOURCE_LIMIT": "COVERAGE_GAP",
    "EDITION_UNAVAILABLE": "COVERAGE_GAP",
    "PROVISION_UNAVAILABLE": "COVERAGE_GAP",
    "REFERENCE_FORMAT_UNSUPPORTED": "COVERAGE_GAP",
    "DOCUMENT_OUTSIDE_CORPUS": "COVERAGE_GAP",
    "APPLICABILITY_UNCERTAIN": "APPLICABILITY_UNCERTAIN",
    "SEMANTIC_UNAVAILABLE": "SEMANTIC_UNAVAILABLE",
    "LEXICAL_UNAVAILABLE": "LEXICAL_UNAVAILABLE",
}
DETAIL_CODES = frozenset(get_args(DetailCode))
ANNEX_LOCATOR = re.compile(r"ANNEX [IVXLCDM]+")


class ProviderConfigurationError(ValueError):
    pass


@dataclass(frozen=True)
class ProviderCapabilities:
    mode: ProviderMode
    availability: Literal["available", "disabled"]
    languages: tuple[Language, ...]
    generation_enabled: Literal[False] = False


@dataclass(frozen=True)
class ResponseInput:
    """Only approved status and display parameters cross the provider boundary."""

    request_id: UUID
    status: PredefinedStatus
    language: Language
    jurisdiction: str | None
    retrieval_mode: Mode
    clarification: tuple[ClarificationCode, ...]
    details: tuple[DetailCode, ...]


@dataclass(frozen=True)
class InterfaceMessage:
    code: DetailCode | ClarificationCode
    text: str


@dataclass(frozen=True)
class RenderedResponse:
    payload: PredefinedResponse
    template_version: str
    message: str
    clarification: tuple[InterfaceMessage, ...]
    details: tuple[InterfaceMessage, ...]


@dataclass(frozen=True)
class ProviderFailure:
    kind: FailureKind
    language: Language

    @property
    def code(self) -> ErrorCode | None:
        return ERROR_CODES.get(self.kind)

    @property
    def http_status(self) -> Literal[422, 503] | None:
        if self.code is None:
            return None
        return 422 if self.code == "QUERY_TOO_LONG" else 503

    def envelope(self, request_id: UUID) -> ResponseErrorEnvelope | None:
        code = self.code
        if code is None:
            return None
        return ResponseErrorEnvelope(
            error=ResponseProblem(
                code=code, message=message(code, self.language), request_id=request_id
            )
        )


ResponseResult = RenderedResponse | ProviderFailure


class ResponseProvider(Protocol):
    @property
    def capabilities(self) -> ProviderCapabilities: ...

    def render(
        self,
        request: ResponseInput,
        *,
        deadline: float,
        cancelled: Callable[[], bool],
    ) -> ResponseResult: ...


def stopped(
    language: Language, deadline: float, cancelled: Callable[[], bool]
) -> ProviderFailure | None:
    try:
        remaining(deadline, cancelled)
    except RetrievalCancelled:
        return ProviderFailure("cancelled", language)
    except RetrievalDeadline:
        return ProviderFailure("deadline", language)
    return None


class DeterministicResponseProvider:
    capabilities = ProviderCapabilities("deterministic", "available", LANGUAGES)

    def render(
        self, request: ResponseInput, *, deadline: float, cancelled: Callable[[], bool]
    ) -> ResponseResult:
        if terminal := stopped(request.language, deadline, cancelled):
            return terminal
        code = MESSAGE_CODES[request.status]
        payload = PredefinedResponse(
            request_id=request.request_id,
            status=request.status,
            language=request.language,
            target_jurisdiction=request.jurisdiction,
            retrieval=ResponseRetrieval(mode=request.retrieval_mode),
            message_code=code,
            limitations=tuple(
                dict.fromkeys(
                    LIMITATION_CODES[detail]
                    for detail in request.details
                    if detail in LIMITATION_CODES
                )
            ),
            clarification=request.clarification,
        )
        return RenderedResponse(
            payload,
            TEMPLATE_VERSION,
            message(code, request.language),
            tuple(
                InterfaceMessage(reason, message(reason, request.language))
                for reason in request.clarification
            ),
            tuple(
                InterfaceMessage(detail, message(detail, request.language))
                for detail in request.details
            ),
        )


class DisabledResponseProvider:
    capabilities = ProviderCapabilities("disabled", "disabled", ())

    def render(
        self, request: ResponseInput, *, deadline: float, cancelled: Callable[[], bool]
    ) -> ProviderFailure:
        return stopped(request.language, deadline, cancelled) or ProviderFailure(
            "service_unavailable", request.language
        )


def response_provider(name: ProviderMode) -> ResponseProvider:
    if name == "deterministic":
        return DeterministicResponseProvider()
    if name == "disabled":
        return DisabledResponseProvider()
    raise ProviderConfigurationError("Unsupported export response provider")


def valid_codes(value: object, allowed: frozenset[str]) -> bool:
    return (
        isinstance(value, tuple)
        and len(value) <= len(allowed)
        and all(isinstance(code, str) and code in allowed for code in value)
    )


def valid_component(item: object) -> bool:
    return (
        isinstance(item, Component)
        and valid_codes(item.limitations, REASONS)
        and isinstance(item.required, tuple)
        and isinstance(item.missing, tuple)
        and len(item.missing) <= MAX_LOOKUPS + MAX_REFERENCES
        and all(
            isinstance(requirement, Requirement)
            and isinstance(requirement.locator, tuple)
            and len(requirement.locator) == 2
            and isinstance(requirement.locator[1], str)
            and len(requirement.locator[1]) <= 32
            for requirement in item.missing
        )
    )


def valid_decision(decision: EvidenceDecision, package: EvidencePackage) -> bool:
    if package.status == "service_unavailable":
        if decision.error_code not in ("SERVICE_UNAVAILABLE", "RETRIEVAL_UNAVAILABLE"):
            return False
    elif decision.error_code is not None:
        return False
    return (
        isinstance(package.original_question, str)
        and 1 <= len(package.original_question) <= 2000
        and package.response_language in LANGUAGES
        and package.status in get_args(Status)
        and package.decision_strategy == DECISION_VERSION
        and package.retrieval_strategy == STRATEGY_VERSION
        and package.generation_processing == "review_required"
        and package.generator_token_count is None
        and isinstance(package.scope, ScopeAssessment)
        and package.scope.state in get_args(Scope)
        and (
            package.scope.requested is None
            or isinstance(package.scope.requested, str)
            and re.fullmatch("[A-Z]{2}", package.scope.requested) is not None
        )
        and isinstance(package.components, tuple)
        and len(package.components) <= MAX_PARTS
        and all(valid_component(item) for item in package.components)
        and isinstance(package.unresolved, tuple)
        and len(package.unresolved) <= MAX_PARTS * MAX_REFERENCES
        and all(
            isinstance(item, UnresolvedReference)
            and isinstance(item.reference, Reference)
            for item in package.unresolved
        )
        and decision.retrieval_mode in get_args(Mode)
        and valid_codes(decision.retrieval_issues, frozenset(get_args(Issue)))
        and valid_codes(package.limitations, REASONS)
        and valid_codes(decision.clarification, CLARIFICATION_CODES)
        and (package.status != "clarification_required" or bool(decision.clarification))
    )


def upstream_failure(decision: EvidenceDecision) -> FailureKind | None:
    limits = decision.limitations
    issues = decision.retrieval_issues
    if "CANCELLED" in limits or "cancelled" in issues:
        return "cancelled"
    if "SOURCE_RIGHTS_UNAVAILABLE" in limits or "rights_unavailable" in issues:
        return "permission"
    if "EVIDENCE_INTEGRITY_FAILURE" in limits:
        return "evidence_integrity"
    if "QUERY_TOO_LONG" in limits:
        return "query_too_long"
    if decision.error_code == "RETRIEVAL_UNAVAILABLE":
        if "deadline" in issues or "RESOURCE_LIMIT" in limits:
            return "retrieval_deadline"
        return "retrieval_unavailable"
    if decision.error_code == "SERVICE_UNAVAILABLE":
        return "service_unavailable"
    if "RETRIEVAL_UNAVAILABLE" in limits:
        return "retrieval_unavailable"
    return None


def detail_codes(package: EvidencePackage) -> tuple[DetailCode, ...]:
    details: list[DetailCode] = []
    for reason in package.limitations:
        if (
            reason == "DEPENDENCY_UNAVAILABLE"
            and any(
                ANNEX_LOCATOR.fullmatch(item.locator[1])
                for component in package.components
                for item in component.missing
            )
            or reason == "PROVISION_UNAVAILABLE"
            and any(
                item.reason == reason and item.reference.kind == "annex"
                for item in package.unresolved
            )
        ):
            details.append("ANNEX_UNAVAILABLE")
        elif reason == "RESOURCE_LIMIT" and any(
            component.required and reason in component.limitations
            for component in package.components
        ):
            details.append("EVIDENCE_GROUP_INCOMPLETE")
        elif reason in DETAIL_CODES:
            details.append(cast(DetailCode, reason))
    return tuple(dict.fromkeys(details))[:8]


def respond_to_evidence(
    decision: EvidenceDecision,
    provider: ResponseProvider,
    *,
    request_id: UUID,
    deadline: float,
    cancelled: Callable[[], bool] = not_cancelled,
) -> ResponseResult:
    """Use an existing absolute request deadline and project a metadata-only decision."""
    package = decision.package if isinstance(decision, EvidenceDecision) else None
    language = (
        package.response_language
        if isinstance(package, EvidencePackage)
        and package.response_language in LANGUAGES
        else "en"
    )
    if type(deadline) not in (float, int) or not float("-inf") < deadline < float(
        "inf"
    ):
        return ProviderFailure("invalid_decision", language)
    if terminal := stopped(language, deadline, cancelled):
        return terminal
    if (
        not isinstance(request_id, UUID)
        or request_id.int == 0
        or not isinstance(package, EvidencePackage)
        or not valid_decision(decision, package)
    ):
        return ProviderFailure("invalid_decision", language)
    if terminal := stopped(language, deadline, cancelled):
        return terminal
    if failure := upstream_failure(decision):
        return ProviderFailure(failure, language)
    status = package.status
    if status in ("answered", "partial"):
        return ProviderFailure("generation_unavailable", language)
    if status == "service_unavailable":
        return ProviderFailure("invalid_decision", language)

    result = provider.render(
        ResponseInput(
            request_id,
            status,
            language,
            package.scope.requested
            or ("EU" if package.scope.state == "eu_level" else None),
            decision.retrieval_mode,
            tuple(
                dict.fromkeys(
                    cast(tuple[ClarificationCode, ...], decision.clarification)
                )
            )[:3]
            if status == "clarification_required"
            else (),
            detail_codes(package),
        ),
        deadline=deadline,
        cancelled=cancelled,
    )
    return stopped(language, deadline, cancelled) or result
