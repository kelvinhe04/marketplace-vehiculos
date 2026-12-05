"""Favoritos del comprador (#97, RN-93 a RN-96)."""

from fastapi import HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models.anuncio import Anuncio
from app.models.favorito import Favorito
from app.models.usuario import Usuario
from app.schemas.catalogo import AnuncioResumen
from app.services.catalogo import _es_publico
from app.services.vendedores import _consulta

MENSAJE_NO_ENCONTRADO = "Anuncio no encontrado."


def listar(db: Session, comprador: Usuario) -> list[AnuncioResumen]:
    """Favoritos que hoy son públicos (RN-96), el guardado más recientemente primero."""
    filas = (
        db.execute(
            _consulta()
            .join(Favorito, Favorito.anuncio_id == Anuncio.id)
            .join(Usuario, Usuario.id == Anuncio.vendedor_id)
            .where(Favorito.usuario_id == comprador.id, *_es_publico())
            .order_by(Favorito.creado_en.desc(), Anuncio.id.desc())
        )
        .mappings()
        .all()
    )
    return [AnuncioResumen.model_validate(dict(fila)) for fila in filas]


def guardar(db: Session, comprador: Usuario, anuncio_id: int) -> None:
    """Guarda un anuncio público; si ya era favorito no cambia nada (RN-94 y RN-95)."""
    publico = db.execute(
        select(Anuncio.id)
        .join(Usuario, Usuario.id == Anuncio.vendedor_id)
        .where(Anuncio.id == anuncio_id, *_es_publico())
    ).scalar_one_or_none()
    if publico is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, MENSAJE_NO_ENCONTRADO)
    db.execute(
        insert(Favorito)
        .values(usuario_id=comprador.id, anuncio_id=anuncio_id)
        .on_conflict_do_nothing(index_elements=["usuario_id", "anuncio_id"])
    )
    db.commit()


def quitar(db: Session, comprador: Usuario, anuncio_id: int) -> None:
    """Quita un favorito; si no lo era, no pasa nada (RN-95)."""
    db.execute(
        delete(Favorito).where(
            Favorito.usuario_id == comprador.id, Favorito.anuncio_id == anuncio_id
        )
    )
    db.commit()
