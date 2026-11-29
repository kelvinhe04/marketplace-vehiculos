"""Almacenamiento de las fotos de los anuncios (RN-33).

Una interfaz (`Almacenamiento`) y dos implementaciones:

- `AlmacenamientoCloudinary`, si `CLOUDINARY_URL` tiene valor.
- `AlmacenamientoLocal`, si no: guarda en `backend/uploads/`, que `main.py` sirve en `/uploads`.
"""

import logging
import uuid
from abc import ABC, abstractmethod
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlparse

import cloudinary
import cloudinary.uploader

from app.config import get_settings
from app.services.imagenes import Imagen

logger = logging.getLogger(__name__)

# backend/uploads/ (este archivo está en backend/app/services/).
UPLOADS_DIR = Path(__file__).resolve().parents[2] / "uploads"
URL_BASE_LOCAL = "/uploads"
CARPETA_CLOUDINARY = "marketplace/anuncios"


@dataclass(frozen=True)
class FotoGuardada:
    """Resultado de guardar una foto: lo que se escribe en las columnas `url` y `public_id`."""

    url: str
    public_id: str


class ErrorAlmacenamiento(Exception):
    """No se pudo guardar o borrar un archivo en el almacenamiento."""


class Almacenamiento(ABC):
    @abstractmethod
    def guardar(self, anuncio_id: int, imagen: Imagen) -> FotoGuardada:
        """Guarda la imagen del anuncio con un nombre nuevo y devuelve su `url` y `public_id`."""

    @abstractmethod
    def borrar(self, public_id: str) -> None:
        """Borra el archivo con ese `public_id`. Si ya no existe, no es un error."""


class AlmacenamientoLocal(Almacenamiento):
    """Disco local: `<raiz>/anuncios/<anuncio_id>/<uuid>.<ext>`."""

    def __init__(self, raiz: Path = UPLOADS_DIR) -> None:
        self.raiz = raiz

    def guardar(self, anuncio_id: int, imagen: Imagen) -> FotoGuardada:
        # El nombre es aleatorio y la extensión sale del formato detectado (RN-33).
        public_id = f"anuncios/{anuncio_id}/{uuid.uuid4().hex}.{imagen.extension}"
        destino = self.raiz / public_id
        try:
            destino.parent.mkdir(parents=True, exist_ok=True)
            destino.write_bytes(imagen.contenido)
        except OSError as error:
            raise ErrorAlmacenamiento("No se pudo guardar la foto en el disco.") from error
        return FotoGuardada(url=f"{URL_BASE_LOCAL}/{public_id}", public_id=public_id)

    def borrar(self, public_id: str) -> None:
        archivo = (self.raiz / public_id).resolve()
        # Defensa en profundidad: nunca se borra nada fuera de la carpeta de fotos.
        if not archivo.is_relative_to(self.raiz.resolve()) or archivo == self.raiz.resolve():
            raise ErrorAlmacenamiento("Ruta de foto no válida.")
        try:
            archivo.unlink(missing_ok=True)
            # Si la carpeta del anuncio quedó vacía, se quita (si no está vacía, falla y se ignora).
            try:
                archivo.parent.rmdir()
            except OSError:
                pass
        except OSError as error:
            raise ErrorAlmacenamiento("No se pudo borrar la foto del disco.") from error


class AlmacenamientoCloudinary(Almacenamiento):
    """Cloudinary: carpeta `marketplace/anuncios/<anuncio_id>`. `url` = `secure_url`."""

    def __init__(self, cloudinary_url: str, uploader: Any = None) -> None:
        self._configurar(cloudinary_url)
        # Se llama como `cloudinary.uploader.upload(...)` (atributo del módulo, no copiado) para
        # que las pruebas puedan simular el cliente.
        self._uploader = uploader if uploader is not None else cloudinary.uploader

    @staticmethod
    def _configurar(cloudinary_url: str) -> None:
        """Lee `cloudinary://<api_key>:<api_secret>@<cloud_name>` sin dejar la clave en errores."""
        partes = urlparse(cloudinary_url)
        # `hostname` pasa a minúsculas; el nombre de la nube se toma tal cual viene.
        cloud_name = partes.netloc.rpartition("@")[2]
        if partes.scheme != "cloudinary" or not cloud_name:
            raise ErrorAlmacenamiento(
                "CLOUDINARY_URL no es válida: debe ser cloudinary://<api_key>:<api_secret>@<cloud>."
            )
        cloudinary.config(
            cloud_name=cloud_name,
            api_key=unquote(partes.username or ""),
            api_secret=unquote(partes.password or ""),
            secure=True,
        )

    def guardar(self, anuncio_id: int, imagen: Imagen) -> FotoGuardada:
        try:
            respuesta = self._uploader.upload(
                imagen.contenido,
                folder=f"{CARPETA_CLOUDINARY}/{anuncio_id}",
                resource_type="image",
            )
            return FotoGuardada(url=respuesta["secure_url"], public_id=respuesta["public_id"])
        except Exception as error:
            # No se incluye el detalle del error: podría traer datos de la cuenta.
            logger.error("Cloudinary no pudo guardar la foto (%s).", type(error).__name__)
            raise ErrorAlmacenamiento("No se pudo guardar la foto en Cloudinary.") from error

    def borrar(self, public_id: str) -> None:
        try:
            self._uploader.destroy(public_id, resource_type="image", invalidate=True)
        except Exception as error:
            logger.error("Cloudinary no pudo borrar la foto (%s).", type(error).__name__)
            raise ErrorAlmacenamiento("No se pudo borrar la foto de Cloudinary.") from error


def crear_almacenamiento() -> Almacenamiento:
    """Elige el almacenamiento según `CLOUDINARY_URL` (RN-33). Se lee en cada llamada."""
    cloudinary_url = get_settings().cloudinary_url.strip()
    if cloudinary_url:
        return AlmacenamientoCloudinary(cloudinary_url)
    return AlmacenamientoLocal()
