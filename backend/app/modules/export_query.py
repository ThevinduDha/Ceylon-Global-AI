"""Internal export retrieval query planning and the pilot terminology resource."""

import re
import unicodedata as ud
from dataclasses import dataclass
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.modules.knowledge_embeddings import Language

TERMINOLOGY_VERSION = "eur-lex-export-terms-v1"
MAX_ALIASES = 4
JOINERS = str.maketrans("", "", "\u200c\u200d")
Script = Literal["latin", "sinhala", "tamil", "mixed", "ambiguous", "unsupported"]


@dataclass(frozen=True)
class Term:
    surface: str
    alias: str
    basis: str


# Working mappings from the development needs and the two reviewed English
# editions. Basis identifies the development need, not a relevance rule.
TERMS = (
    Term("තන්තු වර්ග", "fibre composition", "mixed-fibres"),
    Term("நார் வகைகளின்", "fibre composition", "mixed-fibres"),
    Term("පිරිසිදු කපු", "pure cotton", "pure-textile"),
    Term("தூய பருத்தி", "pure cotton", "pure-textile"),
    Term("රෙදි ලේබලය", "textile labelling", "label-supplier"),
    Term("துணி லேபிளை", "textile labelling", "label-supplier"),
    Term("යුරෝපා සංගමයෙන්", "Union", "label-supplier"),
    Term("ஐரோப்பிய ஒன்றியத்திற்கு", "Union", "label-supplier"),
    Term("සම්බන්ධතා තොරතුරු", "postal electronic address", "manufacturer-identification"),
    Term("தொடர்பு விவரங்களை", "postal electronic address", "manufacturer-identification"),
    Term(
        "பொதுத் தயாரிப்புப் பாதுகாப்பு",
        "general product safety",
        "manufacturer-identification",
    ),
    Term("සාමාන්‍ය නිෂ්පාදන ආරක්ෂණ", "general product safety", "manufacturer-identification"),
    Term(
        "පාරිභෝගික නිෂ්පාදනයක ආරක්ෂාව තක්සේරු", "assessing safety products", "safety-assessment"
    ),
    Term(
        "பொருளின் பாதுகாப்பை மதிப்பிடும்போது",
        "assessing safety products",
        "safety-assessment",
    ),
    Term("අනතුරක් වාර්තා", "reporting accidents caused products", "accident-reporting"),
    Term(
        "விபத்தை அறிவிப்பது", "reporting accidents caused products", "accident-reporting"
    ),
)

# Evaluation-only variants. Each surface is a complete local-language phrase.
# The mapping supplies search terms without choosing an act or a provision.
R7_TERMS = (
    Term("තන්තු සංයුතිය", "fibre composition", "fibre-composition"),
    Term("நார் கலவை", "fibre composition", "fibre-composition"),
    Term("நார் கலவையை", "fibre composition", "fibre-composition"),
    Term("බෙදාහරින්නන්", "distributors", "distributor-obligations"),
    Term("விநியோகஸ்தர்களின்", "distributors", "distributor-obligations"),
    Term("අන්තර්ජාල වෙළඳපොළවල්", "online marketplaces", "marketplace-duties"),
    Term("இணையச் சந்தைகளின்", "online marketplaces", "marketplace-duties"),
)


class ExportQuery(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid", hide_input_in_errors=True)

    question: Annotated[str, Field(min_length=1, max_length=2000, repr=False)]
    response_language: Language | None = None
    jurisdiction: Annotated[str, Field(pattern=r"^[A-Z]{2}$")] = "EU"


@dataclass(frozen=True, repr=False)
class QueryPlan:
    original: str
    normalized: str
    lexical: str
    aliases: tuple[str, ...]
    terminology_version: str
    script: Script
    response_language: Language
    explicit_language: bool
    jurisdiction: str


def script_of(text: str) -> Script:
    scripts = set()
    for char in text:
        if not ud.category(char).startswith("L"):
            continue
        name = ud.name(char, "")
        scripts.add(name.split(" ", 1)[0])
    supported = scripts & {"SINHALA", "TAMIL", "LATIN"}
    if scripts - supported:
        return "ambiguous" if supported else "unsupported"
    if len(supported) > 1:
        return "mixed"
    if "SINHALA" in supported:
        return "sinhala"
    if "TAMIL" in supported:
        return "tamil"
    return "latin" if supported else "ambiguous"


def _word(char: str) -> bool:
    return ud.category(char)[0] in "LMN" or char in "_\u200c\u200d"


def _whole_phrase(text: str, phrase: str) -> bool:
    for match in re.finditer(re.escape(phrase), text):
        start, end = match.span()
        if (start == 0 or not _word(text[start - 1])) and (
            end == len(text) or not _word(text[end])
        ):
            return True
    return False


def plan_query(query: ExportQuery, *, r7_terminology: bool = False) -> QueryPlan:
    if any(
        ud.category(char) in {"Cc", "Cf", "Cs"} and char not in "\t\r\n\u200c\u200d"
        for char in query.question
    ):
        raise ValueError("Question contains invalid Unicode or controls.")
    normalized = " ".join(ud.normalize("NFC", query.question).split())
    if not normalized.strip(" \u200c\u200d"):
        raise ValueError("Question must contain visible text.")
    script = script_of(normalized)
    # Ignore joiners only for matching the bounded terminology surfaces.
    lexical_text = ud.normalize("NFC", normalized.translate(JOINERS))
    terms = (*TERMS, *R7_TERMS) if r7_terminology else TERMS
    aliases = tuple(
        dict.fromkeys(
            term.alias
            for term in terms
            if script in {"sinhala", "tamil", "mixed"}
            and _whole_phrase(
                lexical_text, ud.normalize("NFC", term.surface.translate(JOINERS))
            )
        )
    )[:MAX_ALIASES]
    response_language: Language = "en"
    if script == "sinhala":
        response_language = "si"
    elif script == "tamil":
        response_language = "ta"
    elif script == "mixed":
        has_sinhala = any(
            ud.name(c, "").startswith("SINHALA LETTER") for c in normalized
        )
        has_tamil = any(ud.name(c, "").startswith("TAMIL LETTER") for c in normalized)
        if has_sinhala != has_tamil:
            response_language = "si" if has_sinhala else "ta"
    return QueryPlan(
        query.question,
        normalized,
        " ".join((normalized, *aliases)),
        aliases,
        "eur-lex-export-terms-r7-candidate" if r7_terminology else TERMINOLOGY_VERSION,
        script,
        query.response_language or response_language,
        query.response_language is not None,
        query.jurisdiction,
    )
