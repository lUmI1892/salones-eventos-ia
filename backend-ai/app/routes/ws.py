from __future__ import annotations

import json
import logging

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from pydantic import ValidationError

from app.schemas.events import (
    AudioChunkIn,
    InterruptIn,
    TextMessageIn,
    UIUserActionIn,
    VoiceStartIn,
    VoiceStopIn,
    parse_client_message,
)
from app.services.ws_session import SessionController

logger = logging.getLogger(__name__)

router = APIRouter(tags=["WebSocket"])


@router.websocket("/ws/session/{thread_id}")
async def websocket_session(websocket: WebSocket, thread_id: str) -> None:
    await websocket.accept()
    session = SessionController(ws=websocket, thread_id=thread_id, app_state=websocket.app.state)
    session.start_worker()

    try:
        await session.send_initial_rack()

        while True:
            raw_text = await websocket.receive_text()
            try:
                raw_payload = json.loads(raw_text)
                msg = parse_client_message(raw_payload)
            except (ValueError, ValidationError) as exc:
                await session.send_json(
                    {"type": "ERROR", "message": f"Mensaje inválido del cliente: {exc}"}
                )
                continue

            if isinstance(msg, TextMessageIn):
                text = msg.text.strip()
                if text:
                    await session.enqueue(lambda t=text: session.run_text_turn(t))

            elif isinstance(msg, VoiceStartIn):
                try:
                    bridge = await session.ensure_voice_started()
                    if msg.greet:
                        await session.send_welcome_greeting(bridge)
                except Exception as exc:
                    await session.send_json({"type": "ERROR", "message": str(exc)})
                    await session.send_json({"type": "AGENT_STATUS", "status": "idle"})
                    if msg.greet:
                        await session.send_welcome_greeting(None)

            elif isinstance(msg, VoiceStopIn):
                await session.stop_voice()

            elif isinstance(msg, AudioChunkIn):
                try:
                    bridge = await session.ensure_voice_started()
                    if bridge is not None:
                        await bridge.send_audio(msg.data)
                except Exception as exc:
                    await session.send_json({"type": "ERROR", "message": str(exc)})
                    await session.send_json({"type": "AGENT_STATUS", "status": "idle"})

            elif isinstance(msg, UIUserActionIn):
                await session.handle_ui_action(msg)

            elif isinstance(msg, InterruptIn):
                if session.voice_bridge is not None:
                    await session.voice_bridge.interrupt()
                else:
                    await session.send_json({"type": "INTERRUPTED"})

    except (WebSocketDisconnect, RuntimeError):
        logger.info("Cliente WebSocket desconectado (thread_id=%s)", thread_id)
    finally:
        await session.cleanup()

