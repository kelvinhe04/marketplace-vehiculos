"""Manejo global de errores: convierte el 422 de FastAPI al formato de la spec (api.md).

El `detail` es un solo texto en español, `"<campo>: <mensaje>"`, calculado con el primer error.
"""

from typing import Any

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

MENSAJE_JSON_INVALIDO = "El cuerpo de la petición no es un JSON válido."
MENSAJE_EMAIL_INVALIDO = "no es un email válido"
MENSAJE_OTRO = "valor no válido"
PREFIJO_EMAIL_PYDANTIC = "value is not a valid email address"
PREFIJO_VALUE_ERROR = "Value error, "

# Primer elemento de `loc`: de dónde viene el dato, no es el nombre de un campo.
UBICACIONES = {"body", "query", "path", "header", "cookie"}


def _campo(loc: tuple[Any, ...]) -> str | None:
    """Último nombre de campo de la ubicación (los índices de lista se saltan)."""
    for parte in reversed(loc):
        if isinstance(parte, str):
            return parte
    return None


def _mensaje(error: dict[str, Any]) -> str:
    """Mensaje en español según el tipo de error de Pydantic."""
    tipo = error["type"]
    ctx = error.get("ctx") or {}

    match tipo:
        case "missing":
            return "es obligatorio"
        case "string_too_short":
            return f"debe tener al menos {ctx['min_length']} caracteres"
        case "string_too_long":
            return f"debe tener como máximo {ctx['max_length']} caracteres"
        case "too_short":
            return f"debe tener al menos {ctx['min_length']} elementos"
        case "too_long":
            return f"debe tener como máximo {ctx['max_length']} elementos"
        case "greater_than_equal":
            return f"debe ser mayor o igual a {ctx['ge']}"
        case "less_than_equal":
            return f"debe ser menor o igual a {ctx['le']}"
        case "int_parsing" | "int_type":
            return "debe ser un número entero"
        case "bool_parsing" | "bool_type":
            return "debe ser verdadero o falso"
        case "literal_error" | "enum":
            return "valor no permitido"
        case "value_error":
            if error.get("msg", "").startswith(PREFIJO_EMAIL_PYDANTIC):
                return MENSAJE_EMAIL_INVALIDO
            # Validación propia: el mensaje es el del ValueError, sin el prefijo de Pydantic.
            return error.get("msg", MENSAJE_OTRO).removeprefix(PREFIJO_VALUE_ERROR)
        case _:
            return MENSAJE_OTRO


def mensaje_de_validacion(errores: list[dict[str, Any]]) -> str:
    """Arma el `detail` del 422 a partir del primer error de validación."""
    if not errores:
        return MENSAJE_OTRO
    error = errores[0]
    if error["type"] == "json_invalid":
        return MENSAJE_JSON_INVALIDO

    mensaje = _mensaje(error)
    campo = _campo(tuple(error.get("loc", ())))
    # Una validación propia que combina campos (por ejemplo, condición y kilometraje) no tiene
    # un campo en `loc` y ya trae su nombre en el texto: se devuelve tal cual.
    es_propia_sin_campo = error["type"] == "value_error" and campo in (None, *UBICACIONES)
    if es_propia_sin_campo or campo is None:
        return mensaje
    return f"{campo}: {mensaje}"


async def manejar_error_de_validacion(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    return JSONResponse(status_code=422, content={"detail": mensaje_de_validacion(exc.errors())})
