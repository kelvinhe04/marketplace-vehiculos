"""Extracción de filtros del mensaje con reglas deterministas, sin LLM (#16, RN-77).

Solo se usa el mensaje actual. Es una función pura: las marcas del catálogo llegan por parámetro.
"""

import re
import unicodedata
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import UTC, datetime

ANIO_MINIMO = 1980
VENTANA_COMPARADOR = 3  # palabras anteriores al número donde se busca el comparador
VENTANA_CANTIDAD = 4  # palabras anteriores al número donde se busca "kilometraje" o "precio"


def _frases(*textos: str) -> list[tuple[str, ...]]:
    return [tuple(texto.split()) for texto in textos]


# Categorías (RN-77): valor -> frases (tuplas de palabras ya normalizadas).
TIPOS_CARROCERIA = {
    "sedan": _frases("sedan", "sedanes"),
    "suv": _frases("suv", "suvs", "camioneta", "camionetas"),
    "pickup": _frases("pickup", "pickups", "pick up", "picop"),
    "hatchback": _frases("hatchback", "hatchbacks", "hatch"),
    "coupe": _frases("coupe", "coupes", "cupe"),
    "van": _frases("minivan", "minivans", "vans"),
}
TRANSMISIONES = {
    "automatica": _frases("automatico", "automatica", "automaticos", "automaticas"),
    "manual": _frases("manual", "manuales", "mecanico", "mecanica", "estandar"),
}
COMBUSTIBLES = {
    "gasolina": _frases("gasolina"),
    "diesel": _frases("diesel"),
    "hibrido": _frases("hibrido", "hibrida", "hibridos", "hibridas"),
    "electrico": _frases("electrico", "electrica", "electricos", "electricas"),
}
FRASES_NUEVO = _frases("nuevo", "nueva", "nuevos", "nuevas")
FRASES_USADO = _frases("usado", "usada", "usados", "usadas", "seminuevo", "seminueva", "de segunda")
ANTES_DE_VAN = {"una", "la", "las", "unas"}  # "van" solo cuenta después de estas palabras
ANTES_DE_NUEVO_NO_CUENTA = {"mas", "de"}  # "o más nuevo", "de nuevo"

COMPARADORES_MAXIMO = _frases(
    "menos de",
    "menor a",
    "menor de",
    "hasta",
    "maximo",
    "como maximo",
    "no mas de",
    "por debajo de",
    "debajo de",
    "inferior a",
    "tope de",
)
COMPARADORES_MINIMO = _frases(
    "mas de",
    "mayor a",
    "mayor de",
    "desde",
    "minimo",
    "como minimo",
    "a partir de",
    "por encima de",
    "superior a",
    "posterior a",
)
# Estos solo valen justo después del número.
COMPARADORES_MINIMO_DESPUES = _frases(
    "en adelante", "o mas", "para arriba", "o mas nuevo", "o mas reciente"
)

PALABRAS_PRECIO = {"precio", "presupuesto", "cuesta", "pagar"}

_NUMERO = r"\d{1,3}(?:[ ,.]\d{3})+|\d+"
_TOKEN = re.compile(
    rf"(?<![a-z0-9])(?P<num>{_NUMERO})"
    r"(?:\s*(?P<mult>mil|k)(?![a-z0-9]))?"
    r"(?:\s*(?P<unidad>kms?|kilometros?|dolares|usd)(?![a-z0-9]))?"
    r"(?![a-z0-9])"
    r"|(?P<palabra>[a-z0-9]+)"
)
_CERO_KM = re.compile(r"(?<![a-z0-9])(?:0|cero)\s*(?:km|kms|kilometros?)(?![a-z0-9])")
_PALABRAS = re.compile(r"[a-z0-9]+")


def normalizar(texto: str) -> str:
    """Minúsculas y sin tildes."""
    descompuesto = unicodedata.normalize("NFKD", texto.lower())
    return "".join(c for c in descompuesto if not unicodedata.combining(c))


