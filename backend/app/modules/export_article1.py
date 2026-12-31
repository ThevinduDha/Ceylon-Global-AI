"""Owner-approved local informational scope for one verified Article 1 parent."""

import json
from uuid import UUID, uuid4

from app.modules.evidence_etl import sha
from app.modules.export_delivery import CitationDraft, check_identity
from app.modules.export_evidence import EvidenceDecision, SelectedEvidence
from app.modules.export_generation import (
    DRAFT_VERSION,
    PROMPT_VERSION,
    TRUSTED_INSTRUCTIONS,
    FixturePrompt,
    GenerationDraft,
    GenerationRejected,
    StructuredDraftProvider,
    _parse_draft,
)
from app.modules.export_references import ACT_KEYS
from app.modules.knowledge_embeddings import Language
from app.schemas.export_response import (
    Article1Citation,
    Article1Claim,
    Article1Response,
    ResponseRetrieval,
)

CHUNK = UUID("1dacdba1-3304-56bf-82c4-c1e67014f95e")
DIGEST = "3085bbdcd635a85fbfa6c36bd3919e2db1d91cc62fcd798c0a85477a15a262af"
EDITION = "02011R1007-20180215"
# Accepted clauses cover subject matter only. They were checked against the
# pinned provision for development. Native-language review remains separate.
CLAIMS: dict[Language, tuple[str, ...]] = {
    "en": (
        "Article 1 covers textile fibre names, fibre composition labelling, markings for non-textile parts of animal origin, and quantitative analysis of two- and three-fibre mixtures.",
        "The regulation covers textile fibre names and composition labels, marking non-textile animal-origin parts, and measuring fibre composition in two- or three-fibre mixtures.",
    ),
    "si": (
        "1 වගන්තිය රෙදිපිළි තන්තු නාම, තන්තු සංයුතිය ලේබල් කිරීම, සත්ත්ව සම්භවයක් ඇති රෙදිපිළි නොවන කොටස් සලකුණු කිරීම සහ තන්තු දෙකක හෝ තුනක මිශ්‍රණ ප්‍රමාණාත්මකව විශ්ලේෂණය කිරීම ආවරණය කරයි.",
        "මෙම වගන්තිය තන්තු නම් සහ සංයුති ලේබල්, සත්ත්ව සම්භවයක් ඇති රෙදිපිළි නොවන කොටස් සලකුණු කිරීම සහ තන්තු දෙකක් හෝ තුනක් මිශ්‍ර වූ විට ඒවායේ සංයුතිය මැනීම ගැනයි.",
    ),
    "ta": (
        "பிரிவு 1 ஜவுளி நார்களின் பெயர்கள், நார் கலவை லேபிள்கள், விலங்கு மூலமான ஜவுளி அல்லாத பாகங்களைக் குறித்தல், இரு அல்லது மூன்று நார்கள் கொண்ட கலவைகளின் அளவியல் பகுப்பாய்வு ஆகியவற்றை உள்ளடக்குகிறது.",
        "இந்தப் பிரிவு ஜவுளி நார்களின் பெயர் மற்றும் கலவை லேபிள்கள், விலங்கு மூலமான ஜவுளி அல்லாத பாகங்களைக் குறித்தல், இரு அல்லது மூன்று நார்களின் கலவை விகிதத்தை அளவிடுதல் ஆகியவற்றைப் பற்றியது.",
    ),
}


def approved_parent(decision: EvidenceDecision) -> SelectedEvidence | None:
    package = decision.package
    if (
        decision.retrieval_mode != "lexical"
        or package.status != "answered"
        or package.scope.state != "eu_level"
        or package.scope.requested not in {None, "EU"}
        or set(package.scope.mentioned) - {"EU"}
        or package.unresolved
        or package.confirmed_context
        or len(package.components) != 1
        or len(package.selected) != 1
    ):
        return None
    (part,) = package.components
    (source,) = package.selected
    if (
        part.applicability != "general"
        or part.topic != "act_subject"
        or part.state != "answered"
        or part.missing
        or part.required != part.available
        or len(part.required) != 1
        or part.required[0].locator != (ACT_KEYS["32011R1007"], "Article 1")
        or part.required[0].role != "primary"
        or part.evidence_ids != (source.id,)
        or source.roles != ((part.number, "primary"),)
        or (
            source.official_id,
            source.edition,
            source.locator,
            source.chunk_id,
            source.content_sha256,
            source.permission_revision,
        )
        != ("32011R1007", EDITION, "Article 1", CHUNK, DIGEST, "step-7.1")
    ):
        return None
    return source


