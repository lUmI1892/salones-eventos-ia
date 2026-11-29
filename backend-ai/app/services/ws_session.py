from __future__ import annotations

import asyncio
import contextlib
import logging
import uuid
from typing import Any, Awaitable, Callable

from fastapi import WebSocket, WebSocketDisconnect
from langchain_core.messages import AIMessage, HumanMessage

from app.schemas.events import UIUserActionIn
from app.services.voice_bridge import VoiceBridge, create_voice_bridge

logger = logging.getLogger(__name__)


def extract_text_from_content(content: Any) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts: list[str] = []
        for item in content:
            if isinstance(item, str):
                parts.append(item)
            elif isinstance(item, dict) and "text" in item:
                parts.append(str(item["text"]))
        return "".join(parts)
    return ""


class SessionController:
    def __init__(self, ws: WebSocket, thread_id: str, app_state: Any) -> None:
        self.ws = ws
        self.thread_id = thread_id
        self.app_state = app_state
        self.send_lock = asyncio.Lock()
        self.voice_lock = asyncio.Lock()
        self.ui_context: dict[str, Any] = {"view": "HOME_RACK"}
        self.job_queue: asyncio.Queue[Callable[[], Awaitable[None]]] = asyncio.Queue()
        self.worker_task: asyncio.Task[None] | None = None
        self.voice_bridge: VoiceBridge | None = None
        self._greeted: bool = False

    async def send_json(self, payload: dict[str, Any]) -> None:
        async with self.send_lock:
            with contextlib.suppress(WebSocketDisconnect, RuntimeError):
                await self.ws.send_json(payload)

    async def _send_text_delta(
        self,
        message_id: str,
        text: str,
        final: bool,
        role: str = "assistant",
    ) -> None:
        await self.send_json(
            {
                "type": "TEXT_DELTA",
                "message_id": message_id,
                "role": role,
                "text": text,
                "source": "text",
                "final": final,
            }
        )

    def start_worker(self) -> None:
        self.worker_task = asyncio.create_task(self._worker_loop())

    async def _worker_loop(self) -> None:
        try:
            while True:
                job = await self.job_queue.get()
                try:
                    await job()
                except Exception:
                    logger.exception("Error ejecutando tarea en sesión %s", self.thread_id)
                finally:
                    self.job_queue.task_done()
        except asyncio.CancelledError:
            pass

    async def enqueue(self, coro_factory: Callable[[], Awaitable[None]]) -> None:
        await self.job_queue.put(coro_factory)

    def _update_context_from_ui_event(self, ui_event: dict[str, Any] | None) -> None:
        if not ui_event:
            return
        self.ui_context["view"] = ui_event.get("view")
        payload = ui_event.get("payload") or {}
        venue = payload.get("venue")
        if isinstance(venue, dict):
            self.ui_context["salon_id"] = venue.get("id")
            self.ui_context["salon_nombre"] = venue.get("nombre")
        elif ui_event.get("view") == "HOME_RACK":
            self.ui_context.pop("salon_id", None)
            self.ui_context.pop("salon_nombre", None)
            venues = payload.get("venues") or []
            if isinstance(venues, list) and venues:
                self.ui_context["venues_summary"] = "\n".join(
                    f"- {v.get('nombre', '')} ({v.get('sucursal', '')}, {v.get('capacidad_min', 0)}-{v.get('capacidad_max', 0)} pers.)"
                    for v in venues
                    if isinstance(v, dict)
                )

    async def _emit_from_voice(self, payload: dict[str, Any]) -> None:
        if payload.get("type") == "UI_UPDATE":
            self._update_context_from_ui_event(payload)
        await self.send_json(payload)

    async def send_initial_rack(self) -> None:
        result = await self.app_state.toolkit.listar_salones()
        if result.get("ui_event"):
            self._update_context_from_ui_event(result["ui_event"])
            await self.send_json(result["ui_event"])
        else:
            await self.send_json({"type": "ERROR", "message": result["llm_summary"]})

    async def run_text_turn(self, text: str) -> None:
        graph = self.app_state.graph
        if graph is None:
            await self._send_text_delta(
                str(uuid.uuid4()),
                (
                    "El modelo de lenguaje no está configurado todavía (falta GEMINI_API_KEY "
                    "u OPENAI_API_KEY en backend-ai/.env). Mientras tanto puedes navegar "
                    "por los salones haciendo clic directamente en la pantalla."
                ),
                True,
            )
            await self.send_json({"type": "AGENT_STATUS", "status": "idle"})
            return

        await self.send_json({"type": "AGENT_STATUS", "status": "thinking"})
        config = {"configurable": {"thread_id": self.thread_id}}
        assistant_msg_id = str(uuid.uuid4())
        searching_sent = False
        sent_any_text = False

        try:
            async for mode, chunk in graph.astream(
                {
                    "messages": [HumanMessage(content=text)],
                    "ui_context": dict(self.ui_context),
                },
                config,
                stream_mode=["messages", "updates"],
            ):
                if mode == "messages":
                    msg_chunk, metadata = chunk
                    if metadata.get("langgraph_node") == "agent":
                        text_piece = extract_text_from_content(getattr(msg_chunk, "content", ""))
                        if text_piece:
                            sent_any_text = True
                            await self._send_text_delta(assistant_msg_id, text_piece, False)
                        has_tool_call = bool(
                            getattr(msg_chunk, "tool_call_chunks", None)
                            or getattr(msg_chunk, "tool_calls", None)
                        )
                        if has_tool_call and not searching_sent:
                            searching_sent = True
                            await self.send_json({"type": "AGENT_STATUS", "status": "searching"})
                elif mode == "updates":
                    tools_update = chunk.get("tools") if isinstance(chunk, dict) else None
                    if isinstance(tools_update, dict):
                        searching_sent = False
                        for tool_msg in tools_update.get("messages", []):
                            artifact = getattr(tool_msg, "artifact", None)
                            if isinstance(artifact, dict) and artifact.get("type") == "UI_UPDATE":
                                self._update_context_from_ui_event(artifact)
                                await self.send_json(artifact)

            if sent_any_text:
                await self._send_text_delta(assistant_msg_id, "", True)
        except Exception as exc:
            logger.exception("Error procesando turno de texto en thread %s", self.thread_id)
            await self.send_json(
                {"type": "ERROR", "message": f"Error al procesar tu consulta: {exc}"}
            )
        finally:
            await self.send_json({"type": "AGENT_STATUS", "status": "idle"})

        if self.voice_bridge is not None:
            with contextlib.suppress(Exception):
                await self.voice_bridge.send_text_context(
                    f"(El usuario escribió en el chat: {text})"
                )

    async def _build_history_summary(self) -> str:
        graph = self.app_state.graph
        if graph is None:
            return ""
        try:
            snapshot = await graph.aget_state({"configurable": {"thread_id": self.thread_id}})
            messages = (snapshot.values or {}).get("messages", [])[-10:]
        except Exception:
            return ""

        lines: list[str] = []
        for msg in messages:
            if isinstance(msg, HumanMessage):
                txt = extract_text_from_content(msg.content).strip()
                if txt:
                    lines.append(f"Usuario: {txt}")
            elif isinstance(msg, AIMessage):
                txt = extract_text_from_content(msg.content).strip()
                if txt:
                    lines.append(f"Asistente: {txt}")
        return "\n".join(lines)

    async def _persist_voice_turn(
        self,
        user_text: str,
        assistant_text: str,
        tool_notes: list[str],
    ) -> None:
        graph = self.app_state.graph
        if graph is None:
            return
        new_messages: list[Any] = []
        if user_text.strip():
            new_messages.append(HumanMessage(content=user_text.strip()))
        combined_assistant = assistant_text.strip()
        if tool_notes and combined_assistant:
            combined_assistant = f"{combined_assistant}\n[Herramientas consultadas: {'; '.join(tool_notes)}]"
        elif tool_notes and not combined_assistant:
            combined_assistant = f"[Herramientas consultadas: {'; '.join(tool_notes)}]"
        if combined_assistant:
            new_messages.append(AIMessage(content=combined_assistant))
        if not new_messages:
            return

        async def _save() -> None:
            with contextlib.suppress(Exception):
                await graph.aupdate_state(
                    {"configurable": {"thread_id": self.thread_id}},
                    {"messages": new_messages, "ui_context": dict(self.ui_context)},
                    as_node="agent",
                )

        await self.enqueue(_save)

    async def ensure_voice_started(self) -> VoiceBridge | None:
        async with self.voice_lock:
            if self.voice_bridge is not None:
                if self.voice_bridge.is_active:
                    return self.voice_bridge
                await self.voice_bridge.close()
                self.voice_bridge = None
            history = await self._build_history_summary()
            bridge = create_voice_bridge(
                settings=self.app_state.settings,
                toolkit=self.app_state.toolkit,
                lc_tools=self.app_state.lc_tools,
                emit=self._emit_from_voice,
                on_turn_complete=self._persist_voice_turn,
                history_summary=history,
            )
            await bridge.start()
            self.voice_bridge = bridge
            await self.send_json(
                {
                    "type": "VOICE_READY",
                    "provider": bridge.provider_name,
                    "input_sample_rate": bridge.input_sample_rate,
                    "output_sample_rate": bridge.output_sample_rate,
                }
            )
            return bridge

    async def send_welcome_greeting(self, bridge: VoiceBridge | None) -> None:
        if self._greeted:
            return
        self._greeted = True

        if bridge is not None and bridge.is_active:
            prompt = (
                "El usuario acaba de iniciar la sesión. Salúdalo de manera cálida, "
                "amigable y breve en español, dale la bienvenida a Elianne Salón de Eventos "
                "y hazle saber que ya estás listo para ayudarle con salones, paquetes, "
                "disponibilidad, precios o galerías."
            )
            with contextlib.suppress(Exception):
                await bridge.send_greeting(prompt)
                return

        await self._send_text_delta(
            str(uuid.uuid4()),
            (
                "¡Hola! Bienvenido a Elianne Salón de Eventos. "
                "Ya estoy listo para ayudarte: puedes preguntarme por salones, "
                "paquetes, disponibilidad o galerías cuando quieras."
            ),
            True,
        )

    async def stop_voice(self) -> None:
        async with self.voice_lock:
            if self.voice_bridge is not None:
                await self.voice_bridge.close()
                self.voice_bridge = None
            await self.send_json({"type": "AGENT_STATUS", "status": "idle"})

    async def handle_ui_action(self, action: UIUserActionIn) -> None:
        if action.salon_id is not None:
            self.ui_context["salon_id"] = action.salon_id
        if action.view is not None:
            self.ui_context["view"] = action.view

        toolkit = self.app_state.toolkit
        result: dict[str, Any] | None = None

        if action.action == "SELECT_VENUE" and action.salon_id is not None:
            result = await toolkit.select_venue(action.salon_id)
        elif action.action == "OPEN_VENUE_DETAILS" and action.salon_id is not None:
            result = await toolkit.open_venue_details(action.salon_id)
        elif action.action == "OPEN_MAP":
            result = await toolkit.open_map(action.salon_id)
        elif action.action == "OPEN_PACKAGES":
            result = await toolkit.open_packages(action.salon_id)
        elif action.action == "OPEN_GALLERY":
            target_salon = (
                action.salon_id
                if action.salon_id is not None
                else self.ui_context.get("salon_id")
            )
            result = await toolkit.open_gallery_by_id(
                salon_id=target_salon,
                category=action.category,
            )
        elif action.action == "BACK_HOME":
            result = await toolkit.listar_salones()

        if result and result.get("ui_event"):
            self._update_context_from_ui_event(result["ui_event"])
            await self.send_json(result["ui_event"])

        if self.voice_bridge is not None and result and result.get("llm_summary"):
            with contextlib.suppress(Exception):
                await self.voice_bridge.send_text_context(
                    f"(Acción en pantalla: {result['llm_summary']})"
                )

    async def cleanup(self) -> None:
        await self.stop_voice()
        if self.worker_task is not None:
            self.worker_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self.worker_task
            self.worker_task = None

