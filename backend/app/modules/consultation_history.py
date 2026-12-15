"""Private history for already-validated Consultant responses."""

import asyncio
import json
from threading import Event
from time import perf_counter
from typing import Literal
from uuid import UUID

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from app.core.profile_database import ProfileDatabaseError, profile_transaction
from app.modules.evidence_etl import sha
from app.modules.export_article1 import CLAIMS, approved_parent
from app.modules.export_consultant import AssessmentBusy
from app.modules.export_evidence import (
    DECISION_SECONDS,
    EvidenceRequest,
    SelectedEvidence,
)
from app.modules.export_retrieval import (
    RETRIEVAL_SECONDS,
    RetrievalCancelled,
    RetrievalDeadline,
)
from app.modules.ingestion import IngestionError
from app.modules.knowledge_embeddings import Language
from app.schemas.consultation_history import HistoryDetail, HistoryItem, HistoryPage
from app.schemas.export_response import (
    MESSAGE_CODES,
    Article1Citation,
    Article1Claim,
    Article1Response,
    PredefinedResponse,
    ResponseRetrieval,
)

ARTICLE1_HISTORY_GRANT = "h4.1-article1-local-owner-v1"
PAGE_SIZE = 20
CHECK_SECONDS = RETRIEVAL_SECONDS + DECISION_SECONDS + 1
ITEM_FIELDS = "id, language, status, created_at, expires_at"
SOURCE_FIELDS = (
    "evidence_version_id",
    "evidence_chunk_id",
    "evidence_edition",
    "evidence_digest",
    "evidence_permission_revision",
    "history_grant",
)
SaveStatus = Literal["saved", "not_eligible", "unavailable"]


def source_pin(source: SelectedEvidence) -> tuple:
    return (
        source.version_id,
        source.chunk_id,
        source.edition,
        source.content_sha256,
        source.permission_revision,
        ARTICLE1_HISTORY_GRANT,
    )


async def current_source(assessment, language: Language, deadline: float):
    cancelled = Event()
    try:
        async with asyncio.timeout(max(0, deadline - perf_counter())):
            return approved_parent(
                await assessment.assess(
                    EvidenceRequest(
                        question="What does Article 1 of Regulation (EU) 1007/2011 cover?",
                        response_language=language,
                        target_jurisdiction="EU",
                    ),
                    None,
                    deadline,
                    cancelled,
                )
            )
    except (
        TimeoutError,
        AssessmentBusy,
        IngestionError,
        OSError,
        psycopg.Error,
        RetrievalCancelled,
        RetrievalDeadline,
    ):
        return None
    finally:
        cancelled.set()


def citation(source: SelectedEvidence) -> Article1Citation:
    return Article1Citation(title=source.title, url=source.edition_url)


async def save(
    get_pool,
    owner: UUID,
    save_id: UUID,
    result: PredefinedResponse | Article1Response,
    *,
    assessment,
    article1_enabled: bool,
    deadline: float,
) -> SaveStatus:
    if isinstance(result, Article1Response):
        if not article1_enabled or len(result.claims) != 1:
            return "not_eligible"
        claim = result.claims[0]
        variants = CLAIMS[result.language]
        if claim.text not in variants or claim.citation_ids != ("E1",):
            return "not_eligible"
        source = await current_source(assessment, result.language, deadline)
        if source is None or result.citations != (citation(source),):
            return "not_eligible"
        display = {
            "variant": variants.index(claim.text),
            "claim_digest": sha(claim.text.encode()),
        }
        pin = source_pin(source)
    else:
        display = result.model_dump(
            mode="json",
            include={
                "target_jurisdiction",
                "retrieval",
                "limitations",
                "clarification",
            },
        )
        pin = (None,) * len(SOURCE_FIELDS)

    try:
        async with profile_transaction(await get_pool(), owner) as connection:
            await connection.execute(
                """
                DELETE FROM public.consultation_history
                WHERE owner_profile_id = %s AND expires_at <= statement_timestamp()
                """,
                (owner,),
            )
            await connection.execute(
                """
                INSERT INTO public.consultation_history
                    (id, owner_profile_id, save_id, language, status, display,
                     evidence_version_id, evidence_chunk_id, evidence_edition, evidence_digest,
                     evidence_permission_revision, history_grant)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                ON CONFLICT (owner_profile_id, save_id) DO NOTHING
                """,
                (
                    result.request_id,
                    owner,
                    save_id,
                    result.language,
                    result.status,
                    Jsonb(display),
                    *pin,
                ),
            )
    except ProfileDatabaseError:
        return "unavailable"
    return "saved"


async def page(connection, owner: UUID, before: UUID | None) -> HistoryPage:
    async with connection.cursor(row_factory=dict_row) as cursor:
        await cursor.execute(
            f"""
            SELECT {ITEM_FIELDS} FROM public.consultation_history
            WHERE owner_profile_id = %s AND expires_at > statement_timestamp()
              AND (%s::uuid IS NULL OR (created_at, id) < (
                  SELECT anchor.created_at, anchor.id FROM public.consultation_history AS anchor
                  WHERE anchor.owner_profile_id = %s AND anchor.id = %s
              ))
            ORDER BY created_at DESC, id DESC
            LIMIT %s
            """,
            (owner, before, owner, before, PAGE_SIZE + 1),
        )
        rows = await cursor.fetchall()
    items = tuple(HistoryItem.model_validate(row) for row in rows[:PAGE_SIZE])
    return HistoryPage(
        items=items, next_cursor=items[-1].id if len(rows) > PAGE_SIZE else None
    )


async def read(connection, owner: UUID, consultation_id: UUID):
    async with connection.cursor(row_factory=dict_row) as cursor:
        await cursor.execute(
            f"""
            SELECT {ITEM_FIELDS}, display, {", ".join(SOURCE_FIELDS)}
            FROM public.consultation_history
            WHERE owner_profile_id = %s AND id = %s AND expires_at > statement_timestamp()
            """,
            (owner, consultation_id),
        )
        return await cursor.fetchone()


async def delete(connection, owner: UUID, consultation_id: UUID) -> bool:
    cursor = await connection.execute(
        "DELETE FROM public.consultation_history WHERE owner_profile_id = %s AND id = %s",
        (owner, consultation_id),
    )
    return cursor.rowcount == 1


async def present(row: dict, *, assessment, article1_enabled: bool) -> HistoryDetail:
    item = HistoryItem.model_validate(
        {key: row[key] for key in ITEM_FIELDS.split(", ")}
    )
    display = row["display"]
    if item.status != "answered":
        response = PredefinedResponse.model_validate_json(
            json.dumps(
                {
                    **display,
                    "request_id": str(item.id),
                    "language": item.language,
                    "status": item.status,
                    "message_code": MESSAGE_CODES[item.status],
                }
            )
        )
        return HistoryDetail(item=item, response=response)

    response = None
    if article1_enabled and row["history_grant"] == ARTICLE1_HISTORY_GRANT:
        variant = display.get("variant")
        if type(variant) is int and 0 <= variant < len(CLAIMS[item.language]):
            text = CLAIMS[item.language][variant]
            if display.get("claim_digest") == sha(text.encode()):
                source = await current_source(
                    assessment, item.language, perf_counter() + CHECK_SECONDS
                )
                if source is not None and source_pin(source) == tuple(
                    row[key] for key in SOURCE_FIELDS
                ):
                    response = Article1Response(
                        request_id=item.id,
                        language=item.language,
                        retrieval=ResponseRetrieval(mode="lexical"),
                        claims=(Article1Claim(text=text),),
                        citations=(citation(source),),
                    )
    return HistoryDetail(item=item, response=response)
