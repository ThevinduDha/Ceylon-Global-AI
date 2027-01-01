"""Verified locator index over the Step 10.2 protected parent projection."""

import re
from collections import defaultdict
from collections.abc import Callable
from dataclasses import dataclass, field
from uuid import uuid5

from app.modules.embedding_store import PINS
from app.modules.evidence_etl import sha
from app.modules.export_retrieval import (
    METADATA_LIMIT,
    ORDINAL_QUERY,
    SECTION,
    Identity,
    Parent,
    RetrievalStore,
)
from app.modules.knowledge_text import ChunkConfig

CHUNKER = ChunkConfig().version
Locator = tuple[str, str]


class EvidenceIntegrity(ValueError):
    pass


@dataclass(frozen=True, repr=False)
class Provision:
    parents: tuple[Parent, ...]
    paragraphs: frozenset[tuple[str, str | None]]


def subsection_markers(blocks: list[str]) -> frozenset[tuple[str, str | None]]:
    paragraph = None
    markers = set()
    for block in blocks:
        if match := re.match(r"^([1-9][0-9]*)\.(?:\s|$)", block):
            paragraph = match[1]
            markers.add((paragraph, None))
        elif paragraph and (match := re.match(r"^\(([a-z])\)(?:\s|$)", block)):
            markers.add((paragraph, match[1]))
    return frozenset(markers)


@dataclass(frozen=True, repr=False)
class EvidenceIndex:
    parents: dict[Identity, Parent] = field(repr=False)
    provisions: dict[Locator, Provision] = field(repr=False)

    @classmethod
    def verified(
        cls, store: RetrievalStore, deadline: float, cancelled: Callable[[], bool]
    ):
        parents = store.parents(deadline, cancelled)
        store.set_timeout(deadline, cancelled)
        rows = store.connection.execute(
            ORDINAL_QUERY,
            (
                "EU",
                *(
                    next(
                        parent.version_id
                        for parent in parents.values()
                        if parent.source.key == key
                    )
                    for key in PINS
                ),
                METADATA_LIMIT,
            ),
        ).fetchall()
        ordinals = {
            (row["version_id"], row["chunk_id"]): row["ordinal"] for row in rows
        }
        if len(rows) != len(ordinals) or ordinals.keys() != parents.keys():
            raise EvidenceIntegrity()

        groups = defaultdict(list)
        for parent in parents.values():
            source = parent.source
            pin = PINS[source.key]
            section = SECTION.fullmatch(parent.section or "")
            if (
                not section
                or not parent.attribution.strip()
                or parent.page_number is not None
                or uuid5(parent.document_id, pin.document_sha256) != parent.version_id
            ):
                raise EvidenceIntegrity()
            label, first, last = section.groups()
            heading, separator, body = parent.text_content.partition("\n\n")
            ordinal = ordinals[parent.identity]
            key = label.lower().replace(" ", "-")
            if (
                type(ordinal) is not int
                or not 0 <= ordinal < pin.count
                or int(first) > int(last)
                or not separator
                or not body
                or heading.splitlines()[0] != label
                or uuid5(
                    parent.version_id,
                    f"{CHUNKER}:{key}:{ordinal}:{first}:{last}:{sha(parent.text_content.encode())}",
                )
                != parent.chunk_id
            ):
                raise EvidenceIntegrity()
            groups[(source.key, label)].append((int(first), int(last), parent, body))

        provisions = {}
        for locator, parts in groups.items():
            parts.sort(key=lambda part: (part[0], part[1], part[2].chunk_id))
            blocks: dict[int, str] = {}
            covered = 0
            for first, last, _, body in parts:
                if first > covered + 1:
                    raise EvidenceIntegrity()
                covered = max(covered, last)
                units = body.split("\n\n")
                # Oversize source blocks can be split into more than one unit.
                # Whole-parent selection remains valid, but subdivision matching
                # requires the complete, verifiable ordered block sequence.
                if len(units) == last - first + 1:
                    for index, block in enumerate(units, first):
                        if blocks.setdefault(index, block) != block:
                            raise EvidenceIntegrity()
            paragraphs = (
                subsection_markers([blocks[i] for i in range(1, covered + 1)])
                if len(blocks) == covered and locator[1].startswith("Article ")
                else frozenset()
            )
            provisions[locator] = Provision(
                tuple(part[2] for part in parts), paragraphs
            )
        return cls(parents, provisions)
