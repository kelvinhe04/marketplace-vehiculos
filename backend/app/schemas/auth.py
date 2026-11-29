from typing import Annotated, Any, Literal

from pydantic import BaseModel, BeforeValidator, EmailStr, StringConstraints
from pydantic_core import PydanticCustomError

from app.schemas.usuario import UsuarioRespuesta

EMAIL_MAX = 255


def _normalizar_email(valor: Any) -> Any:
    """Sin espacios a los lados y en minúsculas (RN-3); verifica el largo antes del formato."""
    if not isinstance(valor, str):
        return valor
    email = valor.strip().lower()
    if len(email) > EMAIL_MAX:
        raise PydanticCustomError(
            "string_too_long",
            "String should have at most {max_length} characters",
            {"max_length": EMAIL_MAX},
        )
    return email


def _telefono_vacio_es_nulo(valor: Any) -> Any:
    """Recorta el teléfono y deja el vacío como nulo (RN-5)."""
    if isinstance(valor, str):
        valor = valor.strip()
        return valor or None
    return valor


Nombre = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100)]
EmailRegistro = Annotated[EmailStr, BeforeValidator(_normalizar_email)]
EmailLogin = Annotated[str, BeforeValidator(_normalizar_email)]
Telefono = Annotated[
    Annotated[str, StringConstraints(min_length=7, max_length=20, pattern=r"^[0-9 +\-()]+$")]
    | None,
    BeforeValidator(_telefono_vacio_es_nulo),
]


class RegistroEntrada(BaseModel):
    nombre: Nombre
    email: EmailRegistro
    password: Annotated[str, StringConstraints(min_length=8, max_length=128)]
    telefono: Telefono = None
    # `admin` no se puede elegir al registrarse (RN-2): cae en "valor no permitido".
    rol: Literal["comprador", "vendedor"]


class LoginEntrada(BaseModel):
    email: EmailLogin
    password: str


class AuthRespuesta(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    usuario: UsuarioRespuesta
