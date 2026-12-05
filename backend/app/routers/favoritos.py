"""Endpoints de #97: favoritos del comprador (`/me/favoritos`)."""

from typing import Annotated

from fastapi import APIRouter, Depends, Path, Response, status

from app.core.deps import SesionDb, require_roles
from app.models.usuario import Usuario
from app.schemas.catalogo import AnuncioResumen
from app.services import favoritos as servicio

router = APIRouter(prefix="/me/favoritos", tags=["favoritos"])

Comprador = Annotated[Usuario, Depends(require_roles("comprador"))]
AnuncioId = Annotated[int, Path()]


@router.get("", response_model=list[AnuncioResumen])
def mis_favoritos(comprador: Comprador, db: SesionDb):
    """Favoritos públicos del comprador, el guardado más recientemente primero (RN-96)."""
    return servicio.listar(db, comprador)


@router.put("/{anuncio_id}", status_code=status.HTTP_204_NO_CONTENT)
def guardar_favorito(anuncio_id: AnuncioId, comprador: Comprador, db: SesionDb) -> Response:
    """Guarda un anuncio público como favorito (RN-94 y RN-95)."""
    servicio.guardar(db, comprador, anuncio_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/{anuncio_id}", status_code=status.HTTP_204_NO_CONTENT)
def quitar_favorito(anuncio_id: AnuncioId, comprador: Comprador, db: SesionDb) -> Response:
    """Quita un anuncio de los favoritos (RN-95)."""
    servicio.quitar(db, comprador, anuncio_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
