"""Conservative XHTML extraction and deterministic, cited knowledge chunks."""

import re
from collections import Counter
from dataclasses import asdict, dataclass
from xml.etree import ElementTree as ET

from app.modules.ingestion import IngestionError
from app.modules.knowledge_catalog import Candidate

EXTRACTOR = "eur-lex-xhtml-v1"
ANNEX_NUMBERS = ("I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X")
SKIP_TAGS = {
    "script",
    "style",
    "nav",
    "template",
    "header",
    "footer",
    "iframe",
    "object",
    "img",
}
SKIP_CLASSES = {
    "title-article-norm",
    "stitle-article-norm",
    "title-annex-1",
    "title-annex-2",
}
MEDIA = {"img", "math", "svg", "object"}


@dataclass(frozen=True)
class Section:
    label: str
    heading: str | None
    chapter: str | None
    anchor: str | None
    blocks: tuple[str, ...]


@dataclass(frozen=True)
class Extraction:
    sections: tuple[Section, ...]
    quarantined: tuple[str, ...]
    excluded_statement: bool


@dataclass(frozen=True)
class ChunkConfig:
    target_words: int = 320
    max_words: int = 500
    overlap_words: int = 45

    def validate(self) -> None:
        if not (
            100 <= self.target_words <= self.max_words <= 650
            and 0 <= self.overlap_words <= 75
        ):
            raise IngestionError("validation", "Invalid chunk word budgets.")

    @property
    def version(self) -> str:
        return (
            f"legal-blocks-v1-{self.target_words}-{self.max_words}-{self.overlap_words}"
        )

    def metadata(self) -> dict:
        return asdict(self)


def tag(node: ET.Element) -> str:
    return node.tag.rsplit("}", 1)[-1]


def clean(text: str) -> str:
    return " ".join(text.split())


def plain(node: ET.Element) -> str:
    if tag(node) in SKIP_TAGS:
        return ""
    if tag(node) == "br":
        return " "
    return (node.text or "") + "".join(
        (
            f" {plain(child)} "
            if tag(child) in ("p", "li", "tr", "td", "th")
            else plain(child)
        )
        + (child.tail or "")
        for child in node
    )


def table_rows(node: ET.Element):
    for child in node:
        if tag(child) == "tr":
            yield child
        elif tag(child) in ("thead", "tbody", "tfoot"):
            yield from table_rows(child)


def get_blocks(node: ET.Element):
    name = tag(node)
    if name in SKIP_TAGS or node.get("class") in SKIP_CLASSES:
        return
    if name == "table":
        for row in table_rows(node):
            cells = [clean(plain(cell)) for cell in row if tag(cell) in ("td", "th")]
            if any(cells):
                yield " | ".join(cells)
        return
    if name in ("p", "h1", "h2", "h3", "h4", "li") and not any(
        tag(child) in ("p", "ul", "ol", "table") for child in node
    ):
        text = clean(plain(node))
        if text:
            yield text
        return
    if text := clean(node.text or ""):
        yield text
    for child in node:
        yield from get_blocks(child)
        if text := clean(child.tail or ""):
            yield text


