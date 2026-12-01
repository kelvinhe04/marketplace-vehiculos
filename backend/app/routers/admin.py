"""Endpoints del panel administrativo (#12): resumen, moderación de anuncios y usuarios."""

from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query

from app.core.deps import SesionDb, require_roles
from app.models.usuario import Usuario
from app.schemas.admin import (
    FiltrosAnunciosAdmin,
    PaginaAnunciosAdmin,
    PaginaUsuarios,
    ParametrosPagina,
    RechazoEntrada,
    ResumenAdmin,
    UsuarioActivoEntrada,
)
from app.schemas.anuncio import AnuncioDetalle
from app.schemas.usuario import UsuarioRespuesta
from app.services import admin as servicio

# Todo el router exige rol admin (RN-49). El rol se comprueba antes que el cuerpo (401 → 403 → 422).
Admin = Annotated[Usuario, Depends(require_roles("admin"))]
router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_roles("admin"))])

RecursoId = Annotated[int, Path()]


@router.get("/resumen", response_model=ResumenAdmin)
def resumen(db: SesionDb):
    """Totales de usuarios por rol y de anuncios por estado (RN-52)."""
    return servicio.obtener_resumen(db)


@router.get("/anuncios", response_model=PaginaAnunciosAdmin)
def listar_anuncios(filtros: Annotated[FiltrosAnunciosAdmin, Query()], db: SesionDb):
    """Todos los anuncios, de cualquier estado, los más nuevos primero (RN-50)."""
    return servicio.listar_anuncios(db, filtros)


@router.post("/anuncios/{anuncio_id}/aprobar", response_model=AnuncioDetalle)
def aprobar(anuncio_id: RecursoId, db: SesionDb):
    """`pendiente` → `aprobado` (T2)."""
    return servicio.aprobar_anuncio(db, anuncio_id)


@router.post("/anuncios/{anuncio_id}/rechazar", response_model=AnuncioDetalle)
def rechazar(anuncio_id: RecursoId, datos: RechazoEntrada, db: SesionDb):
    """`pendiente` → `rechazado` con motivo (T3, RN-24)."""
    return servicio.rechazar_anuncio(db, anuncio_id, datos.motivo)


@router.post("/anuncios/{anuncio_id}/retirar", response_model=AnuncioDetalle)
def retirar(anuncio_id: RecursoId, db: SesionDb):
    """`aprobado` o `pausado` → `retirado` (T10, T11)."""
    return servicio.retirar_anuncio(db, anuncio_id)


@router.get("/usuarios", response_model=PaginaUsuarios)
def listar_usuarios(parametros: Annotated[ParametrosPagina, Query()], db: SesionDb):
    """Todos los usuarios, activos e inactivos, los más nuevos primero."""
    return servicio.listar_usuarios(db, parametros)


@router.patch("/usuarios/{usuario_id}", response_model=UsuarioRespuesta)
def cambiar_activo(usuario_id: RecursoId, datos: UsuarioActivoEntrada, admin: Admin, db: SesionDb):
    """Activa o desactiva un usuario, excepto al propio admin (RN-51)."""
    return servicio.cambiar_activo(db, admin, usuario_id, datos.activo)
