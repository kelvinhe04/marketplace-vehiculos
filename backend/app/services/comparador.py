"""Comparador (#10): de 2 a 3 anuncios públicos, en el orden pedido (RN-45)."""

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.anuncio import Anuncio, Foto
from app.models.usuario import Usuario
from app.schemas.catalogo import AnuncioComparado

MIN_ANUNCIOS = 2
MAX_ANUNCIOS = 3
MAX_ID = 2_147_483_647
CAMPOS = [nombre for nombre in AnuncioComparado.model_fields if nombre != "foto_portada"]
MENSAJE_IDS_OBLIGATORIO = "ids: es obligatorio"
MENSAJE_IDS_FORMATO = "ids: debe ser una lista de números enteros separados por comas"
MENSAJE_CANTIDAD = "Debes elegir entre 2 y 3 anuncios distintos."
MENSAJE_NO_DISPONIBLE = "Uno o más anuncios no están disponibles para comparar."


def interpretar_ids(texto: str | None) -> list[int]:
    """Convierte `ids=1,2,3` en una lista de enteros (422 si falta o no son enteros)."""
    if texto is None or not texto.strip():
        raise HTTPException(422, MENSAJE_IDS_OBLIGATORIO)
    try:
        return [int(parte.strip()) for parte in texto.split(",")]
    except ValueError:
        raise HTTPException(422, MENSAJE_IDS_FORMATO) from None


def comparar(db: Session, ids: list[int]) -> list[AnuncioComparado]:
    """Valida la cantidad (400) y que todos sean públicos (404); respeta el orden de `ids`."""
    if not MIN_ANUNCIOS <= len(ids) <= MAX_ANUNCIOS or len(set(ids)) != len(ids):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, MENSAJE_CANTIDAD)

    if any(not 1 <= id_ <= MAX_ID for id_ in ids):
        # Fuera del rango de la columna: no puede existir (y evita un error de la base).
        raise HTTPException(status.HTTP_404_NOT_FOUND, MENSAJE_NO_DISPONIBLE)

    portada = (
        select(Foto.url)
        .where(Foto.anuncio_id == Anuncio.id, Foto.orden == 0)
        .limit(1)
        .scalar_subquery()
    )
    filas = db.execute(
        select(Anuncio, portada.label("foto_portada"))
        .join(Usuario, Usuario.id == Anuncio.vendedor_id)
        .where(Anuncio.id.in_(ids), Anuncio.estado == "aprobado", Usuario.activo.is_(True))
    ).all()
    por_id = {anuncio.id: (anuncio, foto) for anuncio, foto in filas}
    if len(por_id) != len(ids):
        raise HTTPException(status.HTTP_404_NOT_FOUND, MENSAJE_NO_DISPONIBLE)

    resultado = []
    for id_ in ids:
        anuncio, foto = por_id[id_]
        campos = {nombre: getattr(anuncio, nombre) for nombre in CAMPOS}
        resultado.append(AnuncioComparado(**campos, foto_portada=foto))
    return resultado