@dataclass
class FiltrosChat:
    """Filtros que el chat saca del mensaje. Una lista con varios valores significa "o"."""

    marcas: list[str] = field(default_factory=list)
    tipos_carroceria: list[str] = field(default_factory=list)
    transmisiones: list[str] = field(default_factory=list)
    combustibles: list[str] = field(default_factory=list)
    condiciones: list[str] = field(default_factory=list)
    anio_min: int | None = None
    precio_min: int | None = None
    precio_max: int | None = None
    km_max: int | None = None

    def a_dict(self) -> dict[str, object]:
        """Solo los filtros con valor, con los nombres de la spec (útil en las pruebas)."""
        nombres = {
            "marca": self.marcas,
            "tipo_carroceria": self.tipos_carroceria,
            "transmision": self.transmisiones,
            "combustible": self.combustibles,
            "condicion": self.condiciones,
            "anio_min": self.anio_min,
            "precio_min": self.precio_min,
            "precio_max": self.precio_max,
            "km_max": self.km_max,
        }
        return {k: v for k, v in nombres.items() if v not in (None, [])}


@dataclass
class _Numero:
    valor: int
    entero_simple: bool  # solo dígitos, sin separadores de miles
    dolar: bool  # lleva `$` delante
    mult: bool  # seguido de "mil" o "k"
    unidad: str | None  # "km" o "precio" (dólares, usd)


@dataclass
class _Token:
    texto: str = ""  # vacío en los números: no coinciden con ninguna palabra
    numero: _Numero | None = None


def _tokenizar(texto: str) -> list[_Token]:
    tokens: list[_Token] = []
    for m in _TOKEN.finditer(texto):
        if m.group("palabra"):
            tokens.append(_Token(texto=m.group("palabra")))
            continue
        crudo = m.group("num")
        valor = int(re.sub(r"[ ,.]", "", crudo))
        if m.group("mult"):
            valor *= 1000
        unidad = m.group("unidad")
        if unidad is not None:
            unidad = "km" if unidad.startswith("k") else "precio"
        numero = _Numero(
            valor=valor,
            entero_simple=crudo.isdigit(),
            dolar=texto[: m.start()].rstrip().endswith("$"),
            mult=bool(m.group("mult")),
            unidad=unidad,
        )
        tokens.append(_Token(numero=numero))
    return tokens


def _contiene_frase(palabras: list[str], frase: tuple[str, ...]) -> bool:
    n = len(frase)
    return any(tuple(palabras[i : i + n]) == frase for i in range(len(palabras) - n + 1))


def _comparador(palabras: list[str], i: int) -> str | None:
    """ "max", "min" o None para el número que está en la posición `i` (RN-77)."""
    ventana = palabras[max(0, i - VENTANA_COMPARADOR) : i]
    mejor: tuple[int, int, str] | None = None  # (dónde termina, largo, tipo): gana el más cercano
    for tipo, frases in (("max", COMPARADORES_MAXIMO), ("min", COMPARADORES_MINIMO)):
        for frase in frases:
            n = len(frase)
            for j in range(len(ventana) - n + 1):
                if tuple(ventana[j : j + n]) == frase and (mejor is None or (j + n, n) > mejor[:2]):
                    mejor = (j + n, n, tipo)
    if mejor:
        return mejor[2]

    despues = palabras[i + 1 :]
    for tipo, frases in (
        ("max", COMPARADORES_MAXIMO),
        ("min", COMPARADORES_MINIMO + COMPARADORES_MINIMO_DESPUES),
    ):
        if any(tuple(despues[: len(frase)]) == frase for frase in frases):
            return tipo
    return None


def _tipo_cantidad(
    numero: _Numero, previas: list[str], tiene_comparador: bool, anio_maximo: int
) -> str | None:
    """ "km", "precio", "anio" o None (el número no es un filtro), según RN-77."""
    if numero.unidad == "km" or "kilometraje" in previas:
        return "km"
    if numero.dolar or numero.unidad == "precio" or numero.mult or PALABRAS_PRECIO & set(previas):
        return "precio"
    if numero.entero_simple and 1000 <= numero.valor and ANIO_MINIMO <= numero.valor <= anio_maximo:
        return "anio"
    if numero.valor >= 100 and tiene_comparador:
        return "precio"
    return None


def _aplicar(filtros: FiltrosChat, tipo: str, comparador: str | None, valor: int) -> None:
    if tipo == "precio":
        if comparador == "min":
            filtros.precio_min = valor
        else:  # máximo o sin comparador (se toma como presupuesto)
            filtros.precio_max = valor
    elif tipo == "km":
        if comparador != "min":
            filtros.km_max = valor
    elif tipo == "anio" and comparador == "min":
        filtros.anio_min = valor


