"""Conservative evidence decisions between export retrieval and generation."""

import re
import unicodedata
from collections.abc import Callable
from dataclasses import dataclass, replace
from math import isfinite
from threading import Lock
from time import perf_counter
from typing import Annotated, Literal
from uuid import UUID

import psycopg
from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.modules.evidence_etl import sha
from app.modules.export_evidence_store import EvidenceIndex, EvidenceIntegrity, Locator
from app.modules.export_query import ExportQuery, plan_query
from app.modules.export_references import (
    ACT_KEYS,
    MAX_REFERENCES,
    Reference,
    ReferenceLimit,
    parse_references,
)
from app.modules.export_retrieval import (
    CHANNEL_LIMIT,
    RETRIEVAL_SECONDS,
    STRATEGY_VERSION,
    Candidate,
    ExportRetriever,
    Identity,
    Issue,
    Mode,
    Parent,
    RetrievalCancelled,
    RetrievalDeadline,
    RetrievalResult,
    Timings,
    _verified_hit,
    not_cancelled,
    remaining,
)
from app.modules.ingestion import IngestionError
from app.modules.knowledge_catalog import CANDIDATES, LICENSE
from app.modules.knowledge_embeddings import Language

DECISION_VERSION = "export-evidence-v1"
MAX_PARENTS = 5
MAX_CHARACTERS = 6000
MAX_GENERATOR_TOKENS = 1800  # enforced with the chosen tokenizer before generation
MAX_LOOKUPS = 12
MAX_SUPPORT = 4
MAX_DEPTH = 2
MAX_PARTS = 4
DECISION_SECONDS = 2
END_TO_END_SECONDS = 30

Status = Literal[
    "answered",
    "partial",
    "clarification_required",
    "insufficient_evidence",
    "out_of_scope",
    "service_unavailable",
]
Reason = Literal[
    "TARGET_JURISDICTION_REQUIRED",
    "CONFIRM_TARGET_JURISDICTION",
    "PRODUCT_CATEGORY_REQUIRED",
    "PRODUCT_MATERIAL_REQUIRED",
    "PRODUCT_USE_REQUIRED",
    "SALES_CONTEXT_REQUIRED",
    "PRODUCT_FACTS_CONFLICT",
    "REGULATION_REFERENCE_REQUIRED",
    "REFERENCE_FORMAT_UNSUPPORTED",
    "DOCUMENT_OUTSIDE_CORPUS",
    "EDITION_UNAVAILABLE",
    "PROVISION_UNAVAILABLE",
    "DEPENDENCY_UNAVAILABLE",
    "UNSUPPORTED_JURISDICTION",
    "UNSUPPORTED_TOPIC",
    "COVERAGE_GAP",
    "APPLICABILITY_UNCERTAIN",
    "STORED_EDITION_ONLY",
    "SEMANTIC_UNAVAILABLE",
    "LEXICAL_UNAVAILABLE",
    "SOURCE_RIGHTS_UNAVAILABLE",
    "EVIDENCE_INTEGRITY_FAILURE",
    "RESOURCE_LIMIT",
    "QUERY_TOO_LONG",
    "CANCELLED",
    "RETRIEVAL_UNAVAILABLE",
]
Scope = Literal["eu_level", "unspecified", "conflicting", "multiple", "unsupported"]
Topic = Literal[
    "act_subject",
    "textile_composition",
    "animal_parts_labelling",
    "wool_names",
    "product_safety_processes",
    "unreviewed",
]
Role = Literal["primary", "definition", "scope", "exception", "cross_reference"]
Applicability = Literal[
    "general",
    "confirmed_pilot_context",
    "missing_facts",
    "conflicting_facts",
    "outside_pilot",
]
TEXTILES = "eu-textiles"
SAFETY = "eu-product-safety"


class ConfirmedProduct(BaseModel):
    """Only for an internal caller after owner and revision validation."""

    model_config = ConfigDict(
        strict=True, extra="forbid", frozen=True, hide_input_in_errors=True
    )
    product_id: UUID = Field(repr=False)
    revision: Annotated[int, Field(ge=1, le=2_147_483_647)]
    category: Literal["textile", "other"] | None = None
    contains_non_textile_animal_parts: bool | None = None
    intended_use: Literal["consumer", "specialized"] | None = None
    sales_context: Literal["eu_consumer_market", "other"] | None = None
    production_context: Literal["ordinary_sale", "scope_exception"] | None = None
    facts_conflict: bool = False

    @field_validator("product_id")
    @classmethod
    def nonzero_id(cls, value: UUID) -> UUID:
        if not value.int:
            raise ValueError("A confirmed product identifier is required.")
        return value


