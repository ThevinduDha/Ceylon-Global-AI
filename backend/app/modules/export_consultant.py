"""Owner scope and bounded execution for one Export Consultant assessment."""

import asyncio
from collections import deque
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager, closing
from dataclasses import dataclass, replace
from threading import Event, Lock
from time import perf_counter
from typing import get_args
from uuid import UUID

import psycopg
from psycopg_pool import AsyncConnectionPool
from pydantic import SecretStr

from app.core.admission import AdmissionError
from app.core.profile_database import Connection, profile_transaction
from app.modules.embedding_store import connect_reader
from app.modules.export_article1 import approved_parent, generate
from app.modules.export_delivery import DeliveryRejected, validate_predefined
from app.modules.export_evidence import (
    ConfirmedProduct,
    EvidenceDecision,
    EvidenceRequest,
    ExportEvidenceDecider,
    SelectedEvidence,
)
from app.modules.export_generation import GenerationRejected
from app.modules.export_llama import LocalDraftProvider
from app.modules.export_query import ExportQuery, plan_query
from app.modules.export_response import (
    FailureKind,
    ProviderFailure,
    ResponseProvider,
    respond_to_evidence,
)
from app.modules.export_retrieval import (
    ExportRetriever,
    RetrievalCancelled,
    RetrievalDeadline,
    RetrievalStore,
    VectorWorker,
    remaining,
)
from app.modules.ingestion import IngestionError
from app.modules.products import service
from app.schemas.export_consultant import ConsultantQuery, ProductContextRequest
from app.schemas.export_response import (
    Article1Response,
    PredefinedResponse,
    VerifiedProductContext,
)
from app.schemas.product import TextileCategory, TextileCraft, canonical_id

OWNER_LIMIT = 6
OWNER_WINDOW = 60
MAX_OWNERS = 128
TEXTILE_CATEGORIES = frozenset(get_args(TextileCategory))
TEXTILE_CRAFTS = frozenset(get_args(TextileCraft))
GetProfilePool = Callable[[], Awaitable[AsyncConnectionPool[Connection]]]


class QueryQuota:
    """Bounded per-process admission for already-verified owners."""

    def __init__(self):
        self.attempts: dict[UUID, deque[float]] = {}
        self.active: set[UUID] = set()

    @asynccontextmanager
    async def enter(self, owner: UUID) -> AsyncIterator[None]:
        now = perf_counter()
        for key, attempts in list(self.attempts.items()):
            while attempts and attempts[0] <= now - OWNER_WINDOW:
                attempts.popleft()
            if not attempts and key not in self.active:
                del self.attempts[key]
        attempts = self.attempts.get(owner)
        if owner in self.active or (
            attempts is not None and len(attempts) >= OWNER_LIMIT
        ):
            raise service.ProductError(
                429, "RATE_LIMITED", "Please wait before trying again."
            )
        if attempts is None:
            if len(self.attempts) >= MAX_OWNERS:
                raise service.ProductError(
                    503, "SERVICE_UNAVAILABLE", "The assessment service is busy."
                )
            attempts = self.attempts[owner] = deque()
        attempts.append(now)
        self.active.add(owner)
        try:
            yield
        finally:
            self.active.remove(owner)


class AssessmentBusy(Exception):
    pass


class RestrictedAssessment:
    """One short-lived restricted connection and one active evidence job."""

    def __init__(self, worker: VectorWorker | None = None, *, password: SecretStr):
        self.worker = worker
        self._password = password
        self._slot = Lock()

    async def assess(
        self,
        query: EvidenceRequest,
        product: ConfirmedProduct | None,
        deadline: float,
        cancelled: Event,
    ) -> EvidenceDecision:
        # Reserve on the event loop before entering the thread pool. Keep the
        # reservation until the synchronous connection and its transaction close.
        if not self._slot.acquire(blocking=False):
            raise AssessmentBusy()
        task = asyncio.create_task(
            asyncio.to_thread(self._assess, query, product, deadline, cancelled)
        )
        task.add_done_callback(self._finished)
        # A cancelled caller releases its request without releasing the slot
        # until the thread has closed its connection.
        return await asyncio.shield(task)

    def _finished(self, task: asyncio.Task[EvidenceDecision]) -> None:
        self._slot.release()
        if not task.cancelled():
            task.exception()

    def _assess(
        self,
        query: EvidenceRequest,
        product: ConfirmedProduct | None,
        deadline: float,
        cancelled: Event,
    ) -> EvidenceDecision:
        remaining(deadline, cancelled.is_set)
        with closing(connect_reader(self._password)) as connection:
            remaining(deadline, cancelled.is_set)
            retriever = ExportRetriever(RetrievalStore(connection), self.worker)
            return ExportEvidenceDecider(retriever).assess(
                query, product, deadline=deadline, cancelled=cancelled.is_set
            )

    def article_text(
        self, source: SelectedEvidence, deadline: float, cancelled: Event
    ) -> str:
        remaining(deadline, cancelled.is_set)
        with (
            closing(connect_reader(self._password)) as connection,
            connection.transaction(),
        ):
            connection.execute(
                "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY"
            )
            connection.execute("SET LOCAL transaction_timeout = '2s'")
            parents = RetrievalStore(connection).parents(deadline, cancelled.is_set)
            parent = parents.get((source.version_id, source.chunk_id))
            if parent is None or parent.document_id != source.document_id:
                raise GenerationRejected("withdrawn")
            return parent.text_content


