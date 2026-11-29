from __future__ import annotations

from typing import Any

from langgraph.graph import MessagesState


class AgentState(MessagesState):

    ui_context: dict[str, Any] | None = None

