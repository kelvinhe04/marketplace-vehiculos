"""Perfil público del vendedor y "Mis anuncios" (#11, RN-47 y RN-48)."""

from fastapi import HTTPException, status
from sqlalchemy import Select, select
from sqlalchemy.orm import Session

from app.models.anuncio import Anuncio, Foto
from app.models.usuario import Usuario
from app.schemas.catalogo import AnuncioResumen
from app.schemas.vendedor import AnuncioGestion, PerfilVendedor

_COLUMNAS_RESUMEN = (
    Anuncio.id,
    Anuncio.marca,
    Anuncio.modelo,
    Anuncio.anio,
    Anuncio.precio,
    Anuncio.kilometraje,
    Anuncio.condicion,
    Anuncio.tipo_carroceria,
    Anuncio.transmision,
    Anuncio.combustible,
    Anuncio.ubicacion,
)


def _consulta(*columnas_extra) -> Select:
    portada = (
        select(Foto.url)
        .where(Foto.anuncio_id == Anuncio.id, Foto.orden == 0)
        .limit(1)
        .scalar_subquery()
    )
    return select(*_COLUMNAS_RESUMEN, *columnas_extra, portada.label("foto_portada"))


def obtener_perfil(db: Session, vendedor_id: int) -> PerfilVendedor:
    """Perfil de un vendedor activo con sus anuncios públicos, los más recientes primero."""
    vendedor = db.get(Usuario, vendedor_id)
    if vendedor is None or vendedor.rol != "vendedor" or not vendedor.activo:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Vendedor no encontrado.")

    filas = (
        db.execute(
            _consulta()
            .where(Anuncio.vendedor_id == vendedor.id, Anuncio.estado == "aprobado")
            .order_by(Anuncio.aprobado_en.desc(), Anuncio.id.desc())
        )
        .mappings()
        .all()
    )
    return PerfilVendedor(
        id=vendedor.id,
        nombre=vendedor.nombre,
        telefono=vendedor.telefono or "",
        email=vendedor.email,
        creado_en=vendedor.creado_en,
        anuncios=[AnuncioResumen.model_validate(dict(fila)) for fila in filas],
    )


def listar_mis_anuncios(db: Session, vendedor: Usuario) -> list[AnuncioGestion]:
    """Todos los anuncios del vendedor, en cualquier estado, los más nuevos primero."""
    filas = (
        db.execute(
            _consulta(
                Anuncio.estado,
                Anuncio.motivo_rechazo,
                Anuncio.creado_en,
                Anuncio.actualizado_en,
                Anuncio.aprobado_en,
            )
            .where(Anuncio.vendedor_id == vendedor.id)
            .order_by(Anuncio.creado_en.desc(), Anuncio.id.desc())
        )
        .mappings()
        .all()
    )
    return [AnuncioGestion.model_validate(dict(fila)) for fila in filas]
