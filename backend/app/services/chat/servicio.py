"""Flujo de cada mensaje del chat (#16 y #17, RN-74 a RN-91).

Pasos de RN-76 que implementa este módulo: detector de entrada (2), extraer filtros (3), recuperar
sin anuncios sospechosos (4), responder sin resultados (5), tope diario (6), armar el prompt y
llamar al LLM (7), validar la salida (8) y responder con los anuncios citados (9). El límite por IP
(también paso 2) lo aplica el router, que conoce la IP del cliente.
"""

from collections.abc import Sequence

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.anuncio import Anuncio, Foto
from app.schemas.catalogo import AnuncioResumen
from app.schemas.chat import ChatPeticion, ChatRespuesta
from app.services.chat import guardrails
from app.services.chat.filtros import extraer_filtros
from app.services.chat.prompt import PROMPT_SISTEMA, armar_prompt, limpiar_texto_anuncio
from app.services.chat.recuperacion import marcas_del_catalogo, recuperar_anuncios
from app.services.embeddings import ETIQUETAS_COMBUSTIBLE, ETIQUETAS_TRANSMISION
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


def linea_de_resumen(anuncio: Anuncio) -> str:
    """`- [#12] Hyundai Tucson 2019: $16,900, 72,000 km, Automática, Gasolina.` (RN-89)."""
    # La marca y el modelo se limpian como en el prompt: ningún texto de un anuncio puede
    # imitar una cita `[#ID]` dentro de la respuesta.
    marca = limpiar_texto_anuncio(anuncio.marca)
    modelo = limpiar_texto_anuncio(anuncio.modelo)
    return (
        f"- [#{anuncio.id}] {marca} {modelo} {anuncio.anio}: "
        f"${anuncio.precio:,}, {anuncio.kilometraje:,} km, "
        f"{ETIQUETAS_TRANSMISION[anuncio.transmision]}, "
        f"{ETIQUETAS_COMBUSTIBLE[anuncio.combustible]}."
    )


def resumen_sin_llm(
    recuperados: Sequence[Anuncio],
    resumenes: dict[int, AnuncioResumen],
    primera_linea: str = guardrails.LINEA_RESUMEN,
) -> ChatRespuesta:
    """RN-89 y RN-91: la línea fija y una línea por anuncio recuperado, todos en `vehiculos`."""
    lineas = [primera_linea, *(linea_de_resumen(a) for a in recuperados)]
    return ChatRespuesta(
        respuesta="\n".join(lineas),
        vehiculos=[resumenes[a.id] for a in recuperados],
        bloqueado=False,
    )


def construir_respuesta(
    texto: str, recuperados: Sequence[Anuncio], resumenes: dict[int, AnuncioResumen]
) -> ChatRespuesta:
    """RN-82, RN-88 y RN-89: la salida del LLM si pasa la validación; si no, el resumen sin LLM."""
    ids_recuperados = {a.id for a in recuperados}
    if not guardrails.salida_valida(texto, ids_recuperados, PROMPT_SISTEMA):
        return resumen_sin_llm(recuperados, resumenes)
    vehiculos = [resumenes[i] for i in guardrails.ids_citados(texto)]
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


def responder(
    db: Session,
    peticion: ChatPeticion,
    proveedor: LLMProvider,
    max_llamadas_dia: int | None = None,
) -> ChatRespuesta:
    """Responde un mensaje del chat con anuncios públicos del catálogo (RN-76)."""
    textos_historial = [m.texto for m in peticion.historial]
    if guardrails.hay_inyeccion_en_peticion(peticion.mensaje, textos_historial):
        return ChatRespuesta(respuesta=guardrails.MENSAJE_BLOQUEADO, vehiculos=[], bloqueado=True)

    filtros = extraer_filtros(peticion.mensaje, marcas_del_catalogo(db))
    recuperados = recuperar_anuncios(
        db, peticion.mensaje, filtros, proveedor, es_descartable=guardrails.anuncio_sospechoso
    )
    if not recuperados:
        return ChatRespuesta(respuesta=MENSAJE_SIN_RESULTADOS, vehiculos=[], bloqueado=False)

    resumenes = resumenes_de(db, recuperados)
    if not guardrails.tope_diario.reservar(max_llamadas_dia):
        return resumen_sin_llm(recuperados, resumenes, guardrails.LINEA_TOPE_DIARIO)

    system, mensajes = armar_prompt(peticion, recuperados)
    try:
        texto = proveedor.generar_respuesta(system, mensajes)
    except LLMError as exc:
        raise error_de_proveedor(exc) from None
    return construir_respuesta(texto, recuperados, resumenes)
