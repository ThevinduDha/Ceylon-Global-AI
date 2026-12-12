"""Request-bound citation integrity and the default-deny delivery boundary."""

import re
from typing import Annotated, Literal, NoReturn
from uuid import UUID, uuid5

from pydantic import Field, ValidationError

from app.modules.embedding_store import PINS
from app.modules.export_evidence import (
    MAX_PARENTS,
    MAX_PARTS,
    EvidenceDecision,
    SelectedEvidence,
)
from app.modules.export_evidence_store import SECTION
from app.modules.export_references import ACT_KEYS
from app.modules.export_response import RenderedResponse
from app.modules.knowledge_catalog import CANDIDATES, LICENSE
from app.schemas.export_response import PredefinedResponse, ResponseModel

EvidenceId = Annotated[str, Field(pattern=r"^E[1-5]$")]
ComponentId = Annotated[int, Field(ge=1, le=MAX_PARTS)]
Rejection = Literal[
    "invalid_predefined",
    "invalid_claim",
    "invalid_citation",
    "foreign_request",
    "unapproved_destination",
    "missing_provenance",
    "delivery_not_cleared",
]


class DeliveryRejected(ValueError):
    def __init__(self, reason: Rejection):
        self.reason = reason
        super().__init__(reason)


class CitationDraft(ResponseModel):
    """Internal identity assertions only. The fields are never returned on the wire."""

    citation_id: EvidenceId
    evidence_id: EvidenceId
    source: Annotated[str, Field(min_length=1, max_length=80, repr=False)]
    official_id: Annotated[str, Field(min_length=1, max_length=80, repr=False)]
    document_id: UUID = Field(repr=False)
    version_id: UUID = Field(repr=False)
    chunk_id: UUID = Field(repr=False)
    edition: Annotated[str, Field(min_length=1, max_length=80, repr=False)]
    locator: Annotated[str, Field(min_length=1, max_length=32, repr=False)]
    content_sha256: Annotated[str, Field(pattern=r"^[0-9a-f]{64}$", repr=False)]
    edition_url: Annotated[str, Field(min_length=1, max_length=512, repr=False)]


class ClaimDraft(ResponseModel):
    component: ComponentId
    text: Annotated[str, Field(min_length=1, max_length=480, repr=False)]
    citation_ids: Annotated[
        tuple[EvidenceId, ...], Field(min_length=1, max_length=MAX_PARENTS)
    ]


class SubstantiveDraft(ResponseModel):
    request_id: UUID
    status: Literal["answered", "partial"]
    claims: Annotated[tuple[ClaimDraft, ...], Field(min_length=1, max_length=6)]
    citations: Annotated[
        tuple[CitationDraft, ...], Field(min_length=1, max_length=MAX_PARENTS)
    ]


def validate_predefined(
    rendered: RenderedResponse, decision: EvidenceDecision, request_id: UUID
) -> PredefinedResponse:
    """Check an output independently of the selected response provider."""
    if not isinstance(rendered, RenderedResponse) or not isinstance(
        rendered.payload, PredefinedResponse
    ):
        raise DeliveryRejected("invalid_predefined")
    try:
        payload = PredefinedResponse.model_validate(
            rendered.payload.model_dump(warnings=False)
        )
    except ValidationError:
        raise DeliveryRejected("invalid_predefined") from None
    package = decision.package
    jurisdiction = package.scope.requested or (
        "EU" if package.scope.state == "eu_level" else None
    )
    if (
        payload.request_id != request_id
        or payload.status != package.status
        or payload.language != package.response_language
        or payload.target_jurisdiction != jurisdiction
        or payload.product_context is not None
        or payload.retrieval.mode != decision.retrieval_mode
        or payload.retrieval.policy_version != package.retrieval_strategy
        or payload.clarification
        != (
            tuple(dict.fromkeys(decision.clarification))[:3]
            if package.status == "clarification_required"
            else ()
        )
    ):
        raise DeliveryRejected("invalid_predefined")
    return payload


