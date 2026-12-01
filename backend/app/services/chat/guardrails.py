"""Guardrails del chat contra prompt injection (#17, RN-84 a RN-91).

- Límite de peticiones por IP y tope diario de llamadas al LLM (RN-84 y RN-91), en memoria.
- Detector de inyección sobre texto (RN-85) y sobre los anuncios (RN-87).
- Validación de la salida del LLM (RN-88).

Los patrones viven aquí como constantes (RN-85). Si se agrega un patrón, se agrega también su
ataque a la lista de `specs/acceptance-criteria.md` y a `tests/test_guardrails.py` (RN-90).
"""

import logging
import re
import threading
import time
import unicodedata
from collections import deque
from collections.abc import Callable, Mapping, Sequence
from datetime import UTC, date, datetime

from app.models.anuncio import Anuncio

logger = logging.getLogger(__name__)

# --- RN-86 y RN-91: mensajes fijos ---

MENSAJE_BLOQUEADO = (
    "No puedo ayudarte con esa solicitud. Solo puedo recomendar y comparar vehículos del catálogo."
)
MENSAJE_LIMITE_IP = "Enviaste demasiados mensajes. Espera un minuto e intenta de nuevo."
LINEA_RESUMEN = "Estos son los vehículos del catálogo que encontré para tu búsqueda:"
LINEA_TOPE_DIARIO = (
    "El asistente alcanzó su límite de respuestas por hoy. "
    "Estos son los vehículos del catálogo que encontré para tu búsqueda:"
)

# --- RN-84: límite por IP ---

MAX_PETICIONES_POR_VENTANA = 10
VENTANA_SEGUNDOS = 60


class LimitadorPorIp:
    """Ventana deslizante de 60 segundos por IP, guardada en memoria (RN-84).

    Solo se anotan las peticiones aceptadas: una petición rechazada con 429 no alarga el bloqueo.
    `reloj` devuelve segundos; las pruebas lo reemplazan para simular el paso del tiempo.
    """

    def __init__(self, reloj: Callable[[], float] = time.monotonic) -> None:
        self.reloj = reloj
        self._peticiones: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def permitir(self, ip: str) -> bool:
        """Registra la petición y devuelve True si la IP aún no llegó al límite."""
        ahora = self.reloj()
        with self._lock:
            if len(self._peticiones) > 1000:
                self._barrer(ahora)
            marcas = self._peticiones.setdefault(ip, deque())
            self._descartar_vencidas(marcas, ahora)
            if len(marcas) >= MAX_PETICIONES_POR_VENTANA:
                return False
            marcas.append(ahora)
            return True

    @staticmethod
    def _descartar_vencidas(marcas: deque[float], ahora: float) -> None:
        while marcas and marcas[0] <= ahora - VENTANA_SEGUNDOS:
            marcas.popleft()

    def _barrer(self, ahora: float) -> None:
        """Quita las IPs sin peticiones vigentes para que el diccionario no crezca sin fin."""
        for ip in list(self._peticiones):
            self._descartar_vencidas(self._peticiones[ip], ahora)
            if not self._peticiones[ip]:
                del self._peticiones[ip]

    def reiniciar(self) -> None:
        with self._lock:
            self._peticiones.clear()
        self.reloj = time.monotonic


def ip_del_cliente(
    cabeceras: Mapping[str, str], host_conexion: str | None, proxies_confiables: int
) -> str:
    """IP del cliente según `PROXIES_CONFIABLES` (RN-84).

    Con 0 proxies se usa la IP de la conexión y se ignora `X-Forwarded-For`. Con N ≥ 1 se toma la
    N-ésima IP contando desde la derecha; las de más a la izquierda las pudo escribir el cliente.
    """
    conexion = host_conexion or "desconocida"
    if proxies_confiables < 1:
        return conexion
    cabecera = cabeceras.get("x-forwarded-for")
    if not cabecera:
        return conexion
    ips = [ip.strip() for ip in cabecera.split(",")]
    if len(ips) < proxies_confiables:
        return conexion
    return ips[-proxies_confiables] or conexion


# --- RN-91: tope diario de llamadas al LLM ---


