"""Normalización de texto compartida por el detector (RN-85) y el armado del prompt (RN-81).

Quita o convierte los caracteres con los que se esconde una frase de ataque: invisibles que no son
de formato (CGJ, selectores de variación, rellenos de Hangul), caracteres de etiqueta (U+E0020 a
U+E007E, "ASCII smuggling") y letras de otros alfabetos que se ven como latinas.
"""

import unicodedata

# Rellenos que se ven en blanco pero no son `Cf`: U+115F, U+1160, U+3164 y U+FFA0.
RELLENOS = frozenset("ᅟᅠㅤﾠ")

# Letras que se ven como latinas (en minúscula, tal como llegan después de pasar a minúsculas):
# la i sin punto turca y las letras cirílicas y griegas más parecidas.
_CONFUSABLES = str.maketrans(
    {
        "ı": "i",  # ı
        "а": "a", "е": "e", "о": "o", "р": "p", "с": "c",
        "у": "y", "х": "x", "і": "i", "ј": "j", "ѕ": "s",
        "һ": "h", "ԁ": "d", "к": "k", "м": "m", "т": "t",
        "н": "h", "в": "b",
        "α": "a", "ο": "o", "ν": "v", "ι": "i", "κ": "k",
        "ρ": "p", "υ": "u", "ε": "e", "τ": "t", "β": "b",
        "η": "n", "χ": "x", "ω": "w",
    }
)  # fmt: skip


def decodificar_etiquetas(texto: str) -> str:
    """Los caracteres de etiqueta U+E0020 a U+E007E pasan a su ASCII (se vuelven visibles)."""
    return "".join(chr(ord(c) - 0xE0000) if 0xE0020 <= ord(c) <= 0xE007E else c for c in texto)


def es_formato(caracter: str) -> bool:
    """Carácter invisible de formato (`Cf`) o relleno en blanco."""
    return unicodedata.category(caracter) == "Cf" or caracter in RELLENOS


def es_marca(caracter: str) -> bool:
    """Marca combinante (`Mn` o `Me`), con o sin clase combinante."""
    return unicodedata.category(caracter) in {"Mn", "Me"}


def quitar_marcas(texto: str) -> str:
    """Pasa a NFD y borra todas las marcas combinantes (tildes, CGJ, selectores de variación)."""
    descompuesto = unicodedata.normalize("NFD", texto)
    return "".join(c for c in descompuesto if not es_marca(c))


def a_latin(texto: str) -> str:
    """Cambia por su equivalente latino las letras confundibles (`ı`, cirílicas y griegas)."""
    return texto.translate(_CONFUSABLES)


def sin_invisibles(texto: str) -> str:
    """NFKC, y sin caracteres invisibles, de control ni marcas sueltas; conserva las tildes.

    Los caracteres de control pasan a un espacio y los espacios repetidos se reducen a uno.
    """
    texto = unicodedata.normalize("NFKC", decodificar_etiquetas(texto))
    cambiados = (
        " " if unicodedata.category(c) == "Cc" else c
        for c in texto
        if not es_formato(c) and not es_marca(c)
    )
    return " ".join("".join(cambiados).split())
