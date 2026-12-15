from datetime import datetime
from typing import Literal
from uuid import UUID

from app.modules.knowledge_embeddings import Language
from app.schemas.export_response import (
    Article1Response,
    PredefinedResponse,
    PredefinedStatus,
    ResponseModel,
)


class HistoryItem(ResponseModel):
    id: UUID
    language: Language
    status: PredefinedStatus | Literal["answered"]
    created_at: datetime
    expires_at: datetime


class HistoryPage(ResponseModel):
    items: tuple[HistoryItem, ...]
    next_cursor: UUID | None


class HistoryDetail(ResponseModel):
    item: HistoryItem
    response: Article1Response | PredefinedResponse | None
