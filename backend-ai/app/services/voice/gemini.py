from __future__ import annotations

import asyncio
import base64
import contextlib
import logging
import uuid
from typing import Any

from app.agent.prompts import build_voice_prompt
from app.services.voice.base import VoiceBridge, today_iso

logger = logging.getLogger(__name__)


class GeminiLiveBridge(VoiceBridge):
    provider_name = "gemini"
    input_sample_rate = 16000
    output_sample_rate = 24000

    def __init__(self, **kwargs: Any) -> None:
        super().__init__(**kwargs)
        self._stack = contextlib.AsyncExitStack()
        self._session: Any = None
        self._recv_task: asyncio.Task[None] | None = None
        self._speaking = False
        self._tool_in_progress = False
        self._reconnecting = False
        self._reconnect_attempts = 0
        self._max_reconnect_attempts = 3

    async def start(self) -> None:
        if not self._settings.GEMINI_API_KEY:
            raise RuntimeError("GEMINI_API_KEY no configurada para voz en tiempo real.")

        await self._open_session()
        self._recv_task = asyncio.create_task(self._receive_loop())
        await self._emit({"type": "AGENT_STATUS", "status": "listening"})

    async def _open_session(self) -> None:
        from google import genai
        from google.genai import types

        client = genai.Client(
            api_key=self._settings.GEMINI_API_KEY,
            http_options={"api_version": "v1beta"},
        )
        declarations = [
            types.FunctionDeclaration(
                name=spec["name"],
                description=spec["description"],
                parameters_json_schema=spec["parameters"],
            )
            for spec in self._tool_specs
        ]
        prompt = build_voice_prompt(
            today_iso=today_iso(self._settings.TIMEZONE),
            history_summary=self._history_summary,
        )
        config = types.LiveConnectConfig(
            response_modalities=["AUDIO"],
            system_instruction=prompt,
            tools=[types.Tool(function_declarations=declarations)] if declarations else None,
            input_audio_transcription=types.AudioTranscriptionConfig(),
            output_audio_transcription=types.AudioTranscriptionConfig(),
        )

        self._stack = contextlib.AsyncExitStack()
        self._session = await self._stack.enter_async_context(
            client.aio.live.connect(
                model=self._settings.resolved_gemini_live_model,
                config=config,
            )
        )

    async def _reopen_session(self) -> None:
        self._reconnecting = True
        try:
            with contextlib.suppress(Exception):
                await self._stack.aclose()
            self._session = None
            self._speaking = False
            self._tool_in_progress = False
            await self._open_session()
        finally:
            self._reconnecting = False

    async def send_audio(self, b64_pcm16: str) -> None:
        if (
            self._closed
            or self._session is None
            or self._tool_in_progress
            or self._reconnecting
        ):
            return
        from google.genai import types

        raw_bytes = base64.b64decode(b64_pcm16)
        if not raw_bytes:
            return
        try:
            await self._session.send_realtime_input(
                audio=types.Blob(data=raw_bytes, mime_type=f"audio/pcm;rate={self.input_sample_rate}")
            )
        except Exception as exc:
            logger.debug("No se pudo enviar audio a Gemini Live: %s", exc)

    async def send_text_context(self, text: str) -> None:
        if self._closed or self._session is None or self._reconnecting or not text.strip():
            return
        try:
            await self._session.send_realtime_input(text=text)
        except Exception as exc:
            logger.debug("No se pudo enviar contexto de texto a Gemini Live: %s", exc)

    async def interrupt(self) -> None:
        self._speaking = False
        await self._emit({"type": "INTERRUPTED"})
        await self._emit({"type": "AGENT_STATUS", "status": "listening"})

    async def _handle_server_content(
        self,
        server_content: Any,
        user_msg_id: str,
        assistant_msg_id: str,
        user_buf: list[str],
        assistant_buf: list[str],
        tool_notes: list[str],
    ) -> tuple[str, str]:
        if getattr(server_content, "interrupted", False):
            self._speaking = False
            await self._emit({"type": "INTERRUPTED"})
            await self._emit({"type": "AGENT_STATUS", "status": "listening"})

        input_tx = getattr(server_content, "input_transcription", None)
        if input_tx and getattr(input_tx, "text", None):
            chunk = input_tx.text
            user_buf.append(chunk)
            await self._emit_text_delta(user_msg_id, "user", chunk, False)

        output_tx = getattr(server_content, "output_transcription", None)
        if output_tx and getattr(output_tx, "text", None):
            chunk = output_tx.text
            assistant_buf.append(chunk)
            await self._emit_text_delta(assistant_msg_id, "assistant", chunk, False)

        model_turn = getattr(server_content, "model_turn", None)
        if model_turn and getattr(model_turn, "parts", None):
            for part in model_turn.parts:
                inline = getattr(part, "inline_data", None)
                if inline and getattr(inline, "data", None):
                    if not self._speaking:
                        self._speaking = True
                        await self._emit({"type": "AGENT_STATUS", "status": "speaking"})
                    raw = inline.data
                    b64_out = (
                        base64.b64encode(raw).decode("ascii")
                        if isinstance(raw, (bytes, bytearray))
                        else str(raw)
                    )
                    await self._emit(
                        {
                            "type": "AUDIO_RESPONSE",
                            "data": b64_out,
                            "sample_rate": self.output_sample_rate,
                        }
                    )

        if getattr(server_content, "turn_complete", False):
            self._speaking = False
            user_text = "".join(user_buf).strip()
            assistant_text = "".join(assistant_buf).strip()
            if user_text:
                await self._emit_text_delta(user_msg_id, "user", "", True)
            if assistant_text:
                await self._emit_text_delta(assistant_msg_id, "assistant", "", True)
            if user_text or assistant_text:
                await self._on_turn_complete(user_text, assistant_text, list(tool_notes))
            user_msg_id = str(uuid.uuid4())
            assistant_msg_id = str(uuid.uuid4())
            user_buf.clear()
            assistant_buf.clear()
            tool_notes.clear()
            self._reconnect_attempts = 0
            await self._emit({"type": "AGENT_STATUS", "status": "listening"})

        return user_msg_id, assistant_msg_id

    async def _receive_loop(self) -> None:
        from google.genai import types

        user_msg_id = str(uuid.uuid4())
        assistant_msg_id = str(uuid.uuid4())
        user_buf: list[str] = []
        assistant_buf: list[str] = []
        tool_notes: list[str] = []

        try:
            while not self._closed and self._session is not None:
                async for msg in self._session.receive():
                    if self._closed:
                        break

                    server_content = getattr(msg, "server_content", None)
                    if server_content is not None:
                        user_msg_id, assistant_msg_id = await self._handle_server_content(
                            server_content,
                            user_msg_id,
                            assistant_msg_id,
                            user_buf,
                            assistant_buf,
                            tool_notes,
                        )

                    tool_call = getattr(msg, "tool_call", None)
                    if tool_call and getattr(tool_call, "function_calls", None):
                        await self._emit({"type": "AGENT_STATUS", "status": "searching"})
                        self._tool_in_progress = True
                        try:
                            responses: list[types.FunctionResponse] = []
                            for fc in tool_call.function_calls:
                                args = dict(fc.args or {})
                                result = await self._toolkit.execute(fc.name, args)
                                if result.get("ui_event"):
                                    await self._emit(result["ui_event"])
                                tool_notes.append(f"{fc.name}: {result['llm_summary']}")
                                responses.append(
                                    types.FunctionResponse(
                                        id=fc.id,
                                        name=fc.name,
                                        response={"result": result["llm_summary"]},
                                    )
                                )
                            await self._session.send_tool_response(function_responses=responses)
                        finally:
                            self._tool_in_progress = False
        except asyncio.CancelledError:
            pass
        except Exception as exc:
            if self._closed:
                return
            if self._reconnect_attempts < self._max_reconnect_attempts:
                self._reconnect_attempts += 1
                logger.warning(
                    "Sesión Gemini Live cerrada (%s). Reconectando (%d/%d)...",
                    exc,
                    self._reconnect_attempts,
                    self._max_reconnect_attempts,
                )
                try:
                    await asyncio.sleep(0.3 * self._reconnect_attempts)
                    await self._reopen_session()
                except Exception as reopen_exc:
                    logger.warning("Fallo al reconectar Gemini Live: %s", reopen_exc)
                else:
                    self._recv_task = asyncio.create_task(self._receive_loop())
                    await self._emit({"type": "AGENT_STATUS", "status": "listening"})
                    return
            if not self._closed:
                self._closed = True
                logger.exception("Error en recepción de Gemini Live")
                await self._emit({"type": "ERROR", "message": f"Sesión de voz interrumpida: {exc}"})
                await self._emit({"type": "AGENT_STATUS", "status": "idle"})

    async def close(self) -> None:
        self._closed = True
        if self._recv_task is not None:
            self._recv_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._recv_task
            self._recv_task = None
        await self._stack.aclose()
        self._session = None

