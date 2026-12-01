"""Esquemas del catálogo público (#8): filtros de consulta, tarjetas y página de resultados."""

from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

TipoCarroceria = Literal["sedan", "suv", "pickup", "hatchback", "coupe", "van", "otro"]
Transmision = Literal["automatica", "manual"]
Combustible = Literal["gasolina", "diesel", "hibrido", "electrico"]
Condicion = Literal["nuevo", "usado"]
Orden = Literal["recientes", "precio_asc", "precio_desc", "km_asc", "anio_desc"]

TIPOS_CARROCERIA = ["sedan", "suv", "pickup", "hatchback", "coupe", "van", "otro"]
TRANSMISIONES = ["automatica", "manual"]
COMBUSTIBLES = ["gasolina", "diesel", "hibrido", "electrico"]
CONDICIONES = ["nuevo", "usado"]
ORDENES = ["recientes", "precio_asc", "precio_desc", "km_asc", "anio_desc"]

Anio = Annotated[int, Field(ge=1980, le=2100)]
Precio = Annotated[int, Field(ge=0, le=1_000_000)]
Kilometraje = Annotated[int, Field(ge=0, le=1_000_000)]
Texto = Annotated[str, StringConstraints(strip_whitespace=True)]


class FiltrosCatalogo(BaseModel):
    """Query de `GET /api/anuncios` (RN-36 a RN-40). Todos los parámetros son opcionales."""

    q: Annotated[Texto, Field(min_length=1, max_length=100)] | None = None
    marca: Texto | None = None
    anio_min: Anio | None = None
    anio_max: Anio | None = None
    precio_min: Precio | None = None
    precio_max: Precio | None = None
    km_max: Kilometraje | None = None
    tipo_carroceria: TipoCarroceria | None = None
    transmision: Transmision | None = None
    combustible: Combustible | None = None
    condicion: Condicion | None = None
    orden: Orden = "recientes"
    page: Annotated[int, Field(ge=1, le=10_000)] = 1
    page_size: Annotated[int, Field(ge=1, le=50)] = 12

    @model_validator(mode="before")
    @classmethod
    def ignorar_parametros_vacios(cls, datos: Any) -> Any:
        """Un parámetro vacío o con solo espacios cuenta como no enviado (api.md)."""
        if isinstance(datos, dict):
            return {
                clave: valor
                for clave, valor in datos.items()
                if not (isinstance(valor, str) and not valor.strip())
            }
        return datos


class AnuncioResumen(BaseModel):
    """Esquema `AnuncioResumen` de la API (tarjetas del catálogo)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    marca: str
    modelo: str
    anio: int
    precio: int
    kilometraje: int
    condicion: Condicion
    tipo_carroceria: TipoCarroceria
    transmision: Transmision
    combustible: Combustible
    ubicacion: str
    foto_portada: str | None


class PaginaAnuncios(BaseModel):
    """Página de resultados con el formato de "Paginación" de la API."""

    items: list[AnuncioResumen]
    total: int
    page: int
    page_size: int
    pages: int


class OpcionesCatalogo(BaseModel):
    """Respuesta de `GET /api/anuncios/opciones` (RN-41)."""

    marcas: list[str]
    tipos_carroceria: list[str] = TIPOS_CARROCERIA
    transmisiones: list[str] = TRANSMISIONES
    combustibles: list[str] = COMBUSTIBLES
    condiciones: list[str] = CONDICIONES
    ordenes: list[str] = ORDENES


class AnuncioComparado(AnuncioResumen):
    """Esquema `AnuncioComparado` de la API (comparador, #10)."""

    color: str
    caracteristicas: list[str]