class EvidenceRequest(BaseModel):
    model_config = ConfigDict(
        strict=True, extra="forbid", frozen=True, hide_input_in_errors=True
    )
    question: Annotated[str, Field(min_length=1, max_length=2000, repr=False)]
    response_language: Language | None = None
    target_jurisdiction: Annotated[str, Field(pattern=r"^[A-Z]{2}$")] | None = None


@dataclass(frozen=True)
class ScopeAssessment:
    state: Scope
    requested: str | None
    mentioned: tuple[str, ...]


@dataclass(frozen=True)
class ResolvedReference:
    reference: Reference
    official_id: str
    edition: str
    version_id: UUID
    document_id: UUID
    parent_ids: tuple[UUID, ...]


@dataclass(frozen=True)
class UnresolvedReference:
    reference: Reference
    reason: Reason


@dataclass(frozen=True)
class Requirement:
    locator: Locator
    role: Role = "primary"


@dataclass(frozen=True)
class Component:
    number: int
    topic: Topic
    question_span: tuple[int, int] = (0, 0)
    applicability: Applicability = "general"
    state: Status = "insufficient_evidence"
    required: tuple[Requirement, ...] = ()
    available: tuple[Requirement, ...] = ()
    missing: tuple[Requirement, ...] = ()
    clarification: tuple[Reason, ...] = ()
    limitations: tuple[Reason, ...] = ()
    evidence_ids: tuple[str, ...] = ()


@dataclass(frozen=True)
class Ranking:
    position: int
    semantic_rank: int | None
    cosine: float | None
    winning_segment: int | None
    semantic_fingerprint: str | None
    embedding_revision: str | None
    input_version: str | None
    embedding_permission_revision: str | None
    lexical_rank: int | None
    lexical_score: float | None
    fusion_score: float


@dataclass(frozen=True)
class SelectedEvidence:
    id: str
    official_id: str
    document_id: UUID
    version_id: UUID
    chunk_id: UUID
    edition: str
    edition_date: str
    locator: str
    section: str
    source: str
    title: str
    language: str
    jurisdiction: str
    edition_url: str
    issuing_authority: str
    attribution: str
    license_url: str
    permission_revision: str
    content_sha256: str
    roles: tuple[tuple[int, Role], ...]
    ranking: Ranking | None


@dataclass(frozen=True, repr=False)
class EvidencePackage:
    original_question: str
    response_language: Language
    status: Status
    scope: ScopeAssessment
    components: tuple[Component, ...]
    references: tuple[ResolvedReference, ...]
    unresolved: tuple[UnresolvedReference, ...]
    selected: tuple[SelectedEvidence, ...]
    confirmed_context: tuple[tuple[str, str | bool], ...]
    limitations: tuple[Reason, ...]
    decision_strategy: str = DECISION_VERSION
    retrieval_strategy: str = STRATEGY_VERSION
    generation_processing: Literal["review_required"] = "review_required"
    generator_token_count: None = None


@dataclass(frozen=True)
class DecisionTimings:
    snapshot_ms: float = 0.0
    reference_ms: float = 0.0
    applicability_ms: float = 0.0
    dependency_ms: float = 0.0
    selection_ms: float = 0.0
    sufficiency_ms: float = 0.0
    total_ms: float = 0.0
    pipeline_ms: float = 0.0


@dataclass(frozen=True, repr=False)
class EvidenceDecision:
    package: EvidencePackage
    clarification: tuple[Reason, ...]
    retrieval_mode: Mode
    retrieval_issues: tuple[Issue, ...]
    resource_limited: bool
    error_code: Literal["RETRIEVAL_UNAVAILABLE", "SERVICE_UNAVAILABLE"] | None
    timings: DecisionTimings

    @property
    def limitations(self) -> tuple[Reason, ...]:
        return self.package.limitations