@dataclass(frozen=True)
class OwnerSnapshot:
    business_id: UUID
    product: ConfirmedProduct | None


async def owner_snapshot(
    get_pool: GetProfilePool, owner: UUID, target: ProductContextRequest | None
) -> OwnerSnapshot:
    async with profile_transaction(
        await get_pool(), owner, read_only=True
    ) as connection:
        business = await service.business(connection, owner, lock=False)
        if target is None:
            return OwnerSnapshot(business, None)

        product_id = canonical_id(target.product_id)
        row = await service.owned_product_context(connection, business, product_id)
        if row["revision"] != target.expected_revision:
            raise revision_conflict()
        # Broader catalogue codes do not widen the qualified textile scope.
        # Owner-entered classifications do not establish regulatory facts.
        product = ConfirmedProduct(
            product_id=product_id,
            revision=row["revision"],
            category="textile"
            if row["category"] in TEXTILE_CATEGORIES
            and row["craft_type"] in TEXTILE_CRAFTS
            else None,
        )
        return OwnerSnapshot(business, product)


def revision_conflict():
    return service.conflict(
        "PRODUCT_VERSION_CONFLICT", "The product changed. Refresh it and try again."
    )


async def consult(
    query: ConsultantQuery,
    owner: UUID,
    request_id: UUID,
    deadline: float,
    cancelled: Event,
    *,
    get_pool: GetProfilePool,
    assessment: RestrictedAssessment,
    provider: ResponseProvider,
    recheck_identity: Callable[[], Awaitable[UUID]],
    local_draft: LocalDraftProvider | None = None,
) -> PredefinedResponse | Article1Response | ProviderFailure:
    evidence_request = query.evidence_request()

    def unavailable(kind: FailureKind) -> ProviderFailure:
        language = plan_query(
            ExportQuery(
                question=evidence_request.question,
                response_language=evidence_request.response_language,
            )
        ).response_language
        return ProviderFailure(kind, language)

    try:
        remaining(deadline, cancelled.is_set)
        first = await owner_snapshot(get_pool, owner, query.product_context)
        decision = await assessment.assess(
            evidence_request, first.product, deadline, cancelled
        )
        remaining(deadline, cancelled.is_set)
        source = (
            approved_parent(decision)
            if local_draft is not None and query.product_context is None
            else None
        )
        if source is not None and local_draft is not None:
            text = await asyncio.to_thread(
                assessment.article_text, source, deadline, cancelled
            )
            # Leave time for the independent owner and evidence rechecks.
            rendered = await generate(
                local_draft, decision, source, text, request_id, deadline - 3
            )
            validated = rendered
        else:
            rendered = respond_to_evidence(
                decision,
                provider,
                request_id=request_id,
                deadline=deadline,
                cancelled=cancelled.is_set,
            )
            if isinstance(rendered, ProviderFailure):
                if rendered.kind != "generation_unavailable":
                    return rendered
                validated = None
            else:
                validated = validate_predefined(rendered, decision, request_id)

        remaining(deadline, cancelled.is_set)
        if await recheck_identity() != owner:
            raise AdmissionError(401)
        current = await owner_snapshot(get_pool, owner, query.product_context)
        if current != first:
            if first.product is None or current.business_id != first.business_id:
                raise service.missing()
            raise revision_conflict()
        remaining(deadline, cancelled.is_set)
        if validated is None:
            return rendered
        if isinstance(validated, Article1Response) and source is not None:
            fresh = approved_parent(
                await assessment.assess(evidence_request, None, deadline, cancelled)
            )
            if fresh is None or replace(fresh, ranking=None) != replace(
                source, ranking=None
            ):
                return unavailable("generation_unavailable")
            remaining(deadline, cancelled.is_set)
            return validated
        if current.product is not None:
            return validated.model_copy(
                update={
                    "product_context": VerifiedProductContext(
                        product_id=current.product.product_id,
                        revision=current.product.revision,
                    )
                }
            )
        return validated
    except RetrievalCancelled:
        return unavailable("cancelled")
    except RetrievalDeadline:
        return unavailable("deadline")
    except IngestionError:
        return unavailable("permission")
    except (psycopg.Error, OSError):
        return unavailable("retrieval_unavailable")
    except AssessmentBusy:
        return unavailable("service_unavailable")
    except DeliveryRejected:
        return unavailable("invalid_decision")
    except (GenerationRejected, TimeoutError):
        return unavailable("generation_unavailable")