def _extraer_cantidades(
    filtros: FiltrosChat, tokens: list[_Token], palabras: list[str], anio_maximo: int
) -> None:
    i = 0
    while i < len(tokens):
        numero = tokens[i].numero
        if numero is None:
            i += 1
            continue
        previas = palabras[max(0, i - VENTANA_CANTIDAD) : i]

        # Rango: `entre X y Y`.
        otro = tokens[i + 2].numero if i + 2 < len(tokens) else None
        if i >= 1 and palabras[i - 1] == "entre" and palabras[i + 1 : i + 2] == ["y"] and otro:
            previas_otro = palabras[max(0, i + 2 - VENTANA_CANTIDAD) : i + 2]
            tipos = {
                _tipo_cantidad(numero, previas, True, anio_maximo),
                _tipo_cantidad(otro, previas_otro, True, anio_maximo),
            }
            tipo = next((t for t in ("km", "precio", "anio") if t in tipos), None)
            if tipo:
                minimo, maximo = sorted((numero.valor, otro.valor))
                _aplicar(filtros, tipo, "min", minimo)
                _aplicar(filtros, tipo, "max", maximo)
            i += 3
            continue

        comparador = _comparador(palabras, i)
        tipo = _tipo_cantidad(numero, previas, comparador is not None, anio_maximo)
        if tipo:
            _aplicar(filtros, tipo, comparador, numero.valor)
        i += 1


def _extraer_categorias(filtros: FiltrosChat, palabras: list[str], cero_km: bool) -> None:
    def hay(frases: list[tuple[str, ...]]) -> bool:
        return any(_contiene_frase(palabras, frase) for frase in frases)

    for valor, frases in TIPOS_CARROCERIA.items():
        # `van` también es un verbo: solo cuenta después de "una", "la", "las" o "unas".
        es_van = valor == "van" and any(
            p == "van" and i > 0 and palabras[i - 1] in ANTES_DE_VAN for i, p in enumerate(palabras)
        )
        if hay(frases) or es_van:
            filtros.tipos_carroceria.append(valor)
    for valor, frases in TRANSMISIONES.items():
        if hay(frases):
            filtros.transmisiones.append(valor)
    for valor, frases in COMBUSTIBLES.items():
        if hay(frases):
            filtros.combustibles.append(valor)

    palabras_nuevo = {frase[0] for frase in FRASES_NUEVO}
    es_nuevo = cero_km or any(
        p in palabras_nuevo and (i == 0 or palabras[i - 1] not in ANTES_DE_NUEVO_NO_CUENTA)
        for i, p in enumerate(palabras)
    )
    if es_nuevo:
        filtros.condiciones.append("nuevo")
    if hay(FRASES_USADO):
        filtros.condiciones.append("usado")


def _extraer_marcas(
    filtros: FiltrosChat, palabras: list[str], marcas_catalogo: Iterable[str]
) -> None:
    """Marcas del catálogo que aparecen en el mensaje, en el orden en que aparecen."""
    encontradas: list[tuple[int, str]] = []
    vistas: set[tuple[str, ...]] = set()
    for marca in marcas_catalogo:
        palabras_marca = tuple(_PALABRAS.findall(normalizar(marca)))
        if not palabras_marca or palabras_marca in vistas:
            continue
        n = len(palabras_marca)
        for i in range(len(palabras) - n + 1):
            if tuple(palabras[i : i + n]) == palabras_marca:
                vistas.add(palabras_marca)
                encontradas.append((i, marca))
                break
    filtros.marcas = [marca for _, marca in sorted(encontradas)]


def extraer_filtros(
    mensaje: str, marcas_catalogo: Iterable[str], anio_actual: int | None = None
) -> FiltrosChat:
    """Filtros del mensaje (RN-77). `marcas_catalogo`: marcas de los anuncios públicos."""
    anio_maximo = (anio_actual or datetime.now(UTC).year) + 1
    # "0 km", "cero km" y "cero kilómetros" significan nuevo y no son un filtro de kilometraje.
    texto, cero_km = _CERO_KM.subn(" cerokm ", normalizar(mensaje))

    tokens = _tokenizar(texto)
    palabras = [t.texto for t in tokens]

    filtros = FiltrosChat()
    _extraer_cantidades(filtros, tokens, palabras, anio_maximo)
    _extraer_categorias(filtros, palabras, cero_km > 0)
    _extraer_marcas(filtros, palabras, marcas_catalogo)
    return filtros