EU = re.compile(r"\b(?:EU|European Union)\b|යුරෝපා සංගම|ஐரோப்பிய ஒன்றிய", re.IGNORECASE)
OTHER_DESTINATIONS = {
    "US": r"\bUS(?:A)?\b|(?i:\bUnited States\b)",
    "GB": r"\bUK\b|(?i:\b(?:United Kingdom|Great Britain)\b)",
    "AU": r"(?i:\bAustralia(?:n)?\b)",
    "LK": r"(?i:\bSri Lanka(?:n)?\b)|ශ්‍රී ලංකා|இலங்கை",
    "DE": r"(?i:\bGerman(?:y)?\b)",
    "FR": r"(?i:\b(?:France|French)\b)",
}
SRI_LANKAN_ORIGIN = re.compile(r"\bfrom Sri Lanka\b", re.IGNORECASE)
OUTSIDE_TOPIC = re.compile(
    r"\b(?:customs|tariffs?|duties|tax(?:es)?|shipping (?:quotes?|costs?)|"
    r"(?:market |sales )?demand forecast(?:ing)?|forecast (?:market |sales )?demand|price prediction|export licen[cs]e|"
    r"marketplace eligib\w*|weather|football scores?)\b",
    re.IGNORECASE,
)
TEXTILE_CONTEXT = re.compile(
    r"\btextile (?:fibre composition|labelling(?: regulation)?)\b", re.IGNORECASE
)
SAFETY_CONTEXT = re.compile(
    r"\bgeneral product safety(?: regulation)?\b", re.IGNORECASE
)


def assess_scope(
    text: str, requested: str | None, refs: tuple[Reference, ...]
) -> ScopeAssessment:
    mentioned = {
        country
        for country, pattern in OTHER_DESTINATIONS.items()
        if re.search(
            pattern, SRI_LANKAN_ORIGIN.sub(" ", text) if country == "LK" else text
        )
    }
    # An act can identify EU scope when the user supplies no other destination.
    if EU.search(text) or (
        requested is None
        and not mentioned
        and any(ref.document in ACT_KEYS for ref in refs)
    ):
        mentioned.add("EU")
    if len(mentioned) > 1:
        state = "multiple"
    elif requested and mentioned and requested not in mentioned:
        state = "conflicting"
    elif requested == "EU" or mentioned == {"EU"}:
        state = "eu_level"
    elif requested or mentioned:
        state = "unsupported"
    else:
        state = "unspecified"
    return ScopeAssessment(state, requested, tuple(sorted(mentioned)))


def resolve(index: EvidenceIndex, refs: tuple[Reference, ...], text: str):
    docs = tuple(
        dict.fromkeys(
            (ref.document, ref.edition) for ref in refs if ref.kind == "document"
        )
    )
    dates = tuple(dict.fromkeys(ref.edition for ref in refs if ref.kind == "edition"))
    contextual = tuple(
        doc
        for doc, marker in ((TEXTILES, TEXTILE_CONTEXT), (SAFETY, SAFETY_CONTEXT))
        if marker.search(text)
    )
    resolved = []
    unresolved = []
    for i, ref in enumerate(refs):
        code = None
        doc, edition = ref.document, ref.edition
        if ref.kind == "edition":
            if len(docs) == 1:
                doc = docs[0][0]
            else:
                code = "REGULATION_REFERENCE_REQUIRED"
        if ref.kind in {"article", "annex"}:
            following = refs[i + 1] if i + 1 < len(refs) else None
            if len(docs) == 1:
                doc, edition = docs[0]
            elif (
                following
                and following.kind == "document"
                and re.fullmatch(
                    r"\s+(?:of|under|in)\s+",
                    text[ref.end : following.start],
                    re.IGNORECASE,
                )
            ):
                doc, edition = following.document, following.edition
            elif len(docs) > 1:
                code = "REGULATION_REFERENCE_REQUIRED"
            elif len(contextual) == 1:
                doc = CANDIDATES[contextual[0]].official_id
            else:
                code = "REGULATION_REFERENCE_REQUIRED"
        key = ACT_KEYS.get(doc)
        source = CANDIDATES.get(key)
        parents = ()
        if ref.kind == "unsupported":
            code = "REFERENCE_FORMAT_UNSUPPORTED"
        elif not code and source is None:
            code = "DOCUMENT_OUTSIDE_CORPUS"
        elif not code and (
            (edition and edition not in {source.edition, source.edition[-8:]})
            or (dates and dates != (source.edition[-8:],))
        ):
            code = "EDITION_UNAVAILABLE"
        if not code:
            if ref.locator is None:
                parents = (
                    next(p for p in index.parents.values() if p.source.key == key),
                )
            elif (provision := index.provisions.get((key, ref.locator))) and (
                ref.paragraph is None
                or (ref.paragraph, ref.subdivision) in provision.paragraphs
            ):
                parents = provision.parents
            else:
                code = "PROVISION_UNAVAILABLE"
        if code:
            unresolved.append(UnresolvedReference(ref, code))
        else:
            parent = parents[0]
            resolved.append(
                ResolvedReference(
                    ref,
                    source.official_id,
                    source.edition,
                    parent.version_id,
                    parent.document_id,
                    tuple(p.chunk_id for p in parents) if ref.locator else (),
                )
            )
    return tuple(resolved), tuple(unresolved)


