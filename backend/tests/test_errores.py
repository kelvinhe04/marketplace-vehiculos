"""Pruebas unitarias del formato de los errores 422 (`specs/api.md`, "Mensajes de validación").

El mensaje lo arma `app/core/errors.py` para toda la API; el registro y el login (#6) son los
primeros endpoints que lo usan y sus criterios (CA-6.4 y siguientes) están en `test_auth.py`.
"""

from app.core.errors import mensaje_de_validacion


def test_mensajes_de_validacion_de_la_tabla() -> None:
    def error(tipo: str, loc: tuple, **ctx: object) -> dict:
        return {"type": tipo, "loc": loc, "msg": "", "ctx": ctx}

    assert (
        mensaje_de_validacion([error("too_long", ("body", "caracteristicas"), max_length=20)])
        == "caracteristicas: debe tener como máximo 20 elementos"
    )
    assert (
        mensaje_de_validacion([error("int_parsing", ("body", "caracteristicas", 3))])
        == "caracteristicas: debe ser un número entero"
    )
    assert (
        mensaje_de_validacion([error("greater_than_equal", ("body", "precio"), ge=100)])
        == "precio: debe ser mayor o igual a 100"
    )
    assert (
        mensaje_de_validacion([error("less_than_equal", ("query", "page_size"), le=50)])
        == "page_size: debe ser menor o igual a 50"
    )
    assert mensaje_de_validacion([error("bool_type", ("body", "activo"))]) == (
        "activo: debe ser verdadero o falso"
    )
    assert mensaje_de_validacion([error("string_type", ("body", "color"))]) == (
        "color: valor no válido"
    )
    propio = {
        "type": "value_error",
        "loc": ("body",),
        "msg": "Value error, kilometraje: un vehículo nuevo debe tener como máximo 500 km",
        "ctx": {},
    }
    assert mensaje_de_validacion([propio]) == (
        "kilometraje: un vehículo nuevo debe tener como máximo 500 km"
    )
    por_campo = {
        "type": "value_error",
        "loc": ("body", "anio"),
        "msg": "Value error, debe estar entre 1980 y 2027",
        "ctx": {},
    }
    assert mensaje_de_validacion([por_campo]) == "anio: debe estar entre 1980 y 2027"