def extract(item: Candidate, xhtml: str) -> Extraction:
    try:
        if re.search(r"<!ENTITY\b|<!\[CDATA\[", xhtml, re.IGNORECASE):
            raise ValueError("Unsupported declarations")
        root = ET.fromstring(xhtml)
        containers = [el for el in root.iter() if el.get("class") == "eli-container"]
        if len(containers) != 1:
            raise ValueError("The official act container is missing or ambiguous")
        container = containers[0]
        parents = {child: node for node in container.iter() for child in node}
        id_counts = Counter(el.get("id") for el in container.iter() if el.get("id"))
        articles = set()
        annexes = []
        sections = []
        quarantined = []
        excluded_statement = False
        for marker in container.iter():
            style = marker.get("class")
            if style not in ("title-article-norm", "title-annex-1"):
                continue
            label = clean(plain(marker))
            wrapper = parents.get(marker)
            if wrapper is None or tag(wrapper) != "div":
                raise ValueError("Section wrapper is missing")
            anchor = wrapper.get("id")
            if style == "title-article-norm":
                match = re.fullmatch(r"Article ([0-9]+[a-z]?)", label)
                if not match or anchor != f"art_{match[1]}" or match[1] in articles:
                    raise ValueError("Article identity is missing or ambiguous")
                articles.add(match[1])
                heading_style = "stitle-article-norm"
            else:
                if label.startswith("STATEMENT BY "):
                    excluded_statement = True
                    continue
                if not re.fullmatch(r"ANNEX(?: [IVX]+)?", label) or label in annexes:
                    raise ValueError("Annex identity is missing or ambiguous")
                annexes.append(label)
                heading_style = "title-annex-2"
            if any(tag(child) in MEDIA for child in wrapper.iter()):
                # Keep the original manifestation for citation, but exclude the
                # entire figure-dependent section from text-only retrieval.
                quarantined.append(label)
                continue
            title = next(
                (
                    clean(plain(el))
                    for el in wrapper.iter()
                    if el.get("class") == heading_style
                ),
                None,
            )
            ancestor = parents.get(wrapper)
            chapter = None
            while ancestor is not None:
                if (ancestor.get("id") or "").startswith("cpt_"):
                    chapter = next(
                        (
                            clean(plain(child))
                            for child in ancestor
                            if child.get("class") == "title-division-1"
                        ),
                        None,
                    )
                    if chapter:
                        break
                ancestor = parents.get(ancestor)
            blocks = tuple(get_blocks(wrapper))
            if not blocks:
                raise ValueError("Empty article or annex")
            sections.append(
                Section(
                    label,
                    title,
                    chapter,
                    anchor
                    if anchor and id_counts[anchor] == 1 and anchor != "anx_"
                    else None,
                    blocks,
                )
            )
        expected_articles = {str(i) for i in range(1, item.article_count + 1)} | set(
            item.extra_articles
        )
        expected_annexes = (
            ["ANNEX"]
            if item.annex_count == 1
            else [f"ANNEX {suffix}" for suffix in ANNEX_NUMBERS[: item.annex_count]]
        )
        if not sections or articles != expected_articles or annexes != expected_annexes:
            raise ValueError(
                "Edition structure does not match the reviewed article and annex inventory"
            )
    except (ET.ParseError, ValueError, RecursionError) as exc:
        raise IngestionError(
            "validation", "Official structured XHTML extraction failed."
        ) from exc
    return Extraction(tuple(sections), tuple(quarantined), excluded_statement)


def chunk_section(section: Section, config: ChunkConfig):
    config.validate()
    heading = "\n".join(value for value in (section.label, section.heading) if value)
    prefix = len(heading.split())
    units: list[tuple[int, str]] = []
    for index, block in enumerate(section.blocks, start=1):
        if len(block.split()) + prefix <= config.max_words:
            units.append((index, block))
            continue
        # Prefer source paragraph/row boundaries. Split only an oversized block,
        # on sentence boundaries, and fail closed if a sentence cannot fit.
        parts = re.split(r"(?<=[.!?]) (?=[A-Z])", block)
        if len(parts) == 1 or any(
            len(part.split()) + prefix > config.max_words for part in parts
        ):
            raise IngestionError(
                "validation", "A section has an indivisible block above the word limit."
            )
        units.extend((index, part) for part in parts)
    if not units:
        raise IngestionError("validation", "An empty section cannot be chunked.")
    start = 0
    while start < len(units):
        end = start
        words = prefix
        while end < len(units):
            size = len(units[end][1].split())
            if end > start and (
                words >= config.target_words or words + size > config.max_words
            ):
                break
            words += size
            end += 1
        yield (
            units[start][0],
            units[end - 1][0],
            f"{heading}\n\n" + "\n\n".join(text for _, text in units[start:end]),
        )
        if end == len(units):
            break
        last = len(units[end - 1][1].split())
        next_size = len(units[end][1].split())
        start = (
            end - 1
            if end - start > 1
            and last <= config.overlap_words
            and prefix + last + next_size <= config.max_words
            else end
        )
