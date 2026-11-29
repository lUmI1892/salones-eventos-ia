from __future__ import annotations

from pydantic import BaseModel, Field


class RagDocument(BaseModel):
    document_id: str = Field(min_length=1)
    salon_id: str | int | None = None
    tipo: str = "politicas"
    titulo: str = Field(min_length=1)
    contenido: str = Field(min_length=1)


class RagSyncRequest(BaseModel):
    documents: list[RagDocument] = Field(min_length=1)


class RagSyncedItem(BaseModel):
    document_id: str
    chunks: int


class RagSyncResponse(BaseModel):
    synced: list[RagSyncedItem]


class RagSearchResult(BaseModel):
    document_id: str
    salon_id: str | int | None = None
    tipo: str
    titulo: str
    contenido: str
    score: float | None = None

