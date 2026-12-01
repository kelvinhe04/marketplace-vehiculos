"""Endpoints de anuncios: catálogo público (#8) y acciones del vendedor dueño (#7): publicar,
editar, pausar, reanudar, eliminar y fotos.

En este router las rutas fijas (`/anuncios/opciones`, `/anuncios/comparar`, de #8 y #10) deben
declararse antes que `/anuncios/{id}`, para que no se confundan con un ID.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, File, Path, Query, Response, UploadFile, status

from app.core.deps import SesionDb, get_current_user_optional, require_roles
from app.models.usuario import Usuario
from app.schemas.anuncio import AnuncioDetalle, AnuncioEntrada, FotoRespuesta
from app.schemas.catalogo import (
    AnuncioComparado,
    FiltrosCatalogo,
    OpcionesCatalogo,
    PaginaAnuncios,
)
from app.services import anuncios as servicio
from app.services import catalogo, comparador
from app.services.almacenamiento import Almacenamiento, crear_almacenamiento

router = APIRouter(prefix="/anuncios", tags=["anuncios"])

# El rol se comprueba antes que el cuerpo y que la ruta (401 → 403 → 422).
Vendedor = Annotated[Usuario, Depends(require_roles("vendedor"))]
UsuarioOpcional = Annotated[Usuario | None, Depends(get_current_user_optional)]
AnuncioId = Annotated[int, Path(alias="id")]
FotoId = Annotated[int, Path()]
AlmacenamientoActual = Annotated[Almacenamiento, Depends(crear_almacenamiento)]


@router.get("", response_model=PaginaAnuncios)
def listar(filtros: Annotated[FiltrosCatalogo, Query()], db: SesionDb):
    """Catálogo público: anuncios aprobados de vendedores activos (RN-35 a RN-40).

    Es público: el token se ignora.
    """
    return catalogo.listar_catalogo(db, filtros)


@router.get("/opciones", response_model=OpcionesCatalogo)
def opciones(db: SesionDb):
    """Valores para llenar los filtros del catálogo (RN-41)."""
    return catalogo.obtener_opciones(db)


@router.get("/comparar", response_model=list[AnuncioComparado])
def comparar(db: SesionDb, ids: Annotated[str | None, Query()] = None):
    """Compara de 2 a 3 anuncios públicos, en el orden de `ids` (RN-45). Es público."""
    return comparador.comparar(db, comparador.interpretar_ids(ids))


@router.get("/{id}", response_model=AnuncioDetalle)
def detalle(anuncio_id: AnuncioId, usuario: UsuarioOpcional, db: SesionDb):
    """Detalle del anuncio. Público si es público; el dueño y el admin lo ven en cualquier
    estado (RN-11, RN-13). El token es opcional: si no sirve, se trata como anónimo.
    """
    return servicio.obtener_detalle(db, usuario, anuncio_id)


@router.post("", response_model=AnuncioDetalle, status_code=status.HTTP_201_CREATED)
def publicar(datos: AnuncioEntrada, vendedor: Vendedor, db: SesionDb):
    """Publica un anuncio nuevo en estado `pendiente` (RN-15 a RN-17)."""
    return servicio.crear_anuncio(db, vendedor, datos)


@router.put("/{id}", response_model=AnuncioDetalle)
def editar(anuncio_id: AnuncioId, datos: AnuncioEntrada, usuario: Vendedor, db: SesionDb):
    """Reemplaza el contenido y deja el anuncio en `pendiente` (RN-21, RN-24, RN-27)."""
    return servicio.editar_anuncio(db, usuario, anuncio_id, datos)


@router.post("/{id}/pausar", response_model=AnuncioDetalle)
def pausar(anuncio_id: AnuncioId, usuario: Vendedor, db: SesionDb):
    """`aprobado` → `pausado` (T8)."""
    return servicio.pausar_anuncio(db, usuario, anuncio_id)


@router.post("/{id}/reanudar", response_model=AnuncioDetalle)
def reanudar(anuncio_id: AnuncioId, usuario: Vendedor, db: SesionDb):
    """`pausado` → `aprobado` (T9)."""
    return servicio.reanudar_anuncio(db, usuario, anuncio_id)


@router.delete("/{id}", status_code=status.HTTP_204_NO_CONTENT)
def eliminar(
    anuncio_id: AnuncioId,
    usuario: Vendedor,
    db: SesionDb,
    almacenamiento: AlmacenamientoActual,
) -> Response:
    """Elimina el anuncio en cualquier estado, con sus fotos (filas y archivos) (RN-28)."""
    servicio.eliminar_anuncio(db, almacenamiento, usuario, anuncio_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{id}/fotos", response_model=list[FotoRespuesta], status_code=status.HTTP_201_CREATED)
def subir_fotos(
    anuncio_id: AnuncioId,
    archivos: Annotated[list[UploadFile], File()],
    usuario: Vendedor,
    db: SesionDb,
    almacenamiento: AlmacenamientoActual,
):
    """Sube una o varias fotos al final del anuncio (RN-29 a RN-33)."""
    return servicio.subir_fotos(
        db, almacenamiento, usuario, anuncio_id, [archivo.file for archivo in archivos]
    )


@router.delete("/{id}/fotos/{foto_id}", response_model=list[FotoRespuesta])
def borrar_foto(
    anuncio_id: AnuncioId,
    foto_id: FotoId,
    usuario: Vendedor,
    db: SesionDb,
    almacenamiento: AlmacenamientoActual,
):
    """Borra una foto y renumera las demás (RN-32)."""
    return servicio.borrar_foto(db, almacenamiento, usuario, anuncio_id, foto_id)
