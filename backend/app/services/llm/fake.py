"""Proveedor falso, determinista y sin red, para pruebas y CI (RN-65)."""

import math
import re
import unicodedata
from zlib import crc32

from app.services.llm.base import DIMENSIONES, Mensaje

RESPUESTA_SIN_CATALOGO = "Respuesta de prueba del proveedor fake."
_PALABRAS = re.compile(r"[a-z0-9]+")
_CATALOGO = re.compile(r"<catalogo>(.*?)</catalogo>", re.DOTALL)
_ID = re.compile(r"\[#(\d+)\]")


def _normalizar(texto: str) -> str:
    descompuesto = unicodedata.normalize("NFKD", texto.lower())
    return "".join(c for c in descompuesto if not unicodedata.combining(c))


class FakeProvider:
    modelo_embeddings = "fake:bolsa-de-palabras-768"

    def generar_respuesta(self, system: str, mensajes: list[Mensaje]) -> str:
        ultimo = mensajes[-1].texto if mensajes else ""
        bloque = _CATALOGO.search(ultimo)
        ids = _ID.findall(bloque.group(1)) if bloque else []
        if not ids:
            return RESPUESTA_SIN_CATALOGO
        citas = ", ".join(f"[#{i}]" for i in ids)
        return f"Según el catálogo, estas opciones cumplen lo que buscas: {citas}."

    def embeber(self, textos: list[str]) -> list[list[float]]:
        return [self._vector(t) for t in textos]

    @staticmethod
    def _vector(texto: str) -> list[float]:
        vector = [0.0] * DIMENSIONES
        palabras = _PALABRAS.findall(_normalizar(texto))
        if not palabras:
            vector[0] = 1.0
            return vector
        for palabra in palabras:
            vector[crc32(palabra.encode("utf-8")) % DIMENSIONES] += 1.0
        norma = math.sqrt(sum(x * x for x in vector))
        return [x / norma for x in vector]
