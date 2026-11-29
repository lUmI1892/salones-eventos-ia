from __future__ import annotations

from fastapi.testclient import TestClient

from app.agent.tools import ToolKit, build_langchain_tools
from app.core.config import Settings
from app.main import create_app
from app.services.reservations_client import ReservationsClient
from tests.conftest import FakeRagService, VENUE_1_ID


def test_websocket_lifecycle_and_actions(
    test_settings: Settings,
    reservations_client: ReservationsClient,
    fake_rag: FakeRagService,
) -> None:
    toolkit = ToolKit(client=reservations_client, rag=fake_rag)
    lc_tools = build_langchain_tools(toolkit)
    app = create_app(
        override_state={
            "settings": test_settings,
            "reservations_client": reservations_client,
            "pool": None,
            "checkpointer": None,
            "rag_service": fake_rag,
            "toolkit": toolkit,
            "lc_tools": lc_tools,
            "llm": None,
            "graph": None,
            "db_connected": False,
        }
    )

    with TestClient(app) as client:
        health = client.get("/health")
        assert health.status_code == 200
        assert health.json()["status"] == "ok"

        with client.websocket_connect("/ws/session/test-thread-1") as ws:
            first = ws.receive_json()
            assert first["type"] == "UI_UPDATE"
            assert first["view"] == "HOME_RACK"
            assert len(first["payload"]["venues"]) == 2

            ws.send_json({"type": "UI_USER_ACTION", "action": "SELECT_VENUE", "salon_id": VENUE_1_ID})
            gallery = ws.receive_json()
            assert gallery["type"] == "UI_UPDATE"
            assert gallery["view"] == "PHOTO_GALLERY"
            assert gallery["payload"]["venue"]["id"] == VENUE_1_ID

            ws.send_json({"type": "UI_USER_ACTION", "action": "OPEN_VENUE_DETAILS", "salon_id": VENUE_1_ID})
            details = ws.receive_json()
            assert details["type"] == "UI_UPDATE"
            assert details["view"] == "VENUE_AND_PACKAGE"
            assert details["payload"]["venue"]["id"] == VENUE_1_ID

            ws.send_json({"type": "UI_USER_ACTION", "action": "OPEN_MAP", "salon_id": VENUE_1_ID})
            loc_map = ws.receive_json()
            assert loc_map["type"] == "UI_UPDATE"
            assert loc_map["view"] == "LOCATION_MAP"
            assert len(loc_map["payload"]["locations"]) == 1
            assert loc_map["payload"]["locations"][0]["id"] == VENUE_1_ID

            ws.send_json({"type": "UI_USER_ACTION", "action": "OPEN_PACKAGES", "salon_id": VENUE_1_ID})
            pkgs = ws.receive_json()
            assert pkgs["type"] == "UI_UPDATE"
            assert pkgs["view"] == "PACKAGES_COMPARISON"
            assert pkgs["payload"]["venue"]["id"] == VENUE_1_ID

            ws.send_json({"type": "TEXT_MESSAGE", "text": "Hola"})
            delta = ws.receive_json()
            assert delta["type"] == "TEXT_DELTA"
            assert delta["role"] == "assistant"
            assert delta["final"] is True
            assert "GEMINI_API_KEY" in delta["text"]

            status = ws.receive_json()
            assert status == {"type": "AGENT_STATUS", "status": "idle"}

            ws.send_json({"type": "NO_EXISTE"})
            err = ws.receive_json()
            assert err["type"] == "ERROR"

