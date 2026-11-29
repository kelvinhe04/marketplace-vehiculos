"""Reglas de negocio de los anuncios del vendedor (#7): publicar, editar, pausar, reanudar,
eliminar y cambiar fotos (RN-15 a RN-34).

Los errores se lanzan como `HTTPException` con los códigos y mensajes de `specs/api.md`.
Orden de las comprobaciones sobre un anuncio ya existente: 404 (no existe o no es visible para
quien lo pide) → 403 (no es el dueño) → 400 (regla de estado o de fotos) → 422 (archivos).
"""

import logging
from datetime import UTC, datetime
from typing import BinaryIO

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import MENSAJE_SIN_PERMISO
from app.models.anuncio import Anuncio, Foto
from app.models.usuario import Usuario
from app.schemas.anuncio import AnuncioEntrada
from app.services.almacenamiento import Almacenamiento, ErrorAlmacenamiento, FotoGuardada
from app.services.imagenes import (
    MENSAJE_FORMATO_NO_PERMITIDO,
    MENSAJE_FOTO_MUY_PESADA,
    FormatoNoPermitido,
    Imagen,
    ImagenMuyPesada,
    leer_imagen,
)

logger = logging.getLogger(__name__)

MAX_FOTOS = 10  # RN-29
ID_MAXIMO = 2_147_483_647  # límite del `integer` de PostgreSQL: un ID mayor no puede existir

MENSAJE_NO_ENCONTRADO = "Anuncio no encontrado."
MENSAJE_FOTO_NO_ENCONTRADA = "Foto no encontrada."
MENSAJE_EDITAR_RETIRADO = "No se puede editar un anuncio retirado."
MENSAJE_SOLO_PAUSAR_APROBADO = "Solo se puede pausar un anuncio aprobado."
MENSAJE_SOLO_REANUDAR_PAUSADO = "Solo se puede reanudar un anuncio pausado."
MENSAJE_FOTOS_RETIRADO = "No se pueden cambiar las fotos de un anuncio retirado."
MENSAJE_MAXIMO_FOTOS = "Un anuncio puede tener como máximo 10 fotos."


# --- Puntos de enganche de los embeddings (#15, RN-67 a RN-70) -------------------------------
# La tabla `anuncio_embeddings` todavía no existe: por ahora no hacen nada. El issue #15 les da
# el cuerpo; no hace falta tocar el resto de este servicio.


def borrar_embedding(db: Session, anuncio_id: int) -> None:
    """RN-68: borra el embedding del anuncio, sin llamar al proveedor.

    Se llama antes de guardar, en la misma transacción que el cambio: al editar un anuncio
    `aprobado` o `pausado` (T6, T7) y al eliminarlo (T12). #15 borra la fila aquí.
    """


def generar_embedding(db: Session, anuncio: Anuncio) -> None:
    """RN-68: genera o actualiza el embedding si falta o cambió (RN-69).

    Se llama después de guardar el cambio: al reanudar (T9). Si el proveedor falla, no se
    revierte nada (RN-70). #15 lo implementa; el admin lo llama al aprobar (T2, #12).
    """


# --- Utilidades ------------------------------------------------------------------------------


def _ahora() -> datetime:
    return datetime.now(UTC)


def _error(codigo: int, detalle: str) -> HTTPException:
    return HTTPException(status_code=codigo, detail=detalle)


def es_publico(anuncio: Anuncio) -> bool:
    """Un anuncio es público si está `aprobado` y su vendedor está activo (RN-11)."""
    return anuncio.estado == "aprobado" and anuncio.vendedor.activo