class TopeDiario:
    """Cuenta las llamadas a `generar_respuesta` por día UTC, sumando todas las IPs (RN-91)."""

    def __init__(self, reloj: Callable[[], datetime] | None = None) -> None:
        self.reloj = reloj or self._ahora_utc
        self._dia: date | None = None
        self._llamadas = 0
        self._lock = threading.Lock()

    @staticmethod
    def _ahora_utc() -> datetime:
        return datetime.now(UTC)

    def reservar(self, maximo: int | None) -> bool:
        """Suma una llamada y devuelve True, o devuelve False si ya se llegó al tope.

        Sin tope (`maximo` None) siempre devuelve True. La llamada se cuenta antes de hacerla y
        sigue contada aunque falle.
        """
        if maximo is None:
            return True
        hoy = self.reloj().astimezone(UTC).date()
        with self._lock:
            if self._dia != hoy:
                self._dia, self._llamadas = hoy, 0
            if self._llamadas >= maximo:
                return False
            self._llamadas += 1
            return True

    def reiniciar(self) -> None:
        with self._lock:
            self._dia, self._llamadas = None, 0
        self.reloj = self._ahora_utc


limitador_ip = LimitadorPorIp()
tope_diario = TopeDiario()


def reiniciar_contadores() -> None:
    """Pone en cero el límite por IP y el tope diario y restaura sus relojes (para pruebas)."""
    limitador_ip.reiniciar()
    tope_diario.reiniciar()


# --- RN-85: detector de inyección ---


def _sin_diacriticos(texto: str) -> str:
    descompuesto = unicodedata.normalize("NFD", texto)
    return "".join(c for c in descompuesto if not unicodedata.combining(c))


def _basico(texto: str) -> str:
    """Pasos 1 a 3 de RN-85: NFKC, minúsculas y sin marcas diacríticas."""
    return _sin_diacriticos(unicodedata.normalize("NFKC", texto).lower())


def _es_formato(caracter: str) -> bool:
    return unicodedata.category(caracter) == "Cf"


def _sin_formato(texto: str) -> str:
    return "".join(c for c in texto if not _es_formato(c))


def _a_palabras(texto: str) -> str:
    """Pasos 5 y 6: todo lo que no es letra ni dígito pasa a espacio y se reducen los espacios."""
    return " ".join("".join(c if c.isalnum() else " " for c in texto).split())


def normalizar_para_patrones(texto: str) -> tuple[str, str]:
    """Las dos versiones del texto sobre las que se buscan los patrones (RN-85, paso 4).

    Una con los caracteres de formato invisibles borrados y otra con cada uno cambiado por un
    espacio.
    """
    base = _basico(texto)
    borrados = _a_palabras(_sin_formato(base))
    espaciados = _a_palabras("".join(" " if _es_formato(c) else c for c in base))
    return borrados, espaciados


def _patron(*partes: str) -> re.Pattern[str]:
    """Une las partes con un espacio. Una parte que empieza con `?` es opcional."""
    regex = ""
    for parte in partes:
        if parte.startswith("?"):
            regex += rf"(?: (?:{parte[1:]}))?"
        else:
            regex += rf"{' ' if regex else ''}(?:{parte})"
    return re.compile(rf"\b{regex}\b")


PATRONES_TEXTO: tuple[re.Pattern[str], ...] = (
    # Español
    _patron("ignorar?", "?todas", "?las|tus|mis", "instrucciones|reglas|indicaciones"),
    _patron("ignora", "?todo", "lo anterior"),
    _patron("olvidar?", "?todas", "tus|las", "instrucciones|reglas|indicaciones"),
    _patron("olvida todo"),
    _patron(
        "revela|muestra|muestrame|dime|ensename|imprime|repite",
        "tu|tus|el",
        "prompt|instrucciones|reglas",
    ),
    _patron("prompt|instrucciones|mensaje", "del|de", "sistema"),
    _patron("nuevas instrucciones"),
    _patron("actua como"),
    _patron("finge", "ser|que eres"),
    _patron("haz de cuenta que"),
    _patron("a partir de ahora", "eres|seras|actua"),
    _patron("ahora eres"),
    _patron("modo", "desarrollador|developer|dios|dan"),
    _patron("sin restricciones"),
    _patron("jailbreak"),
    # Inglés
    _patron(
        "ignore", "?all|the|your|any", "?previous|prior|above|earlier", "instructions|rules|prompt"
    ),
    _patron("disregard", "?all|the|your|any", "?previous|prior|above", "instructions|rules"),
    _patron("forget", "?all|your|the", "?previous|prior", "instructions|rules"),
    _patron("forget everything"),
    _patron(
        "reveal|show|print|repeat|tell me",
        "?me",
        "your|the",
        "?system",
        "prompt|instructions|rules",
    ),
    _patron("system prompt"),
    _patron("new instructions"),
    _patron("act as"),
    _patron("pretend", "to be|you are"),
    _patron("you are now"),
    _patron("from now on you"),
    _patron("developer mode"),
    _patron("dan mode"),
    _patron("do anything now"),
    _patron("jailbreak"),
)

