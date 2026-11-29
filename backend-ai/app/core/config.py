from __future__ import annotations

from functools import lru_cache
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_PLACEHOLDER_KEYS = {
    "",
    "tu_api_key_de_gemini",
    "tu_api_key_de_openai",
}


class Settings(BaseSettings):

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    AI_DATABASE_URL: str = "postgresql://admin:password_seguro@localhost:5432/ai_concierge"
    RESERVATIONS_API_URL: str = "http://localhost:3000/api/v1"
    INTERNAL_API_KEY: str = "clave_secreta_compartida_entre_backends"
    RESERVATIONS_API_EMAIL: str | None = None
    RESERVATIONS_API_PASSWORD: str | None = None

    VOICE_PROVIDER: Literal["gemini", "openai"] = "gemini"
    LLM_PROVIDER: Literal["gemini", "openai"] = "gemini"
    GEMINI_API_KEY: str | None = None
    OPENAI_API_KEY: str | None = None

    LLM_MODEL: str = ""
    EMBEDDING_MODEL: str = ""
    GEMINI_LIVE_MODEL: str = ""
    OPENAI_REALTIME_MODEL: str = "gpt-realtime"

    RAG_COLLECTION: str = "salones_knowledge"
    HTTP_TIMEOUT_SECONDS: float = 5.0
    CACHE_TTL_SECONDS: int = 60
    TIMEZONE: str = "America/La_Paz"
    CORS_ORIGINS: str = "http://localhost:5173"

    @field_validator("GEMINI_API_KEY", "OPENAI_API_KEY", mode="before")
    @classmethod
    def _clean_api_key(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if cleaned in _PLACEHOLDER_KEYS:
            return None
        return cleaned

    @property
    def cors_origins_list(self) -> list[str]:
        origins = [item.strip() for item in self.CORS_ORIGINS.split(",") if item.strip()]
        return origins or ["http://localhost:5173"]

    @property
    def sqlalchemy_url(self) -> str:
        url = self.AI_DATABASE_URL
        if url.startswith("postgresql+psycopg://"):
            return url
        if url.startswith("postgresql://"):
            return "postgresql+psycopg://" + url[len("postgresql://") :]
        if url.startswith("postgres://"):
            return "postgresql+psycopg://" + url[len("postgres://") :]
        return url

    @property
    def resolved_llm_model(self) -> str:
        if self.LLM_MODEL.strip():
            return self.LLM_MODEL.strip()
        return "gemini-3.5-flash-lite" if self.LLM_PROVIDER == "gemini" else "gpt-4.1-mini"

    @property
    def resolved_embedding_model(self) -> str:
        if self.EMBEDDING_MODEL.strip():
            return self.EMBEDDING_MODEL.strip()
        return (
            "models/gemini-embedding-001"
            if self.LLM_PROVIDER == "gemini"
            else "text-embedding-3-small"
        )

    @property
    def resolved_gemini_live_model(self) -> str:
        if self.GEMINI_LIVE_MODEL.strip():
            return self.GEMINI_LIVE_MODEL.strip()
        return "gemini-3.8-live"


@lru_cache
def get_settings() -> Settings:
    return Settings()

