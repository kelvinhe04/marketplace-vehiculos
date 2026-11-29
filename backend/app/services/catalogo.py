"""Catálogo público (#8): búsqueda, filtros, orden y paginación (RN-35 a RN-41).

Solo lista anuncios públicos (RN-11): estado `aprobado` y vendedor activo.
"""

import math
import unicodedata
from collections import Counter, defaultdict

from sqlalchemy import ColumnElement, Select, func, select
from sqlalchemy.orm import Session

from app.models.anuncio import Anuncio, Foto
from app.models.usuario import Usuario
from app.schemas.catalogo import (
    AnuncioResumen,
    FiltrosCatalogo,
    OpcionesCatalogo,
    PaginaAnuncios,
)

CARACTER_ESCAPE = "\\"


def _sin_tildes(texto: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFKD", texto) if not unicodedata.combining(c))


def _es_publico() -> list[ColumnElement[bool]]:
    """Condiciones de RN-11. Se usa con `join(Usuario)`."""
    return [Anuncio.estado == "aprobado", Usuario.activo.is_(True)]


def _patron_contiene(palabra: str) -> str:
    """`%palabra%` con los comodines de LIKE escapados, para que `%` y `_` sean texto literal."""
    escapada = (
        palabra.replace(CARACTER_ESCAPE, CARACTER_ESCAPE * 2)
        .replace("%", CARACTER_ESCAPE + "%")
        .replace("_", CARACTER_ESCAPE + "_")
    )
    return f"%{escapada}%"


def _condiciones(filtros: FiltrosCatalogo) -> list[ColumnElement[bool]]:
    condiciones = _es_publico()

    if filtros.q:
        # Cada palabra debe aparecer en marca, modelo, descripción o alguna característica.
        # Las palabras no tienen espacios, así que no pueden coincidir a caballo entre campos.
        texto = func.unaccent(
            func.concat_ws(
                " ",
                Anuncio.marca,
                Anuncio.modelo,
                Anuncio.descripcion,
                func.array_to_string(Anuncio.caracteristicas, " "),
            )
        )
        for palabra in filtros.q.split():
            condiciones.append(
                texto.ilike(func.unaccent(_patron_contiene(palabra)), escape=CARACTER_ESCAPE)
            )

    if filtros.marca:
        condiciones.append(
            func.unaccent(func.lower(Anuncio.marca)) == func.unaccent(filtros.marca.lower())
        )
    if filtros.anio_min is not None:
        condiciones.append(Anuncio.anio >= filtros.anio_min)
    if filtros.anio_max is not None:
        condiciones.append(Anuncio.anio <= filtros.anio_max)
    if filtros.precio_min is not None:
        condiciones.append(Anuncio.precio >= filtros.precio_min)
    if filtros.precio_max is not None:
        condiciones.append(Anuncio.precio <= filtros.precio_max)
    if filtros.km_max is not None:
        condiciones.append(Anuncio.kilometraje <= filtros.km_max)
    if filtros.tipo_carroceria:
        condiciones.append(Anuncio.tipo_carroceria == filtros.tipo_carroceria)
    if filtros.transmision:
        condiciones.append(Anuncio.transmision == filtros.transmision)
    if filtros.combustible:
        condiciones.append(Anuncio.combustible == filtros.combustible)
    if filtros.condicion:
        condiciones.append(Anuncio.condicion == filtros.condicion)
    return condiciones


def _orden(orden: str) -> list[ColumnElement]:
    """Orden de RN-39; siempre desempata por `id` descendente."""
    principal = {
        "recientes": Anuncio.aprobado_en.desc(),
        "precio_asc": Anuncio.precio.asc(),
        "precio_desc": Anuncio.precio.desc(),
        "km_asc": Anuncio.kilometraje.asc(),
        "anio_desc": Anuncio.anio.desc(),
    }[orden]
    return [principal, Anuncio.id.desc()]


def _consulta_items(filtros: FiltrosCatalogo) -> Select:
    portada = (
        select(Foto.url)
        .where(Foto.anuncio_id == Anuncio.id, Foto.orden == 0)
        .limit(1)
        .scalar_subquery()
    )
    return (
        select(
            Anuncio.id,
            Anuncio.marca,
            Anuncio.modelo,
            Anuncio.anio,
            Anuncio.precio,
            Anuncio.kilometraje,
            Anuncio.condicion,
            Anuncio.tipo_carroceria,
            Anuncio.transmision,
            Anuncio.combustible,
            Anuncio.ubicacion,
            portada.label("foto_portada"),
        )
        .join(Usuario, Usuario.id == Anuncio.vendedor_id)
        .where(*_condiciones(filtros))
        .order_by(*_orden(filtros.orden))
        .limit(filtros.page_size)
        .offset((filtros.page - 1) * filtros.page_size)
    )


def listar_catalogo(db: Session, filtros: FiltrosCatalogo) -> PaginaAnuncios:
    """Página de anuncios públicos que cumplen todos los filtros."""
    total = db.scalar(
        select(func.count())
        .select_from(Anuncio)
        .join(Usuario, Usuario.id == Anuncio.vendedor_id)
        .where(*_condiciones(filtros))
    )
    filas = db.execute(_consulta_items(filtros)).mappings().all()
    return PaginaAnuncios(
        items=[AnuncioResumen.model_validate(dict(fila)) for fila in filas],
        total=total or 0,
        page=filtros.page,
        page_size=filtros.page_size,
        pages=math.ceil((total or 0) / filtros.page_size),
    )


def obtener_opciones(db: Session) -> OpcionesCatalogo:
    """Marcas de los anuncios públicos (RN-41) y los valores permitidos de los filtros.

    Una marca escrita con distintas mayúsculas o tildes aparece una sola vez, con la forma que
    más se repite (si empatan, la primera en orden alfabético).
    """
    filas = db.execute(
        select(Anuncio.marca, func.count())
        .join(Usuario, Usuario.id == Anuncio.vendedor_id)
        .where(*_es_publico())
        .group_by(Anuncio.marca)
    ).all()

    formas_por_marca: dict[str, Counter[str]] = defaultdict(Counter)
    for marca, cantidad in filas:
        formas_por_marca[_sin_tildes(marca).lower()][marca] += cantidad

    marcas = [
        min(formas, key=lambda forma: (-formas[forma], forma))
        for _, formas in sorted(formas_por_marca.items())
    ]
    return OpcionesCatalogo(marcas=marcas)
