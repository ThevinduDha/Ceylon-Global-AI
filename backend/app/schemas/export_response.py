"""Wire types for the predefined branch of the Export Consultant contract."""

from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.modules.export_retrieval import STRATEGY_VERSION, Mode
from app.modules.knowledge_embeddings import Language
from app.schemas.product import Revision

PredefinedStatus = Literal[
    "clarification_required", "insufficient_evidence", "out_of_scope"
]
MessageCode = Literal["CLARIFICATION_REQUIRED", "INSUFFICIENT_EVIDENCE", "OUT_OF_SCOPE"]
ClarificationCode = Literal[
    "TARGET_JURISDICTION_REQUIRED",
    "CONFIRM_TARGET_JURISDICTION",
    "PRODUCT_MATERIAL_REQUIRED",
    "PRODUCT_USE_REQUIRED",
    "SALES_CONTEXT_REQUIRED",
    "PRODUCT_FACTS_CONFLICT",
    "PRODUCT_CATEGORY_REQUIRED",
    "REGULATION_REFERENCE_REQUIRED",
]
LimitationCode = Literal[
    "COVERAGE_GAP",
    "APPLICABILITY_UNCERTAIN",
    "SEMANTIC_UNAVAILABLE",
    "LEXICAL_UNAVAILABLE",
]
ErrorCode = Literal[
    "SERVICE_UNAVAILABLE",
    "RETRIEVAL_UNAVAILABLE",
    "GENERATION_UNAVAILABLE",
    "QUERY_TOO_LONG",
]
Jurisdiction = Annotated[str, Field(pattern=r"^[A-Z]{2}$", min_length=2, max_length=2)]

MESSAGE_CODES: dict[PredefinedStatus, MessageCode] = {
    "clarification_required": "CLARIFICATION_REQUIRED",
    "insufficient_evidence": "INSUFFICIENT_EVIDENCE",
    "out_of_scope": "OUT_OF_SCOPE",
}


class ResponseModel(BaseModel):
    model_config = ConfigDict(
        strict=True, extra="forbid", frozen=True, hide_input_in_errors=True
    )


class ResponseRetrieval(ResponseModel):
    mode: Mode
    policy_version: Literal["export-retrieval-v2"] = STRATEGY_VERSION


class VerifiedProductContext(ResponseModel):
    product_id: UUID
    revision: Revision


class PredefinedResponse(ResponseModel):
    request_id: UUID
    status: PredefinedStatus
    mode: Literal["predefined"] = "predefined"
    language: Language
    target_jurisdiction: Jurisdiction | None
    product_context: VerifiedProductContext | None = None
    retrieval: ResponseRetrieval
    message_code: MessageCode
    claims: tuple[()] = ()
    next_steps: tuple[()] = ()
    citations: tuple[()] = ()
    limitations: Annotated[tuple[LimitationCode, ...], Field(max_length=8)] = ()
    clarification: Annotated[tuple[ClarificationCode, ...], Field(max_length=3)] = ()
    model: None = None

    @model_validator(mode="after")
    def consistent_status(self) -> "PredefinedResponse":
        if (
            self.message_code != MESSAGE_CODES[self.status]
            or bool(self.clarification) != (self.status == "clarification_required")
            or len(set(self.clarification)) != len(self.clarification)
            or len(set(self.limitations)) != len(self.limitations)
        ):
            raise ValueError("Inconsistent predefined response")
        return self


class ResponseProblem(ResponseModel):
    code: ErrorCode
    message: Annotated[str, Field(min_length=1, max_length=240)]
    request_id: UUID


class Article1Citation(ResponseModel):
    id: Literal["E1"] = "E1"
    title: str
    edition: Literal["02011R1007-20180215"] = "02011R1007-20180215"
    provision: Literal["Article 1"] = "Article 1"
    url: Literal["https://eur-lex.europa.eu/eli/reg/2011/1007/2018-02-15/eng"]
    attribution: Literal["European Union"] = "European Union"
    license_url: Literal["https://creativecommons.org/licenses/by/4.0/"] = (
        "https://creativecommons.org/licenses/by/4.0/"
    )


class Article1Claim(ResponseModel):
    text: Annotated[str, Field(min_length=1, max_length=480)]
    citation_ids: tuple[Literal["E1"]] = ("E1",)


class Article1Response(ResponseModel):
    request_id: UUID
    mode: Literal["local_generation", "hosted_generation"] = "local_generation"
    status: Literal["answered"] = "answered"
    language: Language
    target_jurisdiction: Literal["EU"] = "EU"
    product_context: None = None
    retrieval: ResponseRetrieval
    claims: tuple[Article1Claim]
    citations: tuple[Article1Citation]
    model: Literal["Qwen3.5-2B-Q4_K_M", "gemini-3.5-flash-lite"] = "Qwen3.5-2B-Q4_K_M"

    @model_validator(mode="after")
    def provider_identity(self):
        if (self.mode == "hosted_generation") != (
            self.model == "gemini-3.5-flash-lite"
        ):
            raise ValueError("Generation mode and model must agree.")
        return self


class ResponseErrorEnvelope(ResponseModel):
    error: ResponseProblem
