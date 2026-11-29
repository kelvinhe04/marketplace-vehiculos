from datetime import UTC, datetime
from typing import Annotated, Literal, Self

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    model_validator,
)

ANIO_MINIMO = 1980
KM_MAXIMO_NUEVO = 500

# Texto recortado (RN-18): un texto con solo espacios cuenta como vacío y falla el largo mínimo.
Texto50 = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)]
Texto80 = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Texto30 = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=30)]
Texto100 = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
TextoDescripcion = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)
]


def _anio_maximo() -> int:
    """Año actual + 1, con el año UTC del momento en que se valida (RN-17)."""
    return datetime.now(UTC).year + 1


def _validar_anio(anio: int) -> int:
    maximo = _anio_maximo()
    if not ANIO_MINIMO <= anio <= maximo:
        raise ValueError(f"debe estar entre {ANIO_MINIMO} y {maximo}")
    return anio


def _a_utc(valor: datetime) -> datetime:
    return valor.astimezone(UTC)


FechaUtc = Annotated[datetime, AfterValidator(_a_utc)]

# Los números son enteros estrictos: "16900", 16900.5 o true no se aceptan (RN-19).
Anio = Annotated[int, Field(strict=True), AfterValidator(_validar_anio)]
Precio = Annotated[int, Field(strict=True, ge=100, le=1_000_000)]
Kilometraje = Annotated[int, Field(strict=True, ge=0, le=1_000_000)]


class AnuncioEntrada(BaseModel):
    """Cuerpo de publicar y editar un anuncio (RN-17). Los campos que no están aquí se ignoran."""

    marca: Texto50
    modelo: Texto80
    anio: Anio
    precio: Precio
    kilometraje: Kilometraje
    condicion: Literal["nuevo", "usado"]
    tipo_carroceria: Literal["sedan", "suv", "pickup", "hatchback", "coupe", "van", "otro"]
    transmision: Literal["automatica", "manual"]
    combustible: Literal["gasolina", "diesel", "hibrido", "electrico"]
    color: Texto30
    ubicacion: Texto100
    descripcion: TextoDescripcion
    caracteristicas: Annotated[list[Texto50], Field(max_length=20)] = Field(default_factory=list)

    @model_validator(mode="after")
    def limitar_km_del_vehiculo_nuevo(self) -> Self:
        """Un vehículo nuevo tiene como máximo 500 km (RN-17).

        Es una validación de modelo: corre solo cuando cada campo ya pasó su propia validación.
        """
        if self.condicion == "nuevo" and self.kilometraje > KM_MAXIMO_NUEVO:
            raise ValueError(
                f"kilometraje: un vehículo nuevo debe tener como máximo {KM_MAXIMO_NUEVO} km"
            )
        return self


class FotoRespuesta(BaseModel):
    """Esquema `Foto` de la API."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    url: str
    orden: int


class VendedorDetalle(BaseModel):
    """Datos de contacto del vendedor dentro de `AnuncioDetalle`."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    nombre: str
    telefono: str
    email: str


class AnuncioDetalle(BaseModel):
    """Esquema `AnuncioDetalle` de la API."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    vendedor: VendedorDetalle
    marca: str
    modelo: str
    anio: int
    precio: int
    kilometraje: int
    condicion: Literal["nuevo", "usado"]
    tipo_carroceria: Literal["sedan", "suv", "pickup", "hatchback", "coupe", "van", "otro"]
    transmision: Literal["automatica", "manual"]
    combustible: Literal["gasolina", "diesel", "hibrido", "electrico"]
    color: str
    ubicacion: str
    descripcion: str
    caracteristicas: list[str]
    estado: Literal["pendiente", "aprobado", "rechazado", "pausado", "retirado"]
    motivo_rechazo: str | None
    fotos: list[FotoRespuesta]
    creado_en: FechaUtc
    actualizado_en: FechaUtc
    aprobado_en: FechaUtc | None
