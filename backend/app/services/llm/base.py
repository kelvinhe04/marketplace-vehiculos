"""Interfaz común de los proveedores de LLM y sus errores (RN-59, RN-62, RN-64)."""

import logging
from dataclasses import dataclass
from typing import Literal, Protocol

import httpx

logger = logging.getLogger(__name__)

DIMENSIONES = 768
TEMPERATURA = 0.2
MAX_TOKENS_SALIDA = 512
TIMEOUT_SEGUNDOS = 60.0


class LLMError(Exception):
    """Base de los errores del proveedor de LLM."""


class LLMNoConfigurado(LLMError):
    """Falta la clave de API o el modelo que necesita el proveedor."""


class LLMCuotaAgotada(LLMError):
    """El proveedor respondió 429."""


class LLMNoDisponible(LLMError):
    """Sin conexión, tiempo agotado, error 5xx, respuesta inesperada o vector inválido."""


@dataclass(frozen=True)
class Mensaje:
    rol: Literal["usuario", "asistente"]
    texto: str


class LLMProvider(Protocol):
    modelo_embeddings: str

    def generar_respuesta(self, system: str, mensajes: list[Mensaje]) -> str: ...

    def embeber(self, textos: list[str]) -> list[list[float]]: ...


def post_json(
    proveedor: str,
    url: str,
    cuerpo: dict,
    headers: dict[str, str] | None = None,
    transport: httpx.BaseTransport | None = None,
) -> dict:
    """POST con JSON, una sola vez (sin reintentos) y con errores traducidos (RN-63, RN-64).

    Los mensajes de error y del log no incluyen la URL ni las cabeceras (RN-66).
    """
    try:
        with httpx.Client(timeout=TIMEOUT_SEGUNDOS, transport=transport) as client:
            respuesta = client.post(url, json=cuerpo, headers=headers)
    except httpx.HTTPError as exc:
        logger.warning("Fallo de conexión con %s: %s", proveedor, type(exc).__name__)
        raise LLMNoDisponible(f"No se pudo conectar con {proveedor}.") from None
    if respuesta.status_code == 429:
        logger.warning("%s respondió 429 (cupo agotado)", proveedor)
        raise LLMCuotaAgotada(f"{proveedor} alcanzó su límite de uso.")
    if respuesta.status_code >= 400:
        logger.warning("%s respondió %s", proveedor, respuesta.status_code)
        raise LLMNoDisponible(f"{proveedor} respondió con error {respuesta.status_code}.")
    try:
        datos = respuesta.json()
    except ValueError:
        raise LLMNoDisponible(f"{proveedor} devolvió una respuesta inesperada.") from None
    if not isinstance(datos, dict):
        raise LLMNoDisponible(f"{proveedor} devolvió una respuesta inesperada.")
    return datos


def validar_vectores(proveedor: str, vectores: object, esperados: int) -> list[list[float]]:
    """Comprueba cantidad y dimensión (768) de los vectores devueltos (RN-62)."""
    if (
        not isinstance(vectores, list)
        or len(vectores) != esperados
        or any(
            not isinstance(v, list)
            or len(v) != DIMENSIONES
            or any(isinstance(x, bool) or not isinstance(x, int | float) for x in v)
            for v in vectores
        )
    ):
        raise LLMNoDisponible(f"{proveedor} devolvió vectores inesperados.")
    return [[float(x) for x in v] for v in vectores]
