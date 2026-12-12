"""Bounded parser for references to stored EU regulatory provisions."""

import re
from dataclasses import dataclass, field
from typing import Literal

from app.modules.knowledge_catalog import CANDIDATES

MAX_REFERENCES = 8
Kind = Literal["document", "edition", "article", "annex", "unsupported"]
ACT = r"(?:[0-9]{4}/[0-9]{1,4}|[0-9]{1,4}/[0-9]{4})"
ARTICLE = r"article|වගන්තිය|பிரிவு"
ANNEX = r"annex|ඇමුණුම|இணைப்பு"
PARAGRAPH = r"paragraph|ඡේදය|பத்தி|§"
NUMBER = r"\d{1,3}"
TITLES = {
    name.casefold(): key
    for key, item in CANDIDATES.items()
    for name in (item.title, item.title.split(" on ", 1)[1])
}
TITLE_PATTERN = "|".join(map(re.escape, sorted(TITLES, key=len, reverse=True)))
PATTERN = re.compile(
    rf"(?P<url>https?://[^\s<>\";,?!]+)|"
    rf"(?<!\w)(?P<title>{TITLE_PATTERN})(?!\w)|"
    r"(?<!\w)(?:stored\s+)?(?:edition|consolidation)\s+(?P<date>[0-9]{4}-[0-9]{2}-[0-9]{2})(?![\w-])|"
    rf"(?<!\w)(?P<celex>(?:CELEX(?:\s*[:=]\s*|\s+))?[03][0-9]{{4}}[A-Z]"
    r"[0-9]{4}(?:-[0-9]{8})?)(?![\w/\-])|"
    rf"(?<![\w/])(?P<act>(?:Regulation\s+(?:\(EU\)\s+)?(?:No\.?\s+)?)?{ACT})"
    r"(?![\w/\-])|"
    rf"(?<!\w)(?:(?:{PARAGRAPH})\s*(?P<leading>{NUMBER})\s+of\s+)?"
    rf"(?:{ARTICLE})(?=\s|$)\s*(?P<article>{NUMBER})(?P<article_suffix>[a-z]?)(?!\w|[/.]\d)"
    rf"(?:\s*\(\s*(?P<parenthesized>{NUMBER})\s*\)|\s*,?\s+(?:{PARAGRAPH})\s*(?P<trailing>{NUMBER}))?"
    r"(?:\s*\(\s*(?P<subdivision>[a-z])\s*\))?(?!\w|\s*\()|"
    rf"(?<!\w)(?:{ANNEX})(?=\s|$)(?:\s+(?P<annex>[ivxlcdm]{{1,8}}|[0-9]{{1,3}})(?!\w))?|"
    rf"(?<!\w)(?P<malformed>(?:{ARTICLE}|{PARAGRAPH}|{ANNEX}|Articles|Annexes|CELEX|Regulation|Directive|Decision)"
    r"(?!\w)(?:\s+[^\s;,?]+)?)",
    re.IGNORECASE,
)
ELI = re.compile(
    r"https://eur-lex\.europa\.eu/eli/reg/([0-9]{4})/([0-9]{1,4})/"
    r"(oj|[0-9]{4}-[0-9]{2}-[0-9]{2})/eng/?",
    re.IGNORECASE,
)
ROMAN = re.compile(r"(?:XL|L?X{0,3})(?:IX|IV|V?I{0,3})")
ACT_KEYS = {item.official_id: key for key, item in CANDIDATES.items()}


@dataclass(frozen=True)
class Reference:
    kind: Kind
    raw: str = field(repr=False)
    start: int
    end: int
    locator: str | None = None
    paragraph: str | None = None
    subdivision: str | None = None
    document: str | None = None
    edition: str | None = None


class ReferenceLimit(ValueError):
    pass


def act_identity(number: str) -> str | None:
    left, right = number.split("/")
    if len(left) == 4 and 1950 <= int(left) <= 2099:
        return f"3{left}R{int(right):04d}"
    if len(right) == 4 and 1950 <= int(right) <= 2099:
        return f"3{right}R{int(left):04d}"
    return None


def document_reference(match: re.Match[str]) -> tuple[str | None, str | None]:
    if match["title"]:
        return CANDIDATES[TITLES[match["title"].casefold()]].official_id, None
    if match["act"]:
        number = re.search(ACT, match["act"])
        return act_identity(number[0]), None
    if match["celex"]:
        code = re.search(
            r"[03][0-9]{4}[A-Z][0-9]{4}(?:-[0-9]{8})?", match[0], re.IGNORECASE
        )[0].upper()
        if code.startswith("0"):
            return "3" + code[1:10], code
        return code[:10], code if "-" in code else None
    link = match[0].rstrip(".)")
    for item in CANDIDATES.values():
        if link == item.request_url:
            return item.official_id, item.edition
    eli = ELI.fullmatch(link)
    if eli:
        identity = act_identity(f"{eli[1]}/{eli[2]}")
        edition = eli[3].replace("-", "")
        return identity, f"0{identity[1:]}-{edition}" if identity else edition
    return None, None


def parse_references(text: str) -> tuple[Reference, ...]:
    if len(text) > 2000:
        raise ReferenceLimit()
    references = []
    for match in PATTERN.finditer(text):
        raw, (start, end) = match[0], match.span()
        if match["date"]:
            entry = Reference(
                "edition", raw, start, end, edition=match["date"].replace("-", "")
            )
        elif match["article"]:
            before = match["leading"]
            after = match["parenthesized"] or match["trailing"]
            letter = match["subdivision"]
            digits = match["article"]
            kind = (
                "unsupported"
                if (before and after)
                or (letter and not (before or after))
                or any(int(value[0]) == 0 for value in (digits, before, after) if value)
                else "article"
            )
            paragraph = before or after
            entry = Reference(
                kind,
                raw,
                start,
                end,
                f"Article {int(digits)}{match['article_suffix'].lower()}"
                if kind == "article"
                else None,
                str(int(paragraph)) if paragraph and kind == "article" else None,
                letter.lower() if letter and kind == "article" else None,
            )
        elif match["annex"] is not None or raw.lower() == "annex":
            label = (match["annex"] or "").upper()
            valid = not label or bool(ROMAN.fullmatch(label))
            entry = Reference(
                "annex" if valid else "unsupported",
                raw,
                start,
                end,
                f"ANNEX {label}".rstrip(),
            )
        elif match["malformed"]:
            entry = Reference("unsupported", raw, start, end)
        else:
            document, edition = document_reference(match)
            if (
                not document
                and match["act"]
                and not raw.lower().startswith("regulation")
            ):
                continue  # e.g. a date or ratio with no plausible regulation year
            entry = Reference(
                "document" if document else "unsupported",
                raw,
                start,
                end,
                document=document,
                edition=edition,
            )
        references.append(entry)
        if len(references) > MAX_REFERENCES:
            raise ReferenceLimit()
    return tuple(references)