async def generate(
    provider: StructuredDraftProvider,
    decision: EvidenceDecision,
    source: SelectedEvidence,
    text: str,
    request_id: UUID,
    deadline: float,
) -> Article1Response:
    if sha(text.encode()) != DIGEST:
        raise GenerationRejected("context")
    citation = CitationDraft(
        citation_id=source.id,
        evidence_id=source.id,
        source=source.source,
        official_id=source.official_id,
        document_id=source.document_id,
        version_id=source.version_id,
        chunk_id=source.chunk_id,
        edition=source.edition,
        locator=source.locator,
        content_sha256=source.content_sha256,
        edition_url=source.edition_url,
    )
    check_identity(citation, source)
    language = decision.package.response_language
    uid = request_id.hex
    evidence_id = uuid4().hex
    component = decision.package.components[0].number
    form = "article-1-subject"
    schema = GenerationDraft.model_json_schema()
    schema["properties"].update(
        request_id={"const": uid},
        language={"const": language},
        status={"const": "answered"},
    )
    schema["properties"]["claims"].update(minItems=1, maxItems=1)
    schema["properties"]["limitations"].update(maxItems=0)
    schema["$defs"]["GenerationClaim"]["properties"].update(
        component={"const": component},
        form={"const": form},
        text={"enum": list(CLAIMS[language])},
    )
    schema["$defs"]["GenerationClaim"]["properties"]["support"].update(maxItems=1)
    schema["$defs"]["EvidenceLink"]["properties"].update(
        evidence_id={"const": evidence_id},
        role={"const": "primary"},
    )
    compact_choices = ()
    if language in {"si", "ta"}:
        # Compact drafts let the worker emit either reviewed wording within the token budget.
        compact_choices = tuple(
            json.dumps(
                {
                    "version": DRAFT_VERSION,
                    "request_id": uid,
                    "language": language,
                    "status": "answered",
                    "claims": [
                        {
                            "component": component,
                            "form": form,
                            "text": wording,
                            "support": [
                                {"evidence_id": evidence_id, "role": "primary"}
                            ],
                        }
                    ],
                    "limitations": [],
                },
                ensure_ascii=False,
                separators=(",", ":"),
            )
            for wording in CLAIMS[language]
        )
    data = {
        "request_id": uid,
        "language": language,
        "component": component,
        "question": "Summarize the subject matter of Article 1 only.",
        "evidence": [
            {
                "id": evidence_id,
                "act": "32011R1007",
                "edition": EDITION,
                "provision": "Article 1",
                "text": text,
            }
        ],
    }
    raw = await provider.draft(
        FixturePrompt(
            PROMPT_VERSION,
            TRUSTED_INSTRUCTIONS
            + " Select the supported Article 1 summary in the requested language from the schema.",
            json.dumps(data, ensure_ascii=False),
            256,
        ),
        deadline=deadline,
        schema=schema,
        compact_choices=compact_choices,
    )
    result = _parse_draft(raw)
    if (
        result.version,
        result.request_id,
        result.language,
        result.status,
        len(result.claims),
        result.limitations,
    ) != (
        DRAFT_VERSION,
        uid,
        language,
        "answered",
        1,
        (),
    ):
        raise GenerationRejected("binding")
    (claim,) = result.claims
    if (
        claim.component != component
        or claim.form != form
        or claim.text not in CLAIMS[language]
        or tuple((link.evidence_id, link.role) for link in claim.support)
        != ((evidence_id, "primary"),)
    ):
        raise GenerationRejected("support")
    return Article1Response(
        mode=getattr(provider, "response_mode", "local_generation"),
        model=getattr(provider, "model_name", "Qwen3.5-2B-Q4_K_M"),
        request_id=request_id,
        language=language,
        retrieval=ResponseRetrieval(mode="lexical"),
        claims=(Article1Claim(text=claim.text),),
        citations=(Article1Citation(title=source.title, url=source.edition_url),),
    )
