"""Flujo de cada mensaje del chat (#16, RN-74 a RN-83).

Pasos de RN-76 que implementa este módulo: extraer filtros (3), recuperar (4), responder sin
resultados (5), armar el prompt y llamar al LLM (7) y responder con los anuncios citados (9).

Puntos donde se engancha #17 (guardrails): antes de `extraer_filtros` (límite por IP y detector
de entrada), `es_descartable` en `recuperar_anuncios` (RN-87), el tope diario justo antes de
`generar_respuesta` (RN-91) y la validación de la salida dentro de `construir_respuesta`
(RN-88 y RN-89).
"""

import re
from collections.abc import Sequence

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.anuncio import Anuncio, Foto
from app.schemas.catalogo import AnuncioResumen
from app.schemas.chat import ChatPeticion, ChatRespuesta
from app.services.chat.filtros import extraer_filtros
from app.services.chat.prompt import armar_prompt
from app.services.chat.recuperacion import marcas_del_catalogo, recuperar_anuncios
from app.services.llm import (
    LLMCuotaAgotada,
    LLMError,
    LLMNoConfigurado,
    LLMProvider,
)

MENSAJE_SIN_RESULTADOS = (
    "No encontré vehículos en el catálogo con esos criterios. "
    "Prueba con otro presupuesto, otro tipo de vehículo o menos filtros."
)
MENSAJE_LLM_NO_CONFIGURADO = "El asistente no está configurado. Intenta más tarde."
MENSAJE_LLM_CUOTA_AGOTADA = "El asistente alcanzó su límite de uso por hoy. Intenta más tarde."
MENSAJE_LLM_NO_DISPONIBLE = "El asistente no está disponible en este momento. Intenta más tarde."

_CITA = re.compile(r"\[#(\d+)\]")


def resumenes_de(db: Session, anuncios: Sequence[Anuncio]) -> dict[int, AnuncioResumen]:
    """`AnuncioResumen` de cada anuncio, con su foto de portada, por ID."""
    filas = db.execute(
        select(Foto.anuncio_id, Foto.url).where(
            Foto.orden == 0, Foto.anuncio_id.in_([a.id for a in anuncios])
        )
    )
    portadas = {anuncio_id: url for anuncio_id, url in filas}
    campos = [c for c in AnuncioResumen.model_fields if c != "foto_portada"]
    return {
        a.id: AnuncioResumen(
            **{campo: getattr(a, campo) for campo in campos}, foto_portada=portadas.get(a.id)
        )
        for a in anuncios
    }


def ids_citados(texto: str) -> list[int]:
    """IDs de las citas `[#ID]`, en el orden en que aparecen por primera vez y sin repetir."""
    return list(dict.fromkeys(int(i) for i in _CITA.findall(texto)))


def construir_respuesta(
    texto: str, recuperados: Sequence[Anuncio], resumenes: dict[int, AnuncioResumen]
) -> ChatRespuesta:
    """RN-82: el texto del LLM y los anuncios que cita (solo los recuperados)."""
    vehiculos = [resumenes[i] for i in ids_citados(texto) if i in resumenes]
    return ChatRespuesta(respuesta=texto.strip(), vehiculos=vehiculos, bloqueado=False)


def error_de_proveedor(exc: LLMError) -> HTTPException:
    """RN-83: el error del proveedor como 503 con el mensaje de `api.md`."""
    if isinstance(exc, LLMNoConfigurado):
        detalle = MENSAJE_LLM_NO_CONFIGURADO
    elif isinstance(exc, LLMCuotaAgotada):
        detalle = MENSAJE_LLM_CUOTA_AGOTADA
    else:
        detalle = MENSAJE_LLM_NO_DISPONIBLE
    return HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, detalle)


def responder(db: Session, peticion: ChatPeticion, proveedor: LLMProvider) -> ChatRespuesta:
    """Responde un mensaje del chat con anuncios públicos del catálogo (RN-76)."""
    filtros = extraer_filtros(peticion.mensaje, marcas_del_catalogo(db))
    recuperados = recuperar_anuncios(db, peticion.mensaje, filtros, proveedor)
    if not recuperados:
        return ChatRespuesta(respuesta=MENSAJE_SIN_RESULTADOS, vehiculos=[], bloqueado=False)

    system, mensajes = armar_prompt(peticion, recuperados)
    try:
        texto = proveedor.generar_respuesta(system, mensajes)
    except LLMError as exc:
        raise error_de_proveedor(exc) from None
    return construir_respuesta(texto, recuperados, resumenes_de(db, recuperados))
