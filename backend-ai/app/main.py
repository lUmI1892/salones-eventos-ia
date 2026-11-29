from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from langgraph.checkpoint.memory import MemorySaver
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

from app.agent.graph import build_graph, build_llm
from app.agent.tools import ToolKit, build_langchain_tools
from app.core.config import Settings, get_settings
from app.routes.rag import router as rag_router
from app.routes.ws import router as ws_router
from app.services.rag_service import RagService
from app.services.reservations_client import ReservationsClient

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


def create_app(override_state: dict[str, Any] | None = None) -> FastAPI:

    @asynccontextmanager
    async def lifespan(fastapi_app: FastAPI):
        if override_state is not None:
            for key, value in override_state.items():
                setattr(fastapi_app.state, key, value)
            yield
            return

        settings: Settings = get_settings()
        reservations_client = ReservationsClient(
            base_url=settings.RESERVATIONS_API_URL,
            api_key=settings.INTERNAL_API_KEY,
            email=settings.RESERVATIONS_API_EMAIL,
            password=settings.RESERVATIONS_API_PASSWORD,
            timezone_name=settings.TIMEZONE,
            timeout=settings.HTTP_TIMEOUT_SECONDS,
            cache_ttl=settings.CACHE_TTL_SECONDS,
        )

        pool: AsyncConnectionPool | None = None
        checkpointer: Any = MemorySaver()
        db_connected = False

        try:
            from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver

            pool = AsyncConnectionPool(
                conninfo=settings.AI_DATABASE_URL,
                max_size=10,
                open=False,
                kwargs={
                    "autocommit": True,
                    "prepare_threshold": 0,
                    "row_factory": dict_row,
                },
            )
            await pool.open(wait=True, timeout=5.0)
            pg_saver = AsyncPostgresSaver(pool)
            await pg_saver.setup()
            checkpointer = pg_saver
            db_connected = True
            logger.info("PostgreSQL y AsyncPostgresSaver inicializados correctamente.")
        except Exception as exc:
            logger.warning(
                "No se pudo conectar a PostgreSQL (%s). Usando MemorySaver y deshabilitando RAG.",
                exc,
            )
            if pool is not None:
                try:
                    await pool.close()
                except Exception:
                    pass
                pool = None
            checkpointer = MemorySaver()
            db_connected = False

        rag_service = RagService(settings=settings, pool=pool)
        toolkit = ToolKit(client=reservations_client, rag=rag_service)
        lc_tools = build_langchain_tools(toolkit)
        llm = build_llm(settings)
        if llm is None:
            logger.warning(
                "LLM no configurado: define GEMINI_API_KEY u OPENAI_API_KEY en backend-ai/.env."
            )
        graph = build_graph(
            llm=llm,
            tools=lc_tools,
            checkpointer=checkpointer,
            timezone_name=settings.TIMEZONE,
        )

        fastapi_app.state.settings = settings
        fastapi_app.state.reservations_client = reservations_client
        fastapi_app.state.pool = pool
        fastapi_app.state.checkpointer = checkpointer
        fastapi_app.state.rag_service = rag_service
        fastapi_app.state.toolkit = toolkit
        fastapi_app.state.lc_tools = lc_tools
        fastapi_app.state.llm = llm
        fastapi_app.state.graph = graph
        fastapi_app.state.db_connected = db_connected

        try:
            yield
        finally:
            await reservations_client.aclose()
            if pool is not None:
                await pool.close()

    settings = (override_state.get("settings") if override_state else None) or get_settings()
    fastapi_app = FastAPI(
        title="Asistente Interactivo de Salones de Eventos — Backend AI",
        version="1.0.0",
        lifespan=lifespan,
    )
    fastapi_app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    fastapi_app.include_router(ws_router)
    fastapi_app.include_router(rag_router)

    @fastapi_app.get("/health")
    def health() -> dict[str, Any]:
        return {
            "status": "ok",
            "db": bool(getattr(fastapi_app.state, "db_connected", False)),
            "rag": bool(
                getattr(getattr(fastapi_app.state, "rag_service", None), "available", False)
            ),
            "llm": getattr(fastapi_app.state, "llm", None) is not None,
            "voice_provider": fastapi_app.state.settings.VOICE_PROVIDER,
        }

    return fastapi_app


app = create_app()

