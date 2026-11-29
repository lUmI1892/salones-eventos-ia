from __future__ import annotations

import logging
from typing import Any

import psycopg
from langchain_core.documents import Document
from langchain_postgres import PGVector
from langchain_text_splitters import RecursiveCharacterTextSplitter
from psycopg_pool import AsyncConnectionPool

from app.core.config import Settings
from app.schemas.rag import RagDocument, RagSearchResult

logger = logging.getLogger(__name__)


def _build_embeddings(settings: Settings) -> Any | None:
    if settings.LLM_PROVIDER == "openai":
        if not settings.OPENAI_API_KEY:
            return None
        from langchain_openai import OpenAIEmbeddings

        return OpenAIEmbeddings(
            model=settings.resolved_embedding_model,
            api_key=settings.OPENAI_API_KEY,
        )

    if not settings.GEMINI_API_KEY:
        return None
    from langchain_google_genai import GoogleGenerativeAIEmbeddings

    return GoogleGenerativeAIEmbeddings(
        model=settings.resolved_embedding_model,
        google_api_key=settings.GEMINI_API_KEY,
    )


class RagService:

    def __init__(
        self,
        settings: Settings,
        pool: AsyncConnectionPool | None,
    ) -> None:
        self._settings = settings
        self._pool = pool
        self._collection_name = settings.RAG_COLLECTION
        self._splitter = RecursiveCharacterTextSplitter(
            chunk_size=800,
            chunk_overlap=120,
        )
        self._vectorstore: PGVector | None = None
        self.available = False

        if pool is None:
            logger.warning("RAG deshabilitado: no hay conexión activa a PostgreSQL.")
            return

        embeddings = _build_embeddings(settings)
        if embeddings is None:
            logger.warning(
                "RAG deshabilitado: falta API key de embeddings para el proveedor '%s'.",
                settings.LLM_PROVIDER,
            )
            return

        try:
            self._vectorstore = PGVector(
                embeddings=embeddings,
                collection_name=self._collection_name,
                connection=settings.sqlalchemy_url,
                use_jsonb=True,
                async_mode=True,
            )
            self.available = True
            logger.info("Servicio RAG inicializado con colección '%s'.", self._collection_name)
        except Exception as exc:
            logger.warning("No se pudo inicializar PGVector; RAG deshabilitado: %s", exc)
            self._vectorstore = None
            self.available = False

    async def delete_document(self, document_id: str) -> int:
        if self._pool is None:
            raise RuntimeError("Base de datos no disponible para eliminar documentos RAG.")

        async with self._pool.connection() as conn:
            try:
                cur = await conn.execute(
                    """
                    DELETE FROM langchain_pg_embedding
                    WHERE collection_id = (
                        SELECT uuid FROM langchain_pg_collection WHERE name = %s
                    )
                    AND cmetadata->>'document_id' = %s
                    """,
                    (self._collection_name, document_id),
                )
                return cur.rowcount or 0
            except psycopg.errors.UndefinedTable:
                if not conn.autocommit:
                    await conn.rollback()
                return 0

    async def sync_document(self, doc: RagDocument) -> int:
        if not self.available or self._vectorstore is None:
            raise RuntimeError(
                "Servicio RAG no disponible (verifica PostgreSQL/pgvector y la API key)."
            )

        await self.delete_document(doc.document_id)

        chunks = self._splitter.split_text(doc.contenido.strip())
        if not chunks:
            return 0

        salon_meta = doc.salon_id if doc.salon_id is not None else 0
        documents: list[Document] = []
        ids: list[str] = []
        for idx, chunk in enumerate(chunks):
            documents.append(
                Document(
                    page_content=f"{doc.titulo}\n\n{chunk}",
                    metadata={
                        "document_id": doc.document_id,
                        "salon_id": salon_meta,
                        "tipo": doc.tipo,
                        "titulo": doc.titulo,
                        "chunk": idx,
                    },
                )
            )
            ids.append(f"{doc.document_id}::{idx}")

        await self._vectorstore.aadd_documents(documents, ids=ids)
        return len(documents)

    async def search(
        self,
        query: str,
        salon_id: str | int | None = None,
        k: int = 4,
    ) -> list[RagSearchResult]:
        if not self.available or self._vectorstore is None:
            return []

        metadata_filter = {"salon_id": {"$in": [salon_id, 0]}} if salon_id is not None else None
        try:
            matches = await self._vectorstore.asimilarity_search_with_score(
                query,
                k=k,
                filter=metadata_filter,
            )
        except Exception as exc:
            logger.warning("Error durante búsqueda vectorial RAG: %s", exc)
            return []

        results: list[RagSearchResult] = []
        for doc, score in matches:
            meta = doc.metadata or {}
            raw_salon = meta.get("salon_id")
            parsed_salon = None if raw_salon in (None, 0, "0", "") else raw_salon
            results.append(
                RagSearchResult(
                    document_id=str(meta.get("document_id", "")),
                    salon_id=parsed_salon,
                    tipo=str(meta.get("tipo", "general")),
                    titulo=str(meta.get("titulo", "")),
                    contenido=doc.page_content,
                    score=float(score) if score is not None else None,
                )
            )
        return results

