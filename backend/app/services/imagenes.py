"""Validación de las fotos subidas (RN-30): formato por la firma del archivo y tamaño máximo."""

from dataclasses import dataclass
from typing import BinaryIO

TAMANO_MAXIMO_BYTES = 5 * 1024 * 1024  # 5 242 880 bytes (RN-30)

MENSAJE_FORMATO_NO_PERMITIDO = "Formato de imagen no permitido. Usa JPG, PNG o WEBP."
MENSAJE_FOTO_MUY_PESADA = "Cada foto debe pesar como máximo 5 MB."

_FIRMA_JPEG = b"\xff\xd8\xff"
_FIRMA_PNG = b"\x89PNG\r\n\x1a\n"
_LARGO_CABECERA = 12  # lo que hace falta para reconocer los tres formatos


class FormatoNoPermitido(ValueError):
    """El archivo no es JPG, PNG ni WEBP según su contenido."""


class ImagenMuyPesada(ValueError):
    """El archivo pesa más de 5 MB."""


@dataclass(frozen=True)
class Imagen:
    """Una foto ya validada: su contenido y el formato detectado."""

    contenido: bytes
    extension: str  # "jpg", "png" o "webp"
    content_type: str


def detectar_formato(cabecera: bytes) -> tuple[str, str] | None:
    """Reconoce el formato por la firma. Devuelve `(extensión, content-type)` o `None`.

    Nunca se usan la extensión ni el `Content-Type` que envía el cliente.
    """
    if cabecera.startswith(_FIRMA_JPEG):
        return "jpg", "image/jpeg"
    if cabecera.startswith(_FIRMA_PNG):
        return "png", "image/png"
    # WEBP: contenedor RIFF, 4 bytes de tamaño y la marca "WEBP".
    if cabecera[:4] == b"RIFF" and cabecera[8:12] == b"WEBP":
        return "webp", "image/webp"
    return None


def leer_imagen(archivo: BinaryIO) -> Imagen:
    """Lee y valida un archivo subido: primero el formato, después el tamaño.

    Lanza `FormatoNoPermitido` o `ImagenMuyPesada`. Lee como máximo 5 MB + 1 byte, así un archivo
    enorme no se carga entero en memoria.
    """
    archivo.seek(0)
    cabecera = archivo.read(_LARGO_CABECERA)
    formato = detectar_formato(cabecera)
    if formato is None:
        raise FormatoNoPermitido(MENSAJE_FORMATO_NO_PERMITIDO)

    resto = archivo.read(TAMANO_MAXIMO_BYTES + 1 - len(cabecera))
    contenido = cabecera + resto
    if len(contenido) > TAMANO_MAXIMO_BYTES:
        raise ImagenMuyPesada(MENSAJE_FOTO_MUY_PESADA)

    extension, content_type = formato
    return Imagen(contenido=contenido, extension=extension, content_type=content_type)
