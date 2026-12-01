"""Embeddings del catálogo en pgvector (#15, RN-67 a RN-73).

Solo tienen embedding los anuncios `aprobado` o `pausado`. Las funciones que llaman al
proveedor (`generar_embedding`, `reindexar`) usan el configurado con `LLM_PROVIDER`;
`borrar_embedding` nunca lo llama.
"""

import logging
from collections.abc import Sequence
from dataclasses import dataclass

from sqlalchemy import ColumnElement, delete, select
from sqlalchemy.orm import Session

from app.models.anuncio import Anuncio
from app.models.embedding import AnuncioEmbedding
from app.services.llm import LLMError, LLMProvider, get_llm_provider

logger = logging.getLogger(__name__)

ESTADOS_INDEXADOS = ("aprobado", "pausado")  # RN-67
TAMANO_LOTE = 100  # RN-72

# Etiquetas de la interfaz (`data-model.md`, "Valores permitidos").
ETIQUETAS_TIPO = {
    "sedan": "Sedán",
    "suv": "SUV",
    "pickup": "Pick-up",
    "hatchback": "Hatchback",
    "coupe": "Coupé",
    "van": "Van",
    "otro": "Otro",
}
ETIQUETAS_TRANSMISION = {"automatica": "Automática", "manual": "Manual"}
ETIQUETAS_COMBUSTIBLE = {
    "gasolina": "Gasolina",
    "diesel": "Diésel",
    "hibrido": "Híbrido",
    "electrico": "Eléctrico",
}


def armar_contenido(anuncio: Anuncio) -> str:
    """Texto que se indexa (RN-71): una sola línea, con etiquetas y comas de miles."""
    partes = [
        f"{anuncio.marca} {anuncio.modelo} {anuncio.anio}.",
        f"Tipo: {ETIQUETAS_TIPO[anuncio.tipo_carroceria]}.",
        f"Transmisión: {ETIQUETAS_TRANSMISION[anuncio.transmision]}.",
        f"Combustible: {ETIQUETAS_COMBUSTIBLE[anuncio.combustible]}.",
        f"Precio: ${anuncio.precio:,}.",
        f"Kilometraje: {anuncio.kilometraje:,} km.",
    ]
    if anuncio.caracteristicas:
        partes.append(f"Características: {', '.join(anuncio.caracteristicas)}.")
    descripcion = " ".join(anuncio.descripcion.split())  # una sola línea
    partes.append(f"Descripción: {descripcion}")
    return " ".join(partes)


def borrar_embedding(db: Session, anuncio_id: int) -> None:
    """RN-68: borra el embedding del anuncio, sin llamar al proveedor.

    No hace commit: el borrado va en la misma transacción que el cambio del anuncio.
    """
    db.execute(delete(AnuncioEmbedding).where(AnuncioEmbedding.anuncio_id == anuncio_id))


def _esta_al_dia(
    existente: AnuncioEmbedding | None, contenido: str, proveedor: LLMProvider
) -> bool:
    return (
        existente is not None
        and existente.contenido == contenido
        and existente.modelo == proveedor.modelo_embeddings
    )


def _guardar(
    db: Session,
    anuncio_id: int,
    existente: AnuncioEmbedding | None,
    proveedor: LLMProvider,
    vector: list[float],
    contenido: str,
) -> None:
    if existente is None:
        db.add(
            AnuncioEmbedding(
                anuncio_id=anuncio_id,
                modelo=proveedor.modelo_embeddings,
                embedding=vector,
                contenido=contenido,
            )
        )
    else:
        existente.modelo = proveedor.modelo_embeddings
        existente.embedding = vector
        existente.contenido = contenido


