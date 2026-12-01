"""Esquemas de `POST /api/chat` (#16, RN-75 y RN-82)."""

from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

from app.schemas.catalogo import AnuncioResumen

MAX_MENSAJE = 500
MAX_TEXTO_HISTORIAL = 2000
MAX_HISTORIAL = 6


class MensajeHistorial(BaseModel):
    rol: Literal["usuario", "asistente"]
    texto: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=MAX_TEXTO_HISTORIAL)
    ]


class ChatPeticion(BaseModel):
    mensaje: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=MAX_MENSAJE)
    ]
    historial: list[MensajeHistorial] = Field(default_factory=list, max_length=MAX_HISTORIAL)


class ChatRespuesta(BaseModel):
    respuesta: str
    vehiculos: list[AnuncioResumen]
    bloqueado: bool = False
