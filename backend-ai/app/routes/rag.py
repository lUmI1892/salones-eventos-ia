from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request

from app.core.config import Settings
from app.schemas.rag import (
    RagDocument,
    RagSearchResult,
    RagSyncedItem,
    RagSyncRequest,
    RagSyncResponse,
)
from app.services.rag_service import RagService
from app.services.reservations_client import ReservationsAPIError, ReservationsClient


def _verify_api_key(
    request: Request,
    x_internal_api_key: Annotated[str | None, Header(alias="X-Internal-Api-Key")] = None,
) -> None:
    settings: Settings = request.app.state.settings
    if not x_internal_api_key or x_internal_api_key != settings.INTERNAL_API_KEY:
        raise HTTPException(status_code=401, detail="API key interna inválida o ausente")


def _require_rag(request: Request) -> RagService:
    rag: RagService = request.app.state.rag_service
    if not rag.available:
        raise HTTPException(
            status_code=503,
            detail="Servicio RAG no disponible (verifica PostgreSQL con pgvector y la API key de embeddings).",
        )
    return rag


router = APIRouter(prefix="/rag", tags=["RAG"], dependencies=[Depends(_verify_api_key)])


@router.post("/sync", response_model=RagSyncResponse)
async def sync_documents(
    payload: RagSyncRequest,
    rag: RagService = Depends(_require_rag),
) -> RagSyncResponse:
    synced: list[RagSyncedItem] = []
    for doc in payload.documents:
        chunks = await rag.sync_document(doc)
        synced.append(RagSyncedItem(document_id=doc.document_id, chunks=chunks))
    return RagSyncResponse(synced=synced)


@router.post("/sync/from-backend", response_model=RagSyncResponse)
async def sync_from_backend(
    request: Request,
    rag: RagService = Depends(_require_rag),
) -> RagSyncResponse:
    client: ReservationsClient = request.app.state.reservations_client
    try:
        raw_docs = await client.get_knowledge()
    except ReservationsAPIError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    synced: list[RagSyncedItem] = []
    for item in raw_docs:
        doc = RagDocument(**item)
        chunks = await rag.sync_document(doc)
        synced.append(RagSyncedItem(document_id=doc.document_id, chunks=chunks))
    return RagSyncResponse(synced=synced)


@router.delete("/documents/{document_id}")
async def delete_document(
    document_id: str,
    rag: RagService = Depends(_require_rag),
) -> dict:
    deleted = await rag.delete_document(document_id)
    return {"document_id": document_id, "deleted_chunks": deleted}


@router.get("/search", response_model=list[RagSearchResult])
async def search_rag(
    q: str = Query(min_length=1, description="Consulta semántica"),
    salon_id: str | None = Query(default=None),
    k: int = Query(default=4, ge=1, le=20),
    rag: RagService = Depends(_require_rag),
) -> list[RagSearchResult]:
    return await rag.search(query=q, salon_id=salon_id, k=k)

