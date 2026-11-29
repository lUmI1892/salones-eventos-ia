from __future__ import annotations

from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo

from langchain_core.messages import SystemMessage
from langgraph.graph import END, START, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition

from app.agent.prompts import build_system_prompt
from app.agent.state import AgentState
from app.core.config import Settings


def build_llm(settings: Settings) -> Any | None:
    if settings.LLM_PROVIDER == "openai":
        if not settings.OPENAI_API_KEY:
            return None
        from langchain_openai import ChatOpenAI

        return ChatOpenAI(
            model=settings.resolved_llm_model,
            api_key=settings.OPENAI_API_KEY,
            temperature=0.3,
            streaming=True,
        )

    if not settings.GEMINI_API_KEY:
        return None
    from langchain_google_genai import ChatGoogleGenerativeAI

    return ChatGoogleGenerativeAI(
        model=settings.resolved_llm_model,
        google_api_key=settings.GEMINI_API_KEY,
        temperature=0.3,
    )


def _today_iso(timezone_name: str) -> str:
    try:
        tz = ZoneInfo(timezone_name)
    except Exception:
        tz = ZoneInfo("UTC")
    return datetime.now(tz).date().isoformat()


def build_graph(
    llm: Any | None,
    tools: list[Any],
    checkpointer: Any,
    timezone_name: str = "America/Mexico_City",
) -> Any | None:
    if llm is None:
        return None

    llm_with_tools = llm.bind_tools(tools)

    async def agent_node(state: AgentState) -> dict[str, Any]:
        system_msg = SystemMessage(
            content=build_system_prompt(
                today_iso=_today_iso(timezone_name),
                ui_context=state.get("ui_context"),
            )
        )
        messages = [system_msg, *state["messages"]]
        response = await llm_with_tools.ainvoke(messages)
        return {"messages": [response]}

    workflow = StateGraph(AgentState)
    workflow.add_node("agent", agent_node)
    workflow.add_node("tools", ToolNode(tools))

    workflow.add_edge(START, "agent")
    workflow.add_conditional_edges("agent", tools_condition)
    workflow.add_edge("tools", "agent")

    return workflow.compile(checkpointer=checkpointer)