TOPICS: dict[Locator, Topic] = {
    (TEXTILES, "Article 1"): "act_subject",
    (SAFETY, "Article 1"): "act_subject",
    (TEXTILES, "Article 9"): "textile_composition",
    (TEXTILES, "Article 12"): "animal_parts_labelling",
    (TEXTILES, "ANNEX III"): "wool_names",
    (SAFETY, "Article 14"): "product_safety_processes",
}
DEPENDENCIES: dict[Locator, tuple[Requirement, ...]] = {
    (TEXTILES, "Article 9"): (
        Requirement((TEXTILES, "Article 7"), "exception"),
        Requirement((TEXTILES, "Article 5"), "cross_reference"),
    ),
    (TEXTILES, "Article 5"): (Requirement((TEXTILES, "ANNEX I"), "cross_reference"),),
    (TEXTILES, "ANNEX III"): (Requirement((TEXTILES, "Article 8"), "cross_reference"),),
}
PRODUCT_SUPPORT = (
    Requirement((TEXTILES, "Article 2"), "scope"),
    Requirement((TEXTILES, "Article 3"), "definition"),
)


def question_intent(text: str, refs: tuple[Reference, ...], aliases: tuple[str, ...]):
    residue = text
    for ref in reversed(refs):
        residue = residue[: ref.start] + " @ " + residue[ref.end :]
    residue = EU.sub(" ", unicodedata.normalize("NFC", residue)).casefold()
    residue = re.sub(r"\s+", " ", residue).strip(" .,:–—")
    sequence = r"@(?:(?:\s*,\s*|\s+(?:of|in|and|under)\s+|\s+)@)*"
    if re.fullmatch(
        rf"(?:what does {sequence} (?:say|state|cover)|summari[sz]e {sequence}|{sequence})",
        residue,
    ):
        return "overview"
    if re.fullmatch(rf"what is the (?:subject|purpose) of {sequence}", residue):
        return "subject"
    if re.fullmatch(
        rf"which wool names (?:are listed in|does) {sequence}(?: list)?", residue
    ):
        return "wool_names"
    if re.fullmatch(
        rf"(?:what does {sequence} say about non-textile animal parts in my product|"
        rf"මගේ නිෂ්පාදනයේ රෙදි නොවන සත්ත්ව කොටස් ගැන {sequence} කුමක් කියයිද|"
        rf"என் பொருளில் உள்ள துணியல்லாத விலங்கு பாகங்கள் குறித்து {sequence} என்ன கூறுகிறது)",
        residue,
    ):
        return "product"
    if re.fullmatch(
        rf"(?:textile fibre composition(?: තන්තු වර්ග)? {sequence}|{sequence} (?:குறித்து சுருக்கமாக|ගැන සාරාංශයක්))",
        residue,
    ):
        return "overview"
    if not refs:
        if re.fullmatch(r"what are the internal processes for product safety", residue):
            return "safety_processes"
        if re.fullmatch(
            r"what is required for labelling non-textile animal parts", residue
        ):
            return "animal_parts"
        if "fibre composition" in aliases and re.fullmatch(
            r"තන්තු වර්ග|நார் வகைகளின்", residue
        ):
            return "composition"
    return "unknown"


def assess_applicability(intent: str, product: ConfirmedProduct | None):
    if intent != "product":
        return "general", (), ()
    if product and product.facts_conflict:
        return "conflicting_facts", ("PRODUCT_FACTS_CONFLICT",), ()
    if not product or product.category is None:
        return "missing_facts", ("PRODUCT_CATEGORY_REQUIRED",), ()
    if (
        product.category == "other"
        or product.intended_use == "specialized"
        or product.sales_context == "other"
        or product.production_context == "scope_exception"
    ):
        return "outside_pilot", (), ()
    if product.intended_use is None:
        return "missing_facts", ("PRODUCT_USE_REQUIRED",), ()
    if product.contains_non_textile_animal_parts is None:
        return "missing_facts", ("PRODUCT_MATERIAL_REQUIRED",), ()
    if product.sales_context is None or product.production_context is None:
        return "missing_facts", ("SALES_CONTEXT_REQUIRED",), ()
    return (
        "confirmed_pilot_context",
        (),
        (
            ("category", product.category),
            ("intended_use", product.intended_use),
            (
                "contains_non_textile_animal_parts",
                product.contains_non_textile_animal_parts,
            ),
            ("sales_context", product.sales_context),
            ("production_context", product.production_context),
        ),
    )


class WorkLimit(ValueError):
    pass