def _obtener_del_dueno(db: Session, usuario: Usuario, anuncio_id: int) -> Anuncio:
    """Carga el anuncio (con bloqueo de fila) y comprueba que sea del usuario (RN-26).

    404 si no existe o si es de otro vendedor y no es público; 403 si es de otro vendedor y sí
    es público. El bloqueo evita que dos peticiones a la vez superen el máximo de fotos o
    dejen el orden de las fotos con huecos.
    """
    anuncio = None
    if 0 < anuncio_id <= ID_MAXIMO:
        anuncio = db.scalar(
            select(Anuncio)
            .where(Anuncio.id == anuncio_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    if anuncio is None:
        raise _error(status.HTTP_404_NOT_FOUND, MENSAJE_NO_ENCONTRADO)
    if anuncio.vendedor_id != usuario.id:
        if es_publico(anuncio):
            raise _error(status.HTTP_403_FORBIDDEN, MENSAJE_SIN_PERMISO)
        raise _error(status.HTTP_404_NOT_FOUND, MENSAJE_NO_ENCONTRADO)
    # Las fotos se leen siempre de la base, no de una colección que pudo quedar vieja.
    db.expire(anuncio, ["fotos"])
    return anuncio


def _borrar_archivos(almacenamiento: Almacenamiento, public_ids: list[str]) -> None:
    """Borra archivos del almacenamiento después de guardar el cambio en la base.

    Si uno falla, se registra y se sigue: el estado de la base manda, y un archivo huérfano es
    mejor que un anuncio que no se puede eliminar.
    """
    for public_id in public_ids:
        try:
            almacenamiento.borrar(public_id)
        except ErrorAlmacenamiento:
            logger.warning("No se pudo borrar el archivo %s del almacenamiento.", public_id)


# --- Anuncios --------------------------------------------------------------------------------


def obtener_detalle(db: Session, usuario: Usuario | None, anuncio_id: int) -> Anuncio:
    """Detalle de un anuncio (#9). Lo ve cualquiera si es público (RN-11); si no, solo su dueño
    y el admin (RN-13). Para el resto, un anuncio no público no existe (404).
    """
    anuncio = None
    if 0 < anuncio_id <= ID_MAXIMO:
        anuncio = db.get(Anuncio, anuncio_id)
    if anuncio is None:
        raise _error(status.HTTP_404_NOT_FOUND, MENSAJE_NO_ENCONTRADO)
    es_dueno_o_admin = usuario is not None and (
        usuario.rol == "admin" or usuario.id == anuncio.vendedor_id
    )
    if not es_dueno_o_admin and not es_publico(anuncio):
        raise _error(status.HTTP_404_NOT_FOUND, MENSAJE_NO_ENCONTRADO)
    return anuncio


def crear_anuncio(db: Session, vendedor: Usuario, datos: AnuncioEntrada) -> Anuncio:
    """T1: publica un anuncio nuevo en estado `pendiente` (RN-15, RN-16)."""
    anuncio = Anuncio(
        vendedor_id=vendedor.id,
        estado="pendiente",
        motivo_rechazo=None,
        aprobado_en=None,
        **datos.model_dump(),
    )
    db.add(anuncio)
    db.commit()
    return anuncio


def editar_anuncio(
    db: Session, usuario: Usuario, anuncio_id: int, datos: AnuncioEntrada
) -> Anuncio:
    """T4 a T7: reemplaza el contenido y deja el anuncio en `pendiente` (RN-21, RN-27)."""
    anuncio = _obtener_del_dueno(db, usuario, anuncio_id)
    if anuncio.estado == "retirado":
        raise _error(status.HTTP_400_BAD_REQUEST, MENSAJE_EDITAR_RETIRADO)

    estaba_indexado = anuncio.estado in ("aprobado", "pausado")
    for campo, valor in datos.model_dump().items():
        setattr(anuncio, campo, valor)
    anuncio.estado = "pendiente"
    anuncio.motivo_rechazo = None
    anuncio.aprobado_en = None
    # Toda edición cuenta, aunque los datos sean iguales a los actuales (RN-27).
    anuncio.actualizado_en = _ahora()

    if estaba_indexado:
        borrar_embedding(db, anuncio.id)
    db.commit()
    return anuncio


def pausar_anuncio(db: Session, usuario: Usuario, anuncio_id: int) -> Anuncio:
    """T8: `aprobado` → `pausado`. Conserva `aprobado_en` y el embedding."""
    anuncio = _obtener_del_dueno(db, usuario, anuncio_id)
    if anuncio.estado != "aprobado":
        raise _error(status.HTTP_400_BAD_REQUEST, MENSAJE_SOLO_PAUSAR_APROBADO)
    anuncio.estado = "pausado"
    anuncio.actualizado_en = _ahora()
    db.commit()
    return anuncio


def reanudar_anuncio(db: Session, usuario: Usuario, anuncio_id: int) -> Anuncio:
    """T9: `pausado` → `aprobado`. No cambia `aprobado_en`."""
    anuncio = _obtener_del_dueno(db, usuario, anuncio_id)
    if anuncio.estado != "pausado":
        raise _error(status.HTTP_400_BAD_REQUEST, MENSAJE_SOLO_REANUDAR_PAUSADO)
    anuncio.estado = "aprobado"
    anuncio.actualizado_en = _ahora()
    db.commit()
    generar_embedding(db, anuncio)
    return anuncio


def eliminar_anuncio(
    db: Session, almacenamiento: Almacenamiento, usuario: Usuario, anuncio_id: int
) -> None:
    """T12: elimina el anuncio en cualquier estado, con sus fotos y su embedding (RN-28).

    Las fotos de `public_id` nulo son archivos compartidos (fotos semilla, RN-56): se borra su
    fila, pero no el archivo.
    """
    anuncio = _obtener_del_dueno(db, usuario, anuncio_id)
    public_ids = [foto.public_id for foto in anuncio.fotos if foto.public_id is not None]
    borrar_embedding(db, anuncio.id)
    db.delete(anuncio)  # las filas de `fotos` se borran en cascada
    db.commit()
    _borrar_archivos(almacenamiento, public_ids)


# --- Fotos -----------------------------------------------------------------------------------


def _leer_imagenes(archivos: list[BinaryIO]) -> list[Imagen]:
    """Valida los archivos uno por uno: formato y después tamaño. El primero que falle da 422."""
    imagenes = []
    for archivo in archivos:
        try:
            imagenes.append(leer_imagen(archivo))
        except FormatoNoPermitido:
            raise _error(
                status.HTTP_422_UNPROCESSABLE_CONTENT, MENSAJE_FORMATO_NO_PERMITIDO
            ) from None
        except ImagenMuyPesada:
            raise _error(status.HTTP_422_UNPROCESSABLE_CONTENT, MENSAJE_FOTO_MUY_PESADA) from None
    return imagenes


def subir_fotos(
    db: Session,
    almacenamiento: Almacenamiento,
    usuario: Usuario,
    anuncio_id: int,
    archivos: list[BinaryIO],
) -> list[Foto]:
    """Agrega las fotos al final del anuncio (RN-29 a RN-33). Todas o ninguna.

    Devuelve todas las fotos del anuncio, ordenadas por `orden`. No cambia el estado.
    """
    anuncio = _obtener_del_dueno(db, usuario, anuncio_id)
    if anuncio.estado == "retirado":
        raise _error(status.HTTP_400_BAD_REQUEST, MENSAJE_FOTOS_RETIRADO)
    if len(anuncio.fotos) + len(archivos) > MAX_FOTOS:
        raise _error(status.HTTP_400_BAD_REQUEST, MENSAJE_MAXIMO_FOTOS)

    imagenes = _leer_imagenes(archivos)  # si alguna falla, no se guarda nada

    guardadas: list[FotoGuardada] = []
    try:
        for imagen in imagenes:
            guardadas.append(almacenamiento.guardar(anuncio.id, imagen))
        for guardada in guardadas:
            anuncio.fotos.append(
                Foto(url=guardada.url, public_id=guardada.public_id, orden=len(anuncio.fotos))
            )
        anuncio.actualizado_en = _ahora()
        db.commit()
    except Exception:
        # Falló el almacenamiento o la base: no queda ninguna foto de esta subida.
        db.rollback()
        _borrar_archivos(almacenamiento, [guardada.public_id for guardada in guardadas])
        raise
    return list(anuncio.fotos)


def borrar_foto(
    db: Session,
    almacenamiento: Almacenamiento,
    usuario: Usuario,
    anuncio_id: int,
    foto_id: int,
) -> list[Foto]:
    """Borra una foto y renumera las demás 0, 1, 2… sin cambiar su orden relativo (RN-32).

    Devuelve las fotos que quedan. No cambia el estado del anuncio.
    """
    anuncio = _obtener_del_dueno(db, usuario, anuncio_id)
    if anuncio.estado == "retirado":
        raise _error(status.HTTP_400_BAD_REQUEST, MENSAJE_FOTOS_RETIRADO)
    # Se busca entre las fotos de este anuncio: la foto de otro anuncio no se encuentra.
    foto = next((f for f in anuncio.fotos if f.id == foto_id), None)
    if foto is None:
        raise _error(status.HTTP_404_NOT_FOUND, MENSAJE_FOTO_NO_ENCONTRADA)

    public_id = foto.public_id
    anuncio.fotos.remove(foto)  # delete-orphan: se borra la fila
    for orden, restante in enumerate(anuncio.fotos):
        restante.orden = orden
    anuncio.actualizado_en = _ahora()
    db.commit()

    if public_id is not None:
        _borrar_archivos(almacenamiento, [public_id])
    return list(anuncio.fotos)
