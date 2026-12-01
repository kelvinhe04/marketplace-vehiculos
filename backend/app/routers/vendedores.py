"""Endpoints de #11: perfil público del vendedor (`/vendedores/{id}`) y "Mis anuncios"
(`/me/anuncios`)."""

from typing import Annotated

from fastapi import APIRouter, Depends, Path

from app.core.deps import SesionDb, require_roles
from app.models.usuario import Usuario
from app.schemas.vendedor import AnuncioGestion, PerfilVendedor
from app.services import vendedores as servicio

router = APIRouter(tags=["vendedores"])

Vendedor = Annotated[Usuario, Depends(require_roles("vendedor"))]


@router.get("/vendedores/{id}", response_model=PerfilVendedor)
def perfil(vendedor_id: Annotated[int, Path(alias="id")], db: SesionDb):
    """Perfil público de un vendedor activo con sus anuncios públicos (RN-47)."""
    return servicio.obtener_perfil(db, vendedor_id)


@router.get("/me/anuncios", response_model=list[AnuncioGestion])
def mis_anuncios(vendedor: Vendedor, db: SesionDb):
    """Todos los anuncios del vendedor autenticado, en cualquier estado (RN-48)."""
    return servicio.listar_mis_anuncios(db, vendedor)
