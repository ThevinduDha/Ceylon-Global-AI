"""Reviewed official knowledge candidates and the document permission gate."""

from dataclasses import dataclass
from datetime import date
from typing import Literal

from app.modules.ingestion import IngestionError, authorize, now
from app.schemas.evidence import DataSource

POLICY = "https://eur-lex.europa.eu/content/legal-notice/legal-notice.html"
REUSE_DECISION = "https://eur-lex.europa.eu/eli/dec/2011/833/oj/eng"
LICENSE = "https://creativecommons.org/licenses/by/4.0/"
ATTRIBUTION = "European Union, EUR-Lex, CC BY 4.0. EU consolidated text extracted and split into passages."
AUTHORITY = "European Parliament and Council of the European Union"
REVIEWED_ON = date(2026, 12, 9)
PERMISSION_REVISION = "step-7.1"
ACCESS_POLICY = "https://trade.ec.europa.eu/access-to-markets/en/services-copyright"


@dataclass(frozen=True)
class Candidate:
    key: str
    official_id: str
    edition: str
    title: str
    official_url: str
    edition_url: str
    request_url: str
    content_url: str
    published_on: date | None
    effective_on: date | None
    consolidated_on: date
    article_count: int
    annex_count: int
    source: str = "eur-lex"
    language: str = "en"
    jurisdiction: str = "EU"
    authority: str = AUTHORITY
    extra_articles: tuple[str, ...] = ()
    permission_revision: str = PERMISSION_REVISION
    policy: str = POLICY
    attribution: str = ATTRIBUTION
    clearance: Literal["permitted", "restricted", "pending"] = "permitted"
    reviewed_on: date = REVIEWED_ON
    permitted_use: tuple[str, ...] = (
        "retrieve",
        "retain",
        "extract",
        "normalize",
        "chunk",
        "index",
        "internal_citation",
    )

    @property
    def allowed_urls(self) -> tuple[str, ...]:
        return self.request_url, self.content_url


CANDIDATES = {
    "eu-textiles": Candidate(
        "eu-textiles",
        "32011R1007",
        "02011R1007-20180215",
        "Regulation (EU) No 1007/2011 on textile fibre names and related labelling and marking",
        "https://eur-lex.europa.eu/eli/reg/2011/1007/oj/eng",
        "https://eur-lex.europa.eu/eli/reg/2011/1007/2018-02-15/eng",
        "https://publications.europa.eu/resource/celex/02011R1007-20180215",
        "https://publications.europa.eu/resource/cellar/98c4930c-4f99-11e8-be1d-01aa75ed71a1.0006.03/DOC_17",
        date(2011, 10, 18),
        date(2012, 5, 8),
        date(2018, 2, 15),
        28,
        10,
    ),
    "eu-product-safety": Candidate(
        "eu-product-safety",
        "32023R0988",
        "02023R0988-20260529",
        "Regulation (EU) 2023/988 on general product safety",
        "https://eur-lex.europa.eu/eli/reg/2023/988/oj/eng",
        "https://eur-lex.europa.eu/eli/reg/2023/988/2026-05-29/eng",
        "https://publications.europa.eu/resource/celex/02023R0988-20260529",
        "https://publications.europa.eu/resource/cellar/ae1c043f-3e30-11f1-814f-01aa75ed71a1.0007.02/DOC_1",
        date(2023, 5, 23),
        date(2024, 12, 13),
        date(2026, 5, 29),
        52,
        1,
        extra_articles=("8a", "8b", "8c"),
    ),
}
LINK_ONLY = {
    "eu-packaging-guidance": (
        "access2markets",
        "https://trade.ec.europa.eu/access-to-markets/en/content/labelling-and-packaging",
        "General EU-owned reuse policy reviewed. Whole-page ownership and version clearance pending.",
    ),
    "sri-lanka-edb": (
        "sri-lanka-edb",
        "https://www.srilankabusiness.com/exporters/guide/export-procedure.html",
        "Site reuse restrictions remain in force for this corpus.",
    ),
    "sri-lanka-customs": (
        "sri-lanka-customs",
        "https://www.customs.gov.lk/services/exporting-goods/",
        "Document-level reuse remains unverified.",
    ),
    "sri-lanka-commerce": (
        "sri-lanka-commerce",
        "https://doc.gov.lk/",
        "Document-level reuse remains unverified.",
    ),
}


def candidate(key: str) -> Candidate:
    if key not in CANDIDATES:
        raise IngestionError(
            "authorization",
            "The document is link-only or has no reviewed reuse clearance.",
        )
    return CANDIDATES[key]


def check_document(
    item: Candidate, source: DataSource, *required_uses: str
) -> DataSource:
    checked = authorize(
        source, item.source, "knowledge", item.permission_revision, now()
    )
    if (
        item.clearance != "permitted"
        or not set(required_uses).issubset(item.permitted_use)
        or checked.permitted_scope.get("document_review_required") is not True
        or checked.authorization_reference != item.policy
        or not item.attribution.strip()
    ):
        raise IngestionError(
            "authorization", "Document-level reuse is not cleared for this operation."
        )
    return checked
