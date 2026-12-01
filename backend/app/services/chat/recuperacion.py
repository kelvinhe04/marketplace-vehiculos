"""Recuperación de anuncios para el chat (#16, RN-78).

Solo trae anuncios públicos (RN-11, RN-74) que cumplen los filtros del mensaje. Con el embedding
del mensaje ordena por distancia coseno; sin él, por `recientes`.
"""

import logging
from collections.abc import Callable

from sqlalchemy import ColumnElement, func, select
from sqlalchemy.orm import Session

from app.models.anuncio import Anuncio
from app.models.embedding import AnuncioEmbedding
from app.models.usuario import Usuario
from app.services.chat.filtros import FiltrosChat, normalizar
from app.services.embeddings import buscar_similares
from app.services.llm import LLMProvider

logger = logging.getLogger(__name__)

MAX_ANUNCIOS = 5  # RN-78
# Si hay un detector que descarta anuncios (#17, RN-87) se piden más candidatos para poder
# completar los 5.
MAX_CANDIDATOS = 200


def condiciones_publicas() -> list[ColumnElement[bool]]:
    """RN-11 sin hacer `join` (así sirven también con `buscar_similares`)."""
    activos = select(Usuario.id).where(Usuario.activo.is_(True))
    return [Anuncio.estado == "aprobado", Anuncio.vendedor_id.in_(activos)]


def marcas_del_catalogo(db: Session) -> list[str]:
    """Marcas de los anuncios públicos (RN-77), sin repetir."""
    condiciones = condiciones_publicas()
    return list(db.scalars(select(Anuncio.marca).where(*condiciones).distinct()))


def condiciones_de_filtros(filtros: FiltrosChat) -> list[ColumnElement[bool]]:
    """Anuncios públicos que cumplen los filtros del mensaje."""
    condiciones = condiciones_publicas()
    if filtros.marcas:
        marcas = [normalizar(m) for m in filtros.marcas]
        condiciones.append(func.unaccent(func.lower(Anuncio.marca)).in_(marcas))
    if filtros.tipos_carroceria:
        condiciones.append(Anuncio.tipo_carroceria.in_(filtros.tipos_carroceria))
    if filtros.transmisiones:
        condiciones.append(Anuncio.transmision.in_(filtros.transmisiones))
    if filtros.combustibles:
        condiciones.append(Anuncio.combustible.in_(filtros.combustibles))
    if filtros.condiciones:
        condiciones.append(Anuncio.condicion.in_(filtros.condiciones))
    if filtros.anio_min is not None:
        condiciones.append(Anuncio.anio >= filtros.anio_min)
    if filtros.precio_min is not None:
        condiciones.append(Anuncio.precio >= filtros.precio_min)
    if filtros.precio_max is not None:
        condiciones.append(Anuncio.precio <= filtros.precio_max)
    if filtros.km_max is not None:
        condiciones.append(Anuncio.kilometraje <= filtros.km_max)
    return condiciones


def _embeber_mensaje(mensaje: str, proveedor: LLMProvider) -> list[float] | None:
    """Embedding del mensaje, o None si falla: ese fallo no detiene el chat (RN-78)."""
    try:
        return proveedor.embeber([mensaje])[0]
    except Exception as exc:  # cualquier fallo del proveedor: se sigue sin similitud
        logger.warning("No se pudo generar el embedding del mensaje: %s", type(exc).__name__)
        return None


def recuperar_anuncios(
    db: Session,
    mensaje: str,
    filtros: FiltrosChat,
    proveedor: LLMProvider,
    es_descartable: Callable[[Anuncio], bool] | None = None,
) -> list[Anuncio]:
    """Hasta 5 anuncios públicos que cumplen los filtros, en el orden de RN-78.

    `es_descartable` es el punto de enganche del detector de inyección sobre los anuncios (#17,
    RN-87): los anuncios para los que devuelve True se saltan y se completa con los siguientes.
    """
    condiciones = condiciones_de_filtros(filtros)
    limite = MAX_CANDIDATOS if es_descartable else MAX_ANUNCIOS
    elegidos: list[Anuncio] = []

    def agregar(candidatos: list[Anuncio]) -> bool:
        """Suma candidatos hasta llegar al máximo. True si ya está completo."""
        for anuncio in candidatos:
            if es_descartable and es_descartable(anuncio):
                continue
            elegidos.append(anuncio)
            if len(elegidos) == MAX_ANUNCIOS:
                return True
        return False

    vector = _embeber_mensaje(mensaje, proveedor)
    indexados = select(AnuncioEmbedding.anuncio_id).where(
        AnuncioEmbedding.modelo == proveedor.modelo_embeddings
    )
    if vector is not None:
        similares = buscar_similares(db, vector, proveedor.modelo_embeddings, limite, condiciones)
        if agregar([anuncio for anuncio, _ in similares]):
            return elegidos
        condiciones = [*condiciones, Anuncio.id.not_in(indexados)]

    # Los que no tienen embedding del modelo actual (o todos, si no hay vector), por `recientes`.
    recientes = db.scalars(
        select(Anuncio)
        .where(*condiciones)
        .order_by(Anuncio.aprobado_en.desc(), Anuncio.id.desc())
        .limit(limite)
    ).all()
    agregar(list(recientes))
    return elegidos
