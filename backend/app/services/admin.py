"""Reglas de negocio del panel administrativo (#12, RN-49 a RN-52, T2, T3, T10, T11)."""

import math
from datetime import UTC, datetime

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.anuncio import ESTADOS, Anuncio, Foto
from app.models.usuario import Usuario
from app.schemas.admin import (
    AnuncioAdmin,
    FiltrosAnunciosAdmin,
    PaginaAnunciosAdmin,
    PaginaUsuarios,
    ParametrosPagina,
    ResumenAdmin,
    ResumenAnuncios,
    ResumenUsuarios,
)
from app.schemas.usuario import UsuarioRespuesta
from app.services import anuncios as servicio_anuncios

ROLES = ("comprador", "vendedor", "admin")
ID_MAXIMO = servicio_anuncios.ID_MAXIMO

MENSAJE_NO_ENCONTRADO = servicio_anuncios.MENSAJE_NO_ENCONTRADO
MENSAJE_USUARIO_NO_ENCONTRADO = "Usuario no encontrado."
MENSAJE_SOLO_APROBAR_PENDIENTE = "Solo se puede aprobar un anuncio pendiente."
MENSAJE_SOLO_RECHAZAR_PENDIENTE = "Solo se puede rechazar un anuncio pendiente."
MENSAJE_SOLO_RETIRAR = "Solo se puede retirar un anuncio aprobado o pausado."
MENSAJE_CUENTA_PROPIA = "No puedes cambiar el estado de tu propia cuenta."


def _error(codigo: int, detalle: str) -> HTTPException:
    return HTTPException(status_code=codigo, detail=detalle)


def _contar(db: Session, columna) -> dict:
    return dict(db.execute(select(columna, func.count()).group_by(columna)).all())


def obtener_resumen(db: Session) -> ResumenAdmin:
    """Totales de usuarios por rol y de anuncios por estado; todas las claves aparecen (RN-52)."""
    por_rol = {rol: 0 for rol in ROLES} | _contar(db, Usuario.rol)
    por_estado = {estado: 0 for estado in ESTADOS} | _contar(db, Anuncio.estado)
    return ResumenAdmin(
        usuarios=ResumenUsuarios(total=sum(por_rol.values()), por_rol=por_rol),
        anuncios=ResumenAnuncios(total=sum(por_estado.values()), por_estado=por_estado),
    )


def _pagina(total: int, parametros: ParametrosPagina) -> dict:
    return {
        "total": total,
        "page": parametros.page,
        "page_size": parametros.page_size,
        "pages": math.ceil(total / parametros.page_size),
    }


def listar_anuncios(db: Session, filtros: FiltrosAnunciosAdmin) -> PaginaAnunciosAdmin:
    """Anuncios de cualquier estado y vendedor, los más nuevos primero (RN-50)."""
    condiciones = [Anuncio.estado == filtros.estado] if filtros.estado else []
    total = db.scalar(select(func.count()).select_from(Anuncio).where(*condiciones)) or 0
    portada = (
        select(Foto.url)
        .where(Foto.anuncio_id == Anuncio.id, Foto.orden == 0)
        .limit(1)
        .scalar_subquery()
    )
    filas = db.execute(
        select(Anuncio, portada.label("foto_portada"))
        .where(*condiciones)
        .order_by(Anuncio.creado_en.desc(), Anuncio.id.desc())
        .limit(filtros.page_size)
        .offset((filtros.page - 1) * filtros.page_size)
    ).all()
    items = []
    for anuncio, foto_portada in filas:
        anuncio.foto_portada = foto_portada  # atributo suelto que lee el esquema
        items.append(AnuncioAdmin.model_validate(anuncio))
    return PaginaAnunciosAdmin(items=items, **_pagina(total, filtros))


def _obtener_anuncio(db: Session, anuncio_id: int) -> Anuncio:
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
    return anuncio


def aprobar_anuncio(db: Session, anuncio_id: int) -> Anuncio:
    """T2: `pendiente` → `aprobado`, con `aprobado_en` de ahora y su embedding."""
    anuncio = _obtener_anuncio(db, anuncio_id)
    if anuncio.estado != "pendiente":
        raise _error(status.HTTP_400_BAD_REQUEST, MENSAJE_SOLO_APROBAR_PENDIENTE)
    anuncio.estado = "aprobado"
    anuncio.aprobado_en = datetime.now(UTC)
    anuncio.motivo_rechazo = None
    db.commit()
    servicio_anuncios.generar_embedding(db, anuncio)
    return anuncio


def rechazar_anuncio(db: Session, anuncio_id: int, motivo: str) -> Anuncio:
    """T3: `pendiente` → `rechazado` con el motivo (RN-24)."""
    anuncio = _obtener_anuncio(db, anuncio_id)
    if anuncio.estado != "pendiente":
        raise _error(status.HTTP_400_BAD_REQUEST, MENSAJE_SOLO_RECHAZAR_PENDIENTE)
    anuncio.estado = "rechazado"
    anuncio.motivo_rechazo = motivo
    db.commit()
    return anuncio


def retirar_anuncio(db: Session, anuncio_id: int) -> Anuncio:
    """T10, T11: `aprobado` o `pausado` → `retirado` (final) y se borra el embedding."""
    anuncio = _obtener_anuncio(db, anuncio_id)
    if anuncio.estado not in ("aprobado", "pausado"):
        raise _error(status.HTTP_400_BAD_REQUEST, MENSAJE_SOLO_RETIRAR)
    servicio_anuncios.borrar_embedding(db, anuncio.id)
    anuncio.estado = "retirado"
    db.commit()
    return anuncio


def listar_usuarios(db: Session, parametros: ParametrosPagina) -> PaginaUsuarios:
    """Todos los usuarios, activos e inactivos, los más nuevos primero."""
    total = db.scalar(select(func.count()).select_from(Usuario)) or 0
    usuarios = db.scalars(
        select(Usuario)
        .order_by(Usuario.creado_en.desc(), Usuario.id.desc())
        .limit(parametros.page_size)
        .offset((parametros.page - 1) * parametros.page_size)
    ).all()
    return PaginaUsuarios(
        items=[UsuarioRespuesta.model_validate(u) for u in usuarios],
        **_pagina(total, parametros),
    )


def cambiar_activo(db: Session, admin: Usuario, usuario_id: int, activo: bool) -> Usuario:
    """RN-51: activa o desactiva a cualquier usuario excepto al propio admin."""
    usuario = db.get(Usuario, usuario_id) if 0 < usuario_id <= ID_MAXIMO else None
    if usuario is None:
        raise _error(status.HTTP_404_NOT_FOUND, MENSAJE_USUARIO_NO_ENCONTRADO)
    if usuario.id == admin.id:
        raise _error(status.HTTP_400_BAD_REQUEST, MENSAJE_CUENTA_PROPIA)
    usuario.activo = activo
    db.commit()
    return usuario