def generar_embedding(db: Session, anuncio: Anuncio, proveedor: LLMProvider | None = None) -> None:
    """RN-68 a RN-70: genera o actualiza el embedding si falta o cambió.

    Se llama después de guardar el cambio (aprobar T2, reanudar T9). Si el contenido y el modelo
    son iguales a los guardados no llama al proveedor (RN-69). Si el proveedor falla, registra el
    error y sigue: la operación principal no se revierte y el anuncio queda sin embedding o con
    el anterior hasta la próxima reindexación (RN-70).
    """
    if anuncio.estado not in ESTADOS_INDEXADOS:
        return
    proveedor = proveedor or get_llm_provider()
    contenido = armar_contenido(anuncio)
    existente = db.get(AnuncioEmbedding, anuncio.id)
    if _esta_al_dia(existente, contenido, proveedor):
        return
    try:
        vector = proveedor.embeber([contenido])[0]
    except LLMError as exc:
        logger.warning("No se pudo generar el embedding del anuncio %s: %s", anuncio.id, exc)
        return
    except Exception as exc:  # RN-70: ningún fallo del proveedor revierte aprobar o reanudar
        logger.warning(
            "No se pudo generar el embedding del anuncio %s: %s", anuncio.id, type(exc).__name__
        )
        return
    _guardar(db, anuncio.id, existente, proveedor, vector, contenido)
    db.commit()


@dataclass
class ResumenReindexacion:
    indexados: int = 0
    al_dia: int = 0
    borrados: int = 0


def reindexar(db: Session, proveedor: LLMProvider | None = None) -> ResumenReindexacion:
    """RN-72: deja un embedding al día para cada anuncio `aprobado` o `pausado`.

    Genera los que faltan, cambiaron de contenido o son de otro modelo, en lotes de 100 como
    máximo, y borra los embeddings de anuncios en cualquier otro estado. Guarda cada lote al
    terminarlo: si el proveedor falla, la excepción sube y lo ya indexado se conserva.
    """
    proveedor = proveedor or get_llm_provider()
    resumen = ResumenReindexacion()

    sobrantes = delete(AnuncioEmbedding).where(
        AnuncioEmbedding.anuncio_id.in_(
            select(Anuncio.id).where(Anuncio.estado.not_in(ESTADOS_INDEXADOS))
        )
    )
    resumen.borrados = db.execute(sobrantes).rowcount
    db.commit()

    filas = db.execute(
        select(Anuncio, AnuncioEmbedding)
        .outerjoin(AnuncioEmbedding, AnuncioEmbedding.anuncio_id == Anuncio.id)
        .where(Anuncio.estado.in_(ESTADOS_INDEXADOS))
        .order_by(Anuncio.id)
    ).all()
    pendientes: list[tuple[int, AnuncioEmbedding | None, str]] = []
    for anuncio, existente in filas:
        contenido = armar_contenido(anuncio)
        if _esta_al_dia(existente, contenido, proveedor):
            resumen.al_dia += 1
        else:
            pendientes.append((anuncio.id, existente, contenido))

    for inicio in range(0, len(pendientes), TAMANO_LOTE):
        lote = pendientes[inicio : inicio + TAMANO_LOTE]
        vectores = proveedor.embeber([contenido for _, _, contenido in lote])
        for (anuncio_id, existente, contenido), vector in zip(lote, vectores, strict=True):
            _guardar(db, anuncio_id, existente, proveedor, vector, contenido)
        db.commit()
        resumen.indexados += len(lote)
    return resumen


def buscar_similares(
    db: Session,
    vector_consulta: list[float],
    modelo: str,
    limite: int,
    condiciones: Sequence[ColumnElement[bool]] = (),
) -> list[tuple[Anuncio, float]]:
    """RN-73: anuncios más cercanos al vector, con su distancia coseno (`<=>`), de menor a mayor.

    Solo usa los embeddings del `modelo` indicado (el del proveedor configurado). `condiciones`
    son filtros extra sobre `Anuncio` (estado público, tipo, precio...). Búsqueda exacta, sin
    índice aproximado.
    """
    distancia = AnuncioEmbedding.embedding.cosine_distance(vector_consulta)
    filas = db.execute(
        select(Anuncio, distancia.label("distancia"))
        .join(AnuncioEmbedding, AnuncioEmbedding.anuncio_id == Anuncio.id)
        .where(AnuncioEmbedding.modelo == modelo, *condiciones)
        .order_by(distancia, Anuncio.id)
        .limit(limite)
    ).all()
    return [(anuncio, float(d)) for anuncio, d in filas]