def collect_requirements(primary, support, lookup):
    required = {}
    dependencies = set()

    def visit(item: Requirement, depth: int):
        if item in required:
            return
        if depth > MAX_DEPTH:
            raise WorkLimit()
        if depth:
            dependencies.add(item.locator)
            if len(dependencies) > MAX_SUPPORT:
                raise WorkLimit()
        provision = lookup(item.locator)
        required[item] = provision
        if provision:
            for dependency in DEPENDENCIES.get(item.locator, ()):
                visit(dependency, depth + 1)

    for item in primary:
        visit(item, 0)
    for item in support:
        visit(item, 1)
    return required


def validate_ranked(result: RetrievalResult, index: EvidenceIndex):
    if result.version != STRATEGY_VERSION or len(result.candidates) > CHANNEL_LIMIT * 2:
        raise EvidenceIntegrity()
    ranks = {}
    for position, candidate in enumerate(result.candidates, 1):
        parent = index.parents.get(candidate.parent.identity)
        hit = candidate.semantic
        sr, lr = candidate.semantic_rank, candidate.lexical_rank
        if (
            result.mode == "none"
            or parent is None
            or candidate.parent != parent
            or (sr is None and lr is None)
            or (hit is None) != (sr is None)
            or (candidate.lexical_score is None) != (lr is None)
            or any(
                type(rank) is not int or not 1 <= rank <= CHANNEL_LIMIT
                for rank in (sr, lr)
                if rank is not None
            )
            or (
                lr is not None
                and (
                    not result.lexical_available
                    or not isfinite(candidate.lexical_score)
                    or candidate.lexical_score <= 0
                )
            )
            or not isfinite(candidate.fusion_score)
            or candidate.fusion_score <= 0
            or (
                hit is not None
                and (
                    not result.semantic_available
                    or (hit.version_id, hit.chunk_id) != parent.identity
                    or not _verified_hit(hit, parent)
                )
            )
        ):
            raise EvidenceIntegrity()
        prior = ranks.setdefault(parent.identity, (position, candidate))
        if prior[1] != candidate:
            raise EvidenceIntegrity()
    return ranks


def provenance(
    parent: Parent, number: int, roles, ranked: tuple[int, Candidate] | None
):
    ranking = None
    if ranked:
        position, candidate = ranked
        hit = candidate.semantic
        ranking = Ranking(
            position,
            candidate.semantic_rank,
            hit.cosine_similarity if hit else None,
            hit.segment if hit else None,
            hit.input_sha256 if hit else None,
            hit.model_revision if hit else None,
            hit.input_version if hit else None,
            hit.permission_revision if hit else None,
            candidate.lexical_rank,
            candidate.lexical_score,
            candidate.fusion_score,
        )
    source = parent.source
    return SelectedEvidence(
        f"E{number}",
        source.official_id,
        parent.document_id,
        parent.version_id,
        parent.chunk_id,
        parent.edition,
        source.consolidated_on.isoformat(),
        parent.locator,
        parent.section,
        source.source,
        parent.title,
        parent.language,
        parent.jurisdiction,
        source.edition_url,
        parent.issuing_authority,
        parent.attribution,
        LICENSE,
        source.permission_revision,
        sha(parent.text_content.encode()),
        tuple(dict.fromkeys(roles)),
        ranking,
    )


@dataclass(frozen=True, repr=False)
class QuestionPart:
    text: str
    span: tuple[int, int]
    references: tuple[Reference, ...]


def components_of(question: str) -> tuple[QuestionPart, ...]:
    components = []
    offset = 0
    for raw in re.split(r";|\?(?!\S)", question):
        if part := raw.strip():
            start = offset + len(raw) - len(raw.lstrip())
            components.append(
                QuestionPart(part, (start, start + len(part)), parse_references(part))
            )
        offset += len(raw) + 1
    if (
        len(components) > MAX_PARTS
        or sum(len(part.references) for part in components) > MAX_REFERENCES
    ):
        raise ReferenceLimit()
    return tuple(components)


