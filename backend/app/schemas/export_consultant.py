"""Strict, bounded inputs for the protected Export Consultant query."""

from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field, field_validator
from pydantic.json_schema import SkipJsonSchema

from app.modules.export_evidence import EvidenceRequest
from app.modules.export_query import ExportQuery, plan_query
from app.modules.knowledge_embeddings import Language
from app.schemas.export_response import ErrorCode, ResponseModel
from app.schemas.product import Identifier, Revision, StrictModel, canonical_id

# ISO 3166-1 officially assigned alpha-2 codes. EU is the separate pilot scope.
JURISDICTIONS = frozenset(
    [
        "AD",
        "AE",
        "AF",
        "AG",
        "AI",
        "AL",
        "AM",
        "AO",
        "AQ",
        "AR",
        "AS",
        "AT",
        "AU",
        "AW",
        "AX",
        "AZ",
        "BA",
        "BB",
        "BD",
        "BE",
        "BF",
        "BG",
        "BH",
        "BI",
        "BJ",
        "BL",
        "BM",
        "BN",
        "BO",
        "BQ",
        "BR",
        "BS",
        "BT",
        "BV",
        "BW",
        "BY",
        "BZ",
        "CA",
        "CC",
        "CD",
        "CF",
        "CG",
        "CH",
        "CI",
        "CK",
        "CL",
        "CM",
        "CN",
        "CO",
        "CR",
        "CU",
        "CV",
        "CW",
        "CX",
        "CY",
        "CZ",
        "DE",
        "DJ",
        "DK",
        "DM",
        "DO",
        "DZ",
        "EC",
        "EE",
        "EG",
        "EH",
        "ER",
        "ES",
        "ET",
        "EU",
        "FI",
        "FJ",
        "FK",
        "FM",
        "FO",
        "FR",
        "GA",
        "GB",
        "GD",
        "GE",
        "GF",
        "GG",
        "GH",
        "GI",
        "GL",
        "GM",
        "GN",
        "GP",
        "GQ",
        "GR",
        "GS",
        "GT",
        "GU",
        "GW",
        "GY",
        "HK",
        "HM",
        "HN",
        "HR",
        "HT",
        "HU",
        "ID",
        "IE",
        "IL",
        "IM",
        "IN",
        "IO",
        "IQ",
        "IR",
        "IS",
        "IT",
        "JE",
        "JM",
        "JO",
        "JP",
        "KE",
        "KG",
        "KH",
        "KI",
        "KM",
        "KN",
        "KP",
        "KR",
        "KW",
        "KY",
        "KZ",
        "LA",
        "LB",
        "LC",
        "LI",
        "LK",
        "LR",
        "LS",
        "LT",
        "LU",
        "LV",
        "LY",
        "MA",
        "MC",
        "MD",
        "ME",
        "MF",
        "MG",
        "MH",
        "MK",
        "ML",
        "MM",
        "MN",
        "MO",
        "MP",
        "MQ",
        "MR",
        "MS",
        "MT",
        "MU",
        "MV",
        "MW",
        "MX",
        "MY",
        "MZ",
        "NA",
        "NC",
        "NE",
        "NF",
        "NG",
        "NI",
        "NL",
        "NO",
        "NP",
        "NR",
        "NU",
        "NZ",
        "OM",
        "PA",
        "PE",
        "PF",
        "PG",
        "PH",
        "PK",
        "PL",
        "PM",
        "PN",
        "PR",
        "PS",
        "PT",
        "PW",
        "PY",
        "QA",
        "RE",
        "RO",
        "RS",
        "RU",
        "RW",
        "SA",
        "SB",
        "SC",
        "SD",
        "SE",
        "SG",
        "SH",
        "SI",
        "SJ",
        "SK",
        "SL",
        "SM",
        "SN",
        "SO",
        "SR",
        "SS",
        "ST",
        "SV",
        "SX",
        "SY",
        "SZ",
        "TC",
        "TD",
        "TF",
        "TG",
        "TH",
        "TJ",
        "TK",
        "TL",
        "TM",
        "TN",
        "TO",
        "TR",
        "TT",
        "TV",
        "TW",
        "TZ",
        "UA",
        "UG",
        "UM",
        "US",
        "UY",
        "UZ",
        "VA",
        "VC",
        "VE",
        "VG",
        "VI",
        "VN",
        "VU",
        "WF",
        "WS",
        "YE",
        "YT",
        "ZA",
        "ZM",
        "ZW",
    ]
)


class ProductContextRequest(StrictModel):
    product_id: Identifier
    expected_revision: Revision

    @field_validator("product_id")
    @classmethod
    def validate_id(cls, value: str) -> str:
        canonical_id(value)
        return value


class ConsultantQuery(EvidenceRequest):
    response_language: Language | SkipJsonSchema[None] = None
    target_jurisdiction: (
        Annotated[str, Field(pattern=r"^[A-Z]{2}$")] | SkipJsonSchema[None]
    ) = None
    product_context: ProductContextRequest | SkipJsonSchema[None] = None
    history_save_id: Identifier | SkipJsonSchema[None] = None

    @field_validator(
        "response_language",
        "target_jurisdiction",
        "product_context",
        "history_save_id",
        mode="before",
    )
    @classmethod
    def reject_explicit_null(cls, value):
        if value is None:
            raise ValueError("Omit fields that do not apply.")
        return value

    @field_validator("target_jurisdiction")
    @classmethod
    def known_jurisdiction(cls, value: str) -> str:
        if value not in JURISDICTIONS:
            raise ValueError("Unknown jurisdiction.")
        return value

    @field_validator("history_save_id")
    @classmethod
    def valid_history_save_id(cls, value: str) -> str:
        canonical_id(value, version=4)
        return value

    @field_validator("question")
    @classmethod
    def valid_question(cls, value: str) -> str:
        plan_query(ExportQuery(question=value))
        return value

    def evidence_request(self) -> EvidenceRequest:
        return EvidenceRequest(
            question=self.question,
            response_language=self.response_language,
            target_jurisdiction=self.target_jurisdiction,
        )


class ConsultantProblem(ResponseModel):
    code: (
        ErrorCode
        | Literal[
            "AUTH_REQUIRED",
            "FORBIDDEN",
            "RESOURCE_NOT_FOUND",
            "METHOD_NOT_ALLOWED",
            "PROFILE_REQUIRED",
            "ONBOARDING_REQUIRED",
            "PRODUCT_VERSION_CONFLICT",
            "PAYLOAD_TOO_LARGE",
            "UNSUPPORTED_MEDIA_TYPE",
            "VALIDATION_ERROR",
            "RATE_LIMITED",
        ]
    )
    message: Annotated[str, Field(min_length=1, max_length=240)]
    request_id: UUID


class ConsultantError(ResponseModel):
    error: ConsultantProblem