def check_identity(cite: CitationDraft, selected: SelectedEvidence) -> None:
    # The catalogue and Step 10.3's verified parents are server-owned. A
    # request-local ID alone never confers provenance or delivery authority.
    entry = next(
        (
            item
            for item in CANDIDATES.values()
            if item.official_id == selected.official_id
        ),
        None,
    )
    section = SECTION.fullmatch(selected.section)
    if (
        entry is None
        or (
            selected.source,
            selected.edition,
            selected.version_id,
            selected.permission_revision,
            selected.edition_date,
            selected.language,
            selected.jurisdiction,
            selected.issuing_authority,
            selected.title,
            selected.license_url,
        )
        != (
            entry.source,
            entry.edition,
            PINS[entry.key].version_id,
            entry.permission_revision,
            entry.consolidated_on.isoformat(),
            entry.language,
            entry.jurisdiction,
            entry.authority,
            entry.title,
            LICENSE,
        )
        or not all(
            value.int
            for value in (selected.document_id, selected.version_id, selected.chunk_id)
        )
        or uuid5(selected.document_id, PINS[entry.key].document_sha256)
        != selected.version_id
        or section is None
        or section[1] != selected.locator
        or not selected.attribution.strip()
        or not selected.roles
    ):
        raise DeliveryRejected("missing_provenance")
    if (
        selected.edition_url != entry.edition_url
        or cite.edition_url != entry.edition_url
    ):
        raise DeliveryRejected("unapproved_destination")
    expected = (
        selected.id,
        selected.id,
        selected.source,
        selected.official_id,
        selected.document_id,
        selected.version_id,
        selected.chunk_id,
        selected.edition,
        selected.locator,
        selected.content_sha256,
    )
    actual = (
        cite.citation_id,
        cite.evidence_id,
        cite.source,
        cite.official_id,
        cite.document_id,
        cite.version_id,
        cite.chunk_id,
        cite.edition,
        cite.locator,
        cite.content_sha256,
    )
    if actual != expected or not re.fullmatch("[0-9a-f]{64}", selected.content_sha256):
        raise DeliveryRejected("invalid_citation")


def check_substantive_delivery(
    draft: SubstantiveDraft, decision: EvidenceDecision, request_id: UUID
) -> NoReturn:
    """Verify integrity before rejecting all uncleared substantive drafts.

    Exact reference provenance stays in the decision. This boundary never
    creates retrieval ranks, canonical public citations, or an entailment verdict.
    """
    try:
        draft = SubstantiveDraft.model_validate(draft.model_dump(warnings=False))
    except (AttributeError, ValidationError):
        raise DeliveryRejected("invalid_claim") from None
    if draft.request_id != request_id:
        raise DeliveryRejected("foreign_request")
    package = decision.package
    if (
        draft.status != package.status
        or package.scope.state != "eu_level"
        or package.scope.requested not in {None, "EU"}
        or set(package.scope.mentioned) - {"EU"}
    ):
        raise DeliveryRejected("invalid_claim")

    evidence = {item.id: item for item in package.selected}
    citations = {item.citation_id: item for item in draft.citations}
    if len(evidence) != len(package.selected) or len(citations) != len(draft.citations):
        raise DeliveryRejected("invalid_citation")
    for cite in citations.values():
        selected = evidence.get(cite.evidence_id)
        if selected is None:
            raise DeliveryRejected("invalid_citation")
        check_identity(cite, selected)
    components = {
        part.number: part for part in package.components if part.state == "answered"
    }
    used = set()
    for claim in draft.claims:
        ids = set(claim.citation_ids)
        component = components.get(claim.component)
        if (
            component is None
            or not claim.text.strip()
            or len(ids) != len(claim.citation_ids)
            or not ids <= citations.keys()
            or component.applicability not in {"general", "confirmed_pilot_context"}
            or (
                component.applicability == "confirmed_pilot_context"
                and not package.confirmed_context
            )
            or component.missing
            or not component.required
            or set(component.required) != set(component.available)
        ):
            raise DeliveryRejected("invalid_claim")
        for citation_id in ids:
            selected = evidence[citations[citation_id].evidence_id]
            if selected.id not in component.evidence_ids or not any(
                requirement.locator
                == (ACT_KEYS[selected.official_id], selected.locator)
                and (component.number, requirement.role) in selected.roles
                for requirement in component.required
            ):
                raise DeliveryRejected("invalid_claim")
        used.update(ids)
    if used != citations.keys():
        raise DeliveryRejected("invalid_citation")

    # Both pinned editions still lack approval for substantive delivery and
    # citation metadata. There is deliberately no positive grant branch here.
    raise DeliveryRejected("delivery_not_cleared")
