from __future__ import annotations

import asyncio
import contextlib
import json
import logging
import uuid
from typing import Any

from app.agent.prompts import build_voice_prompt
from app.services.voice.base import VoiceBridge, today_iso

logger = logging.getLogger(__name__)


class OpenAIRealtimeBridge(VoiceBridge):
    provider_name = "openai"
    input_sample_rate = 24000
    output_sample_rate = 24000

    def __init__(self, **kwargs: Any) -> None:
        super().__init__(**kwargs)
        self._ws: Any = None
        self._recv_task: asyncio.Task[None] | None = None
        self._speaking = False

    async def start(self) -> None:
        import websockets

        if not self._settings.OPENAI_API_KEY:
            raise RuntimeError("OPENAI_API_KEY no configurada para voz en tiempo real.")

        url = f"wss://api.openai.com/v1/realtime?model={self._settings.OPENAI_REALTIME_MODEL}"
        self._ws = await websockets.connect(
            url,
            additional_headers={"Authorization": f"Bearer {self._settings.OPENAI_API_KEY}"},
            max_size=16 * 1024 * 1024,
        )

        prompt = build_voice_prompt(
            today_iso=today_iso(self._settings.TIMEZONE),
            history_summary=self._history_summary,
        )
        tools_payload = [
            {
                "type": "function",
                "name": spec["name"],
                "description": spec["description"],
                "parameters": spec["parameters"],
            }
            for spec in self._tool_specs
        ]
        session_update = {
            "type": "session.update",
            "session": {
                "type": "realtime",
                "instructions": prompt,
                "tools": tools_payload,
                "tool_choice": "auto",
                "audio": {
                    "input": {
                        "format": {"type": "audio/pcm", "rate": self.input_sample_rate},
                        "transcription": {"model": "gpt-4o-mini-transcribe"},
                        "turn_detection": {"type": "server_vad"},
                    },
                    "output": {
                        "format": {"type": "audio/pcm", "rate": self.output_sample_rate},
                        "voice": "alloy",
                    },
                },
            },
        }
        await self._ws.send(json.dumps(session_update))
        self._recv_task = asyncio.create_task(self._receive_loop())
        await self._emit({"type": "AGENT_STATUS", "status": "listening"})

    async def send_audio(self, b64_pcm16: str) -> None:
        if self._closed or self._ws is None:
            return
        await self._ws.send(json.dumps({"type": "input_audio_buffer.append", "audio": b64_pcm16}))

    async def send_text_context(self, text: str) -> None:
        if self._closed or self._ws is None or not text.strip():
            return
        await self._ws.send(
            json.dumps(
                {
                    "type": "conversation.item.create",
                    "item": {
                        "type": "message",
                        "role": "user",
                        "content": [{"type": "input_text", "text": text}],
                    },
                }
            )
        )

    async def send_greeting(self, prompt: str) -> None:
        if self._closed or self._ws is None or not prompt.strip():
            return
        await self.send_text_context(prompt)
        await self._ws.send(json.dumps({"type": "response.create"}))

    async def interrupt(self) -> None:
        self._speaking = False
        if self._ws is not None and not self._closed:
            await self._ws.send(json.dumps({"type": "response.cancel"}))
        await self._emit({"type": "INTERRUPTED"})
        await self._emit({"type": "AGENT_STATUS", "status": "listening"})

    async def _receive_loop(self) -> None:
        assistant_msg_id = str(uuid.uuid4())
        user_buf: list[str] = []
        assistant_buf: list[str] = []
        tool_notes: list[str] = []

        try:
            async for raw_msg in self._ws:
                if self._closed:
                    break
                event = json.loads(raw_msg)
                etype = event.get("type", "")

                if etype in ("response.output_audio.delta", "response.audio.delta"):
                    delta = event.get("delta", "")
                    if delta:
                        if not self._speaking:
                            self._speaking = True
                            await self._emit({"type": "AGENT_STATUS", "status": "speaking"})
                        await self._emit(
                            {
                                "type": "AUDIO_RESPONSE",
                                "data": delta,
                                "sample_rate": self.output_sample_rate,
                            }
                        )

                elif etype in (
                    "response.output_audio_transcript.delta",
                    "response.audio_transcript.delta",
                ):
                    delta = event.get("delta", "")
                    if delta:
                        assistant_buf.append(delta)
                        await self._emit_text_delta(assistant_msg_id, "assistant", delta, False)

                elif etype == "input_audio_buffer.speech_started":
                    self._speaking = False
                    await self._emit({"type": "INTERRUPTED"})
                    await self._emit({"type": "AGENT_STATUS", "status": "listening"})

                elif etype == "conversation.item.input_audio_transcription.completed":
                    transcript = (event.get("transcript") or "").strip()
                    if transcript:
                        user_buf.append(transcript)
                        await self._emit_text_delta(str(uuid.uuid4()), "user", transcript, True)

                elif etype == "response.function_call_arguments.done":
                    await self._emit({"type": "AGENT_STATUS", "status": "searching"})
                    name = event.get("name", "")
                    call_id = event.get("call_id", "")
                    try:
                        args = json.loads(event.get("arguments") or "{}")
                    except ValueError:
                        args = {}
                    result = await self._toolkit.execute(name, args)
                    if result.get("ui_event"):
                        await self._emit(result["ui_event"])
                    tool_notes.append(f"{name}: {result['llm_summary']}")
                    await self._ws.send(
                        json.dumps(
                            {
                                "type": "conversation.item.create",
                                "item": {
                                    "type": "function_call_output",
                                    "call_id": call_id,
                                    "output": result["llm_summary"],
                                },
                            }
                        )
                    )
                    await self._ws.send(json.dumps({"type": "response.create"}))

                elif etype == "response.done":
                    self._speaking = False
                    user_text = " ".join(user_buf).strip()
                    assistant_text = "".join(assistant_buf).strip()
                    if assistant_text:
                        await self._emit_text_delta(assistant_msg_id, "assistant", "", True)
                    if user_text or assistant_text:
                        await self._on_turn_complete(user_text, assistant_text, list(tool_notes))
                    assistant_msg_id = str(uuid.uuid4())
                    user_buf.clear()
                    assistant_buf.clear()
                    tool_notes.clear()
                    await self._emit({"type": "AGENT_STATUS", "status": "listening"})

                elif etype == "error":
                    err = event.get("error", {})
                    msg = err.get("message") if isinstance(err, dict) else str(err)
                    await self._emit({"type": "ERROR", "message": f"OpenAI Realtime: {msg}"})
        except asyncio.CancelledError:
            pass
        except Exception as exc:
            if not self._closed:
                self._closed = True
                logger.exception("Error en recepción de OpenAI Realtime")
                await self._emit({"type": "ERROR", "message": f"Sesión de voz interrumpida: {exc}"})
                await self._emit({"type": "AGENT_STATUS", "status": "idle"})

    async def close(self) -> None:
        self._closed = True
        if self._recv_task is not None:
            self._recv_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._recv_task
            self._recv_task = None
        if self._ws is not None:
            with contextlib.suppress(Exception):
                await self._ws.close()
            self._ws = None