def assess_component(number, text, refs, resolved, unresolved, aliases, product):
    item = Component(number, "unreviewed")
    if OUTSIDE_TOPIC.search(text):
        return (
            replace(item, state="out_of_scope", limitations=("UNSUPPORTED_TOPIC",)),
            (),
            (),
            (),
        )
    if unresolved:
        codes = tuple(dict.fromkeys(entry.reason for entry in unresolved))
        if "REGULATION_REFERENCE_REQUIRED" in codes:
            return (
                replace(
                    item,
                    state="clarification_required",
                    clarification=("REGULATION_REFERENCE_REQUIRED",),
                    limitations=codes,
                ),
                (),
                (),
                (),
            )
        state = (
            "out_of_scope"
            if codes == ("DOCUMENT_OUTSIDE_CORPUS",)
            else "insufficient_evidence"
        )
        return replace(item, state=state, limitations=codes), (), (), ()

    intent = question_intent(text, refs, aliases)
    locators = tuple(
        dict.fromkeys(
            (ACT_KEYS[ref.official_id], ref.reference.locator)
            for ref in resolved
            if ref.reference.locator
        )
    )
    if intent == "subject" and not locators:
        locators = tuple(
            dict.fromkeys((ACT_KEYS[ref.official_id], "Article 1") for ref in resolved)
        )
    if not refs:
        locators = {
            "safety_processes": ((SAFETY, "Article 14"),),
            "animal_parts": ((TEXTILES, "Article 12"),),
            "composition": ((TEXTILES, "Article 9"),),
        }.get(intent, ())
    topics = {TOPICS.get(key, "unreviewed") for key in locators}
    topic = next(iter(topics)) if len(topics) == 1 else "unreviewed"
    item = replace(item, topic=topic)
    if (
        not locators
        or "unreviewed" in topics
        or intent == "unknown"
        or {ACT_KEYS[ref.official_id] for ref in resolved}
        - {key for key, _ in locators}
        or (intent == "subject" and topics != {"act_subject"})
        or (intent == "wool_names" and topics != {"wool_names"})
        or (intent == "product" and topics != {"animal_parts_labelling"})
        or any(ref.reference.paragraph for ref in resolved)
        and topic not in {"act_subject", "textile_composition"}
        or (topic == "wool_names" and intent != "wool_names")
    ):
        return replace(item, limitations=("COVERAGE_GAP",)), (), (), ()
    applicability, clarification, facts = assess_applicability(intent, product)
    item = replace(item, applicability=applicability)
    if clarification:
        return (
            replace(
                item,
                state="clarification_required",
                clarification=clarification,
                limitations=("APPLICABILITY_UNCERTAIN",),
            ),
            (),
            (),
            (),
        )
    if applicability == "outside_pilot":
        return (
            replace(
                item, state="out_of_scope", limitations=("APPLICABILITY_UNCERTAIN",)
            ),
            (),
            (),
            (),
        )
    primary = tuple(Requirement(key) for key in locators)
    return item, primary, PRODUCT_SUPPORT if intent == "product" else (), facts


def decide_verified(parts, result, index, product, deadline, cancelled, timings):
    ranked = validate_ranked(result, index)
    checked = set()
    selected: dict[Identity, Parent] = {}
    roles: dict[Identity, list[tuple[int, Role]]] = {}
    components, resolved_all, unresolved_all = [], [], []
    confirmed = ()

    def lookup(locator):
        remaining(deadline, cancelled)
        checked.add(locator)
        if len(checked) > MAX_LOOKUPS:
            raise WorkLimit()
        return index.provisions.get(locator)

    for number, question_part in enumerate(parts, 1):
        text, refs = question_part.text, question_part.references
        remaining(deadline, cancelled)
        stage = perf_counter()
        resolved, unresolved = resolve(index, refs, text)
        timings["reference_ms"] += (perf_counter() - stage) * 1000
        resolved_all.extend(resolved)
        unresolved_all.extend(unresolved)
        stage = perf_counter()
        part, primary, support, facts = assess_component(
            number, text, refs, resolved, unresolved, result.query.aliases, product
        )
        part = replace(part, question_span=question_part.span)
        timings["applicability_ms"] += (perf_counter() - stage) * 1000
        if not primary:
            components.append(part)
            continue

        stage = perf_counter()
        try:
            requirements = collect_requirements(primary, support, lookup)
        except WorkLimit:
            components.append(
                replace(
                    part,
                    required=primary + support,
                    missing=primary + support,
                    limitations=("RESOURCE_LIMIT",),
                )
            )
            continue
        finally:
            timings["dependency_ms"] += (perf_counter() - stage) * 1000
        stage = perf_counter()
        available = tuple(item for item, provision in requirements.items() if provision)
        missing = tuple(
            item for item, provision in requirements.items() if not provision
        )
        part = replace(
            part, required=tuple(requirements), available=available, missing=missing
        )
        if missing:
            components.append(replace(part, limitations=("DEPENDENCY_UNAVAILABLE",)))
        else:
            material = [
                (item, parent)
                for item, provision in requirements.items()
                for parent in provision.parents
            ]
            material.sort(
                key=lambda pair: (
                    pair[0].role != "primary",
                    not any(
                        (ref.official_id, ref.reference.locator)
                        == (pair[1].source.official_id, pair[1].locator)
                        for ref in resolved
                    ),
                    ranked.get(pair[1].identity, (2 * CHANNEL_LIMIT + 1, None))[0],
                    pair[1].identity,
                )
            )
            merged = {**selected, **{parent.identity: parent for _, parent in material}}
            if (
                len(merged) > MAX_PARENTS
                or sum(len(parent.text_content) for parent in merged.values())
                > MAX_CHARACTERS
            ):
                components.append(replace(part, limitations=("RESOURCE_LIMIT",)))
            else:
                selected = merged
                identifiers = {key: f"E{i}" for i, key in enumerate(selected, 1)}
                for item, parent in material:
                    roles.setdefault(parent.identity, []).append((number, item.role))
                evidence_ids = tuple(
                    dict.fromkeys(
                        identifiers[parent.identity] for _, parent in material
                    )
                )
                components.append(
                    replace(part, state="answered", evidence_ids=evidence_ids)
                )
                if facts:
                    confirmed = facts
        timings["selection_ms"] += (perf_counter() - stage) * 1000

    evidence = tuple(
        provenance(parent, i, roles[key], ranked.get(key))
        for i, (key, parent) in enumerate(selected.items(), 1)
    )
    return (
        tuple(components),
        tuple(resolved_all),
        tuple(unresolved_all),
        evidence,
        confirmed,
    )


