from __future__ import annotations

from typing import Annotated, Any, Literal, Union

from pydantic import BaseModel, Field, TypeAdapter

ViewName = Literal[
    "HOME_RACK",
    "VENUE_AND_PACKAGE",
    "PHOTO_GALLERY",
    "PACKAGES_COMPARISON",
    "AVAILABILITY_TABLE",
    "LOCATION_MAP",
]


class TextMessageIn(BaseModel):
    type: Literal["TEXT_MESSAGE"]
    text: str = Field(min_length=1)


class AudioChunkIn(BaseModel):
    type: Literal["AUDIO_CHUNK"]
    data: str = Field(min_length=1)


class UIUserActionIn(BaseModel):
    type: Literal["UI_USER_ACTION"]
    action: Literal[
        "SELECT_VENUE",
        "OPEN_GALLERY",
        "OPEN_VENUE_DETAILS",
        "OPEN_MAP",
        "OPEN_PACKAGES",
        "BACK_HOME",
        "VIEW_CHANGED",
    ]
    salon_id: str | int | None = None
    category: str | None = None
    view: ViewName | None = None


class InterruptIn(BaseModel):
    type: Literal["INTERRUPT"]


class VoiceStartIn(BaseModel):
    type: Literal["VOICE_START"]
    greet: bool = False


class VoiceStopIn(BaseModel):
    type: Literal["VOICE_STOP"]


ClientMessage = Annotated[
    Union[
        TextMessageIn,
        AudioChunkIn,
        UIUserActionIn,
        InterruptIn,
        VoiceStartIn,
        VoiceStopIn,
    ],
    Field(discriminator="type"),
]

_CLIENT_MESSAGE_ADAPTER = TypeAdapter(ClientMessage)


def parse_client_message(raw: dict[str, Any]) -> ClientMessage:
    return _CLIENT_MESSAGE_ADAPTER.validate_python(raw)


class UIUpdateEvent(BaseModel):
    type: Literal["UI_UPDATE"] = "UI_UPDATE"
    view: ViewName
    title: str | None = None
    payload: dict[str, Any]


class AudioResponseEvent(BaseModel):
    type: Literal["AUDIO_RESPONSE"] = "AUDIO_RESPONSE"
    data: str
    sample_rate: int = 24000


class TextDeltaEvent(BaseModel):
    type: Literal["TEXT_DELTA"] = "TEXT_DELTA"
    message_id: str
    role: Literal["user", "assistant"] = "assistant"
    text: str
    source: Literal["text", "voice"] = "text"
    final: bool = False


class InterruptedEvent(BaseModel):
    type: Literal["INTERRUPTED"] = "INTERRUPTED"


class AgentStatusEvent(BaseModel):
    type: Literal["AGENT_STATUS"] = "AGENT_STATUS"
    status: Literal["idle", "thinking", "listening", "searching", "speaking"]


class VoiceReadyEvent(BaseModel):
    type: Literal["VOICE_READY"] = "VOICE_READY"
    provider: str
    input_sample_rate: int
    output_sample_rate: int


class ErrorEvent(BaseModel):
    type: Literal["ERROR"] = "ERROR"
    message: str

