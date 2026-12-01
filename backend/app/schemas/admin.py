"""Esquemas del panel administrativo (#12): resumen, anuncios de la lista y moderación."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.schemas.anuncio import FechaUtc
from app.schemas.catalogo import AnuncioResumen
from app.schemas.usuario import UsuarioRespuesta

EstadoAnuncio = Literal["pendiente", "aprobado", "rechazado", "pausado", "retirado"]


class ResumenUsuarios(BaseModel):
    total: int
    por_rol: dict[str, int]


class ResumenAnuncios(BaseModel):
    total: int
    por_estado: dict[str, int]


class ResumenAdmin(BaseModel):
    """Respuesta de `GET /api/admin/resumen` (RN-52)."""

    usuarios: ResumenUsuarios
    anuncios: ResumenAnuncios


class VendedorAdmin(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nombre: str
    email: str
    activo: bool


class AnuncioAdmin(AnuncioResumen):
    """`AnuncioGestion` (`AnuncioResumen` más estado y fechas) más el vendedor."""

    estado: EstadoAnuncio
    motivo_rechazo: str | None
    creado_en: FechaUtc
    actualizado_en: FechaUtc
    aprobado_en: FechaUtc | None
    vendedor: VendedorAdmin


class PaginaAnunciosAdmin(BaseModel):
    items: list[AnuncioAdmin]
    total: int
    page: int
    page_size: int
    pages: int


class PaginaUsuarios(BaseModel):
    items: list[UsuarioRespuesta]
    total: int
    page: int
    page_size: int
    pages: int


class ParametrosPagina(BaseModel):
    """Query de las listas del panel (misma paginación que el resto de la API, RN-40)."""

    page: Annotated[int, Field(ge=1, le=10_000)] = 1
    page_size: Annotated[int, Field(ge=1, le=50)] = 12


class FiltrosAnunciosAdmin(ParametrosPagina):
    estado: EstadoAnuncio | None = None


class RechazoEntrada(BaseModel):
    """Cuerpo de rechazar un anuncio (RN-24): motivo de 5 a 500 caracteres recortado."""

    motivo: Annotated[str, StringConstraints(strip_whitespace=True, min_length=5, max_length=500)]


class UsuarioActivoEntrada(BaseModel):
    """Cuerpo de `PATCH /api/admin/usuarios/{id}`."""

    activo: Annotated[bool, Field(strict=True)]
