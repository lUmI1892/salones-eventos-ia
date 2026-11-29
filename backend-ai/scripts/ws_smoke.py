"""Script de prueba manual para verificar el flujo WebSocket de texto y UI_UPDATE."""

from __future__ import annotations

import asyncio
import json
import os
import sys

import websockets


async def main() -> None:
    ws_base = os.getenv("WS_URL", "ws://localhost:8000/ws/session").rstrip("/")
    thread_id = os.getenv("THREAD_ID", "smoke-test")
    prompt = " ".join(sys.argv[1:]).strip() or "¿Qué salones tienen disponibles?"

    url = f"{ws_base}/{thread_id}"
    print(f"Conectando a {url} ...")

    async with websockets.connect(url) as ws:
        initial = json.loads(await asyncio.wait_for(ws.recv(), timeout=10))
        print("[INICIAL]", initial.get("type"), initial.get("view"))

        await ws.send(json.dumps({"type": "TEXT_MESSAGE", "text": prompt}))
        print(f"[ENVIADO] {prompt}")

        deadline = asyncio.get_running_loop().time() + 45.0
        while asyncio.get_running_loop().time() < deadline:
            remaining = max(0.1, deadline - asyncio.get_running_loop().time())
            try:
                raw = await asyncio.wait_for(ws.recv(), timeout=remaining)
            except asyncio.TimeoutError:
                print("[TIMEOUT] Esperando respuesta.")
                break

            event = json.loads(raw)
            etype = event.get("type")
            if etype == "TEXT_DELTA":
                print(
                    f"[TEXT_DELTA final={event.get('final')}] {event.get('text')}",
                    flush=True,
                )
            elif etype == "UI_UPDATE":
                print(f"[UI_UPDATE] view={event.get('view')} title={event.get('title')}")
            else:
                print(f"[{etype}]", event)

            if etype == "AGENT_STATUS" and event.get("status") == "idle":
                break


if __name__ == "__main__":
    asyncio.run(main())
