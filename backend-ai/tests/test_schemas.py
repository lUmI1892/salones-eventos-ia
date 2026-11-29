from __future__ import annotations

import pytest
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
from app.schemas.rag import RagSyncRequest


def test_parse_valid_client_messages() -> None:
    assert isinstance(
        parse_client_message({"type": "TEXT_MESSAGE", "text": "Hola"}),
        TextMessageIn,
    )
    assert isinstance(
        parse_client_message({"type": "AUDIO_CHUNK", "data": "AAAA"}),
        AudioChunkIn,
    )
    assert isinstance(
        parse_client_message(
            {
                "type": "UI_USER_ACTION",
                "action": "SELECT_VENUE",
                "salon_id": "40000000-0000-4000-8000-000000000001",
            }
        ),
        UIUserActionIn,
    )
    assert isinstance(parse_client_message({"type": "INTERRUPT"}), InterruptIn)
    assert isinstance(parse_client_message({"type": "VOICE_START"}), VoiceStartIn)
    assert isinstance(parse_client_message({"type": "VOICE_STOP"}), VoiceStopIn)


def test_parse_invalid_client_messages() -> None:
    with pytest.raises(ValidationError):
        parse_client_message({"type": "DESCONOCIDO"})

    with pytest.raises(ValidationError):
        parse_client_message({"type": "TEXT_MESSAGE", "text": ""})

    with pytest.raises(ValidationError):
        parse_client_message({"type": "UI_USER_ACTION", "action": "INVALIDA"})


def test_rag_sync_request_validation() -> None:
    req = RagSyncRequest(
        documents=[
            {
                "document_id": "doc_1",
                "salon_id": 1,
                "tipo": "politicas",
                "titulo": "Políticas",
                "contenido": "Anticipo 30%.",
            }
        ]
    )
    assert len(req.documents) == 1

    with pytest.raises(ValidationError):
        RagSyncRequest(documents=[])

