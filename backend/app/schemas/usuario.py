from datetime import UTC, datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict


def _a_utc(valor: datetime) -> datetime:
    return valor.astimezone(UTC)


class UsuarioRespuesta(BaseModel):
    """Esquema `Usuario` de la API. Nunca incluye la contraseña ni su hash (RN-4)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    nombre: str
    email: str
    telefono: str | None
    rol: Literal["comprador", "vendedor", "admin"]
    activo: bool
    # Fecha en UTC (ISO 8601 con "Z"), sin importar la zona horaria de la conexión.
    creado_en: Annotated[datetime, AfterValidator(_a_utc)]
