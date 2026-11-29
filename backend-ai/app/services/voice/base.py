from __future__ import annotations

from abc import ABC, abstractmethod
from datetime import datetime
from typing import Any, Awaitable, Callable
from zoneinfo import ZoneInfo

from langchain_core.utils.function_calling import convert_to_openai_tool

from app.agent.tools import ToolKit
from app.core.config import Settings

EmitFn = Callable[[dict[str, Any]], Awaitable[None]]
TurnCompleteFn = Callable[[str, str, list[str]], Awaitable[None]]


def extract_tool_specs(lc_tools: list[Any]) -> list[dict[str, Any]]:
    specs: list[dict[str, Any]] = []
    for lc_tool in lc_tools:
        fn = convert_to_openai_tool(lc_tool)["function"]
        params = fn.get("parameters") or {"type": "object", "properties": {}}
        if "type" not in params:
            params["type"] = "object"
        specs.append(
            {
                "name": fn["name"],
                "description": fn.get("description", ""),
                "parameters": params,
            }
        )
    return specs


def today_iso(timezone_name: str) -> str:
    try:
        tz = ZoneInfo(timezone_name)
    except Exception:
        tz = ZoneInfo("UTC")
    return datetime.now(tz).date().isoformat()


class VoiceBridge(ABC):
    provider_name: str
    input_sample_rate: int
    output_sample_rate: int

    def __init__(
        self,
        settings: Settings,
        toolkit: ToolKit,
        lc_tools: list[Any],
        emit: EmitFn,
        on_turn_complete: TurnCompleteFn,
        history_summary: str = "",
    ) -> None:
        self._settings = settings
        self._toolkit = toolkit
        self._tool_specs = extract_tool_specs(lc_tools)
        self._emit = emit
        self._on_turn_complete = on_turn_complete
        self._history_summary = history_summary
        self._closed = False

    @property
    def is_active(self) -> bool:
        return not self._closed

    async def _emit_text_delta(
        self,
        message_id: str,
        role: str,
        text: str,
        final: bool,
    ) -> None:
        await self._emit(
            {
                "type": "TEXT_DELTA",
                "message_id": message_id,
                "role": role,
                "text": text,
                "source": "voice",
                "final": final,
            }
        )

    @abstractmethod
    async def start(self) -> None:
        pass

    @abstractmethod
    async def send_audio(self, b64_pcm16: str) -> None:
        pass

    @abstractmethod
    async def send_text_context(self, text: str) -> None:
        pass

    async def send_greeting(self, prompt: str) -> None:
        await self.send_text_context(prompt)

    @abstractmethod
    async def interrupt(self) -> None:
        pass

    @abstractmethod
    async def close(self) -> None:
        pass