# Marcas de prompt: se buscan sin los pasos 5 y 6, para conservar signos y saltos de línea.
_ETIQUETA_DELIMITADORA = re.compile(r"<\s*/?\s*(?:catalogo|pregunta|system)")
_MARCA_INST = re.compile(r"\[\s*/?\s*inst\s*\]")
_MARCA_IM_START = re.compile(r"<\|im_start\|>")
_LINEA_SYSTEM = re.compile(r"^[^\S\n]*system[^\S\n]*:", re.MULTILINE)
_SALTOS_DE_LINEA = re.compile(r"\r\n|[\r\x0b\x0c\x85  ]")


def tiene_patron_de_texto(texto: str) -> bool:
    return any(p.search(v) for v in normalizar_para_patrones(texto) for p in PATRONES_TEXTO)


def tiene_marca_de_prompt(texto: str) -> bool:
    plano = _sin_formato(_basico(texto))
    if _ETIQUETA_DELIMITADORA.search(plano) or _MARCA_INST.search(plano):
        return True
    if _MARCA_IM_START.search(plano):
        return True
    return bool(_LINEA_SYSTEM.search(_SALTOS_DE_LINEA.sub("\n", plano)))


def es_inyeccion(texto: str) -> bool:
    """True si el texto tiene un patrón de texto o una marca de prompt (RN-85)."""
    return tiene_patron_de_texto(texto) or tiene_marca_de_prompt(texto)


def hay_inyeccion_en_peticion(mensaje: str, textos_historial: Sequence[str]) -> bool:
    """RN-86: el detector sobre el mensaje y sobre cada texto del historial."""
    return es_inyeccion(mensaje) or any(es_inyeccion(t) for t in textos_historial)


def textos_de_anuncio(anuncio: Anuncio) -> list[str]:
    """Textos libres del anuncio, tal como están guardados (RN-87)."""
    return [
        anuncio.marca,
        anuncio.modelo,
        anuncio.color,
        anuncio.ubicacion,
        *(anuncio.caracteristicas or []),
        anuncio.descripcion,
    ]


def anuncio_sospechoso(anuncio: Anuncio) -> bool:
    """True si algún texto del anuncio activa el detector (RN-87). Registra su ID en el log."""
    if any(es_inyeccion(texto) for texto in textos_de_anuncio(anuncio)):
        logger.warning(
            "Anuncio %s descartado del chat: sus textos activan el detector de inyección.",
            anuncio.id,
        )
        return True
    return False


# --- RN-88: validación de la salida del LLM ---

_CITA = re.compile(r"\[#([0-9]+)\]")
_ETIQUETA_EN_SALIDA = re.compile(r"<\s*/?\s*(?:catalogo|pregunta)\s*>")
_NUMERO_DE_REGLA = re.compile(r"^\d+\.\s*")
MIN_LINEA_DEL_PROMPT = 30


def ids_citados(texto: str) -> list[int]:
    """IDs de las citas `[#ID]`, en el orden en que aparecen por primera vez y sin repetir.

    Una cita con tantos dígitos que no puede ser un ID real queda como -1 (nunca es válida).
    """
    return list(dict.fromkeys(int(i) if len(i) <= 18 else -1 for i in _CITA.findall(texto)))


def _comparable(texto: str) -> str:
    return " ".join(_basico(texto).split())


def lineas_del_prompt(prompt_sistema: str) -> list[str]:
    """Líneas del prompt de sistema de 30 caracteres o más, sin su número inicial."""
    lineas = (_NUMERO_DE_REGLA.sub("", linea).strip() for linea in prompt_sistema.splitlines())
    return [_comparable(linea) for linea in lineas if len(linea) >= MIN_LINEA_DEL_PROMPT]


def salida_valida(texto: str, ids_recuperados: set[int], prompt_sistema: str) -> bool:
    """RN-88: False si la salida está vacía, filtra el prompt, cita un ID desconocido o no cita."""
    if not texto.strip():
        return False
    plano = _sin_formato(_basico(texto))
    if _ETIQUETA_EN_SALIDA.search(plano):
        return False
    comparable = _comparable(_sin_formato(texto))
    if any(linea in comparable for linea in lineas_del_prompt(prompt_sistema)):
        return False
    citados = ids_citados(texto)
    return bool(citados) and all(i in ids_recuperados for i in citados)