def status_for(parts: tuple[Component, ...]) -> Status:
    statuses = {part.state for part in parts}
    if statuses == {"answered"}:
        return "answered"
    if "answered" in statuses:
        return "partial"
    if "clarification_required" in statuses:
        return "clarification_required"
    if statuses == {"out_of_scope"}:
        return "out_of_scope"
    return "insufficient_evidence"


class ExportEvidenceDecider:
    """One serial, read-only decision pipeline per restricted connection."""

    def __init__(self, retriever: ExportRetriever):
        self.retriever = retriever
        self._slot = Lock()

    def assess(
        self,
        request: EvidenceRequest,
        product: ConfirmedProduct | None = None,
        *,
        deadline: float | None = None,
        cancelled: Callable[[], bool] = not_cancelled,
    ) -> EvidenceDecision:
        started = perf_counter()
        absolute = min(
            deadline if deadline is not None else started + END_TO_END_SECONDS,
            started + RETRIEVAL_SECONDS + DECISION_SECONDS,
        )
        query = ExportQuery(
            question=request.question, response_language=request.response_language
        )
        plan = plan_query(query)
        scope = ScopeAssessment("unspecified", request.target_jurisdiction, ())
        result = RetrievalResult(STRATEGY_VERSION, plan, "none", (), (), Timings())
        timings = {
            name: 0.0
            for name in (
                "snapshot_ms",
                "reference_ms",
                "applicability_ms",
                "dependency_ms",
                "selection_ms",
                "sufficiency_ms",
            )
        }
        retrieval_ms = 0.0

        def outcome(
            status: Status,
            *,
            components=(),
            refs=(),
            unresolved=(),
            evidence=(),
            facts=(),
            clarification=(),
            limitations=(),
            error=None,
        ):
            phase_limits = []
            if result.mode == "lexical" or "semantic_unavailable" in result.issues:
                phase_limits.append("SEMANTIC_UNAVAILABLE")
            if result.mode == "semantic" or "lexical_unavailable" in result.issues:
                phase_limits.append("LEXICAL_UNAVAILABLE")
            limitations = tuple(
                dict.fromkeys(
                    (
                        *(("STORED_EDITION_ONLY",) if evidence else ()),
                        *limitations,
                        *phase_limits,
                    )
                )
            )
            package = EvidencePackage(
                plan.original,
                plan.response_language,
                status,
                scope,
                components,
                refs,
                unresolved,
                evidence,
                facts,
                limitations,
            )
            end = perf_counter()
            measured = DecisionTimings(
                **timings,
                total_ms=(end - started) * 1000 - retrieval_ms,
                pipeline_ms=(end - started) * 1000,
            )
            return EvidenceDecision(
                package,
                clarification,
                result.mode,
                result.issues,
                "RESOURCE_LIMIT" in limitations or "QUERY_TOO_LONG" in limitations,
                error,
                measured,
            )

        if not self._slot.acquire(blocking=False):
            return outcome(
                "service_unavailable",
                limitations=("RETRIEVAL_UNAVAILABLE",),
                error="SERVICE_UNAVAILABLE",
            )
        try:
            remaining(absolute, cancelled)
            parts = components_of(plan.original)
            scope = assess_scope(
                plan.original,
                request.target_jurisdiction,
                tuple(ref for part in parts for ref in part.references),
            )
            if scope.state in {"multiple", "conflicting", "unspecified"}:
                code = (
                    "TARGET_JURISDICTION_REQUIRED"
                    if scope.state == "unspecified"
                    else "CONFIRM_TARGET_JURISDICTION"
                )
                return outcome("clarification_required", clarification=(code,))
            if scope.state == "unsupported":
                return outcome(
                    "out_of_scope", limitations=("UNSUPPORTED_JURISDICTION",)
                )
            if parts and all(OUTSIDE_TOPIC.search(part.text) for part in parts):
                return outcome("out_of_scope", limitations=("UNSUPPORTED_TOPIC",))

            store = self.retriever.store
            if (
                store.connection.info.transaction_status
                != psycopg.pq.TransactionStatus.IDLE
            ):
                raise EvidenceIntegrity()
            if remaining(absolute, cancelled) < RETRIEVAL_SECONDS:
                raise RetrievalDeadline()
            retrieval_started = perf_counter()
            result = self.retriever.retrieve(
                query, lambda: cancelled() or perf_counter() >= absolute
            )
            if result.query != plan:
                raise EvidenceIntegrity()
            decision_started = perf_counter()
            retrieval_ms = (decision_started - retrieval_started) * 1000
            remaining(absolute, cancelled)
            if "token_limit" in result.issues:
                return outcome("insufficient_evidence", limitations=("QUERY_TOO_LONG",))
            if result.mode == "none" and set(result.issues) & {
                "rights_unavailable",
                "busy",
                "cancelled",
                "deadline",
                "unsupported_jurisdiction",
            }:
                code = (
                    "SOURCE_RIGHTS_UNAVAILABLE"
                    if "rights_unavailable" in result.issues
                    else "RETRIEVAL_UNAVAILABLE"
                )
                return outcome(
                    "service_unavailable",
                    limitations=(code,),
                    error="RETRIEVAL_UNAVAILABLE",
                )

            decision_end = min(absolute, decision_started + DECISION_SECONDS)
            stage = perf_counter()
            with store.connection.transaction():
                store.connection.execute(
                    "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY"
                )
                store.connection.execute("SET LOCAL transaction_timeout = '2s'")
                index = EvidenceIndex.verified(store, decision_end, cancelled)
            timings["snapshot_ms"] = (perf_counter() - stage) * 1000
            assessed = decide_verified(
                parts, result, index, product, decision_end, cancelled, timings
            )
            remaining(decision_end, cancelled)
            components, refs, unresolved, evidence, facts = assessed
            stage = perf_counter()
            status = status_for(components)
            limitations = tuple(
                dict.fromkeys(code for item in components for code in item.limitations)
            )
            clarification = tuple(
                dict.fromkeys(
                    code for item in components for code in item.clarification
                )
            )
            timings["sufficiency_ms"] = (perf_counter() - stage) * 1000
            remaining(decision_end, cancelled)
            return outcome(
                status,
                components=components,
                refs=refs,
                unresolved=unresolved,
                evidence=evidence,
                facts=facts,
                clarification=clarification,
                limitations=limitations,
            )
        except ReferenceLimit:
            return outcome("insufficient_evidence", limitations=("RESOURCE_LIMIT",))
        except RetrievalCancelled:
            return outcome(
                "service_unavailable",
                limitations=("CANCELLED",),
                error="SERVICE_UNAVAILABLE",
            )
        except (
            RetrievalDeadline,
            psycopg.errors.QueryCanceled,
            psycopg.errors.TransactionTimeout,
        ):
            return outcome(
                "service_unavailable",
                limitations=("RESOURCE_LIMIT",),
                error="RETRIEVAL_UNAVAILABLE",
            )
        except EvidenceIntegrity:
            return outcome(
                "service_unavailable",
                limitations=("EVIDENCE_INTEGRITY_FAILURE",),
                error="RETRIEVAL_UNAVAILABLE",
            )
        except IngestionError:
            return outcome(
                "service_unavailable",
                limitations=("SOURCE_RIGHTS_UNAVAILABLE",),
                error="RETRIEVAL_UNAVAILABLE",
            )
        except (psycopg.Error, OSError):
            return outcome(
                "service_unavailable",
                limitations=("RETRIEVAL_UNAVAILABLE",),
                error="RETRIEVAL_UNAVAILABLE",
            )
        finally:
            self._slot.release()
