"""Esquemas de #11: perfil público del vendedor y "Mis anuncios"."""

from typing import Literal

from pydantic import BaseModel

from app.schemas.anuncio import FechaUtc
from app.schemas.catalogo import AnuncioResumen


class AnuncioGestion(AnuncioResumen):
    """Esquema `AnuncioGestion`: `AnuncioResumen` más estado y fechas."""

    estado: Literal["pendiente", "aprobado", "rechazado", "pausado", "retirado"]
    motivo_rechazo: str | None
    creado_en: FechaUtc
    actualizado_en: FechaUtc
    aprobado_en: FechaUtc | None


class PerfilVendedor(BaseModel):
    """Esquema `PerfilVendedor`: contacto público y anuncios públicos (RN-47)."""

    id: int
    nombre: str
    telefono: str
    email: str
    creado_en: FechaUtc
    anuncios: list[AnuncioResumen]
