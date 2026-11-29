from __future__ import annotations

from typing import Any

from app.agent.tools import ToolKit
from app.core.config import Settings
from app.services.voice.base import EmitFn, TurnCompleteFn, VoiceBridge
from app.services.voice.gemini import GeminiLiveBridge
from app.services.voice.openai import OpenAIRealtimeBridge


def create_voice_bridge(
    settings: Settings,
    toolkit: ToolKit,
    lc_tools: list[Any],
    emit: EmitFn,
    on_turn_complete: TurnCompleteFn,
    history_summary: str = "",
) -> VoiceBridge:
    if settings.VOICE_PROVIDER == "openai":
        if not settings.OPENAI_API_KEY:
            raise RuntimeError(
                "VOICE_PROVIDER='openai', pero falta OPENAI_API_KEY en la configuración."
            )
        return OpenAIRealtimeBridge(
            settings=settings,
            toolkit=toolkit,
            lc_tools=lc_tools,
            emit=emit,
            on_turn_complete=on_turn_complete,
            history_summary=history_summary,
        )

    if not settings.GEMINI_API_KEY:
        raise RuntimeError(
            "VOICE_PROVIDER='gemini', pero falta GEMINI_API_KEY en la configuración."
        )
    return GeminiLiveBridge(
        settings=settings,
        toolkit=toolkit,
        lc_tools=lc_tools,
        emit=emit,
        on_turn_complete=on_turn_complete,
        history_summary=history_summary,
    )

