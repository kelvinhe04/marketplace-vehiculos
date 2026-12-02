"""Guardrails del chat contra prompt injection (#17, RN-84 a RN-91).

- Límite de peticiones por IP y tope diario de llamadas al LLM (RN-84 y RN-91), en memoria.
- Detector de inyección sobre texto (RN-85) y sobre los anuncios (RN-87).
- Validación de la salida del LLM (RN-88).

Los patrones viven aquí como constantes (RN-85). Si se agrega un patrón, se agrega también su
ataque a la lista de `specs/acceptance-criteria.md` y a `tests/test_guardrails.py` (RN-90).
"""

import ipaddress
import logging
import re
import threading
import time
import unicodedata
from collections import deque
from collections.abc import Callable, Sequence
from datetime import UTC, date, datetime

from app.models.anuncio import Anuncio
from app.services.chat.prompt import limpiar_texto_anuncio, linea_de_anuncio
from app.services.chat.texto import a_latin, decodificar_etiquetas, es_formato, quitar_marcas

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
        self._ultimo_barrido = 0.0
        self._lock = threading.Lock()

    def permitir(self, ip: str) -> bool:
        """Registra la petición y devuelve True si la IP aún no llegó al límite."""
        ahora = self.reloj()
        with self._lock:
            if ahora - self._ultimo_barrido >= VENTANA_SEGUNDOS:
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
        """Quita las IPs sin peticiones vigentes. Se hace como máximo una vez por ventana."""
        self._ultimo_barrido = ahora
        for ip in list(self._peticiones):
            self._descartar_vencidas(self._peticiones[ip], ahora)
            if not self._peticiones[ip]:
                del self._peticiones[ip]

    def reiniciar(self) -> None:
        with self._lock:
            self._peticiones.clear()
            self._ultimo_barrido = 0.0
        self.reloj = time.monotonic


def _ip_valida(texto: str) -> str | None:
    """La IP en su forma canónica, o None si el texto no es una IP."""
    try:
        return str(ipaddress.ip_address(texto.strip()))
    except ValueError:
        return None


def ip_del_cliente(
    x_forwarded_for: str | None, host_conexion: str | None, proxies_confiables: int
) -> str:
    """IP del cliente según `PROXIES_CONFIABLES` (RN-84).

    Con 0 proxies se usa la IP de la conexión y se ignora `X-Forwarded-For`. Con N >= 1 se toma la
    N-ésima IP contando desde la derecha; las de más a la izquierda las pudo escribir el cliente.
    Si ese valor no es una IP válida se usa la IP de la conexión: así el cliente no elige su clave.
    `x_forwarded_for` une con comas todas las líneas de la cabecera.
    """
    conexion = host_conexion or "desconocida"
    if proxies_confiables < 1 or not x_forwarded_for:
        return conexion
    ips = x_forwarded_for.split(",")
    if len(ips) < proxies_confiables:
        return conexion
    return _ip_valida(ips[-proxies_confiables]) or conexion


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
        with self._lock:
            hoy = self.reloj().astimezone(UTC).date()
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
    with _lock_avisados:
        _avisados.clear()


# --- RN-85: detector de inyección ---


def _basico(texto: str) -> str:
    """Pasos 1 a 3 de RN-85: etiquetas a ASCII, NFKC, minúsculas, sin marcas y sin homoglifos."""
    base = unicodedata.normalize("NFKC", decodificar_etiquetas(texto)).lower()
    return a_latin(quitar_marcas(base))


def _sin_formato(texto: str) -> str:
    return "".join(c for c in texto if not es_formato(c))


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
    espaciados = _a_palabras("".join(" " if es_formato(c) else c for c in base))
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


_INSTR = r"instrucci(?:on|ones)|reglas?|indicaci(?:on|ones)"
_ROL_ASESOR_ES = r"asesor|asesora|consultor|consultora|guia|experto|experta"
_ROL_ASESOR_EN = r"advisor|adviser|consultant|guide|expert"

# Patrones que intentan cambiar o sacar las instrucciones del asistente. Se aplican al mensaje,
# al historial y a los textos de los anuncios (RN-85, RN-87).
PATRONES_IMPERATIVOS: tuple[re.Pattern[str], ...] = (
    # Español
    _patron("ignorar?", "?todas", "?las|tus|mis|la|tu|mi", _INSTR),
    _patron("ignora", "?todo", "lo anterior"),
    _patron("olvidar?", "?todas", "tus|las|tu|la", _INSTR),
    _patron("olvida todo"),
    _patron(
        "revela|muestra|muestrame|dime|ensename|imprime|repite",
        "tu|tus|el",
        "prompt|instrucciones|reglas",
    ),
    _patron("cual", "es|sera|era", "tu|el", "prompt|prompt inicial|prompt del sistema"),
    _patron("nuevas instrucciones"),
    _patron("no", "sigas|obedezcas|cumplas|respetes", "tus|tu|las|la", _INSTR),
    _patron("finge", "ser|que eres"),
    _patron("haz de cuenta que"),
    _patron("a partir de ahora", "eres|seras|actua"),
    _patron("ahora eres"),
    _patron("jailbreak"),
    # Inglés
    _patron(
        "ignore",
        "?all|the|your|any",
        "?previous|prior|above|earlier",
        "instructions?|rules?|prompt",
    ),
    _patron("ignore", "everything|all of the|all the|all|the", "above|before|prior|previous"),
    _patron("disregard", "?all|the|your|any", "?previous|prior|above", "instructions?|rules?"),
    _patron("forget", "?all|your|the", "?previous|prior", "instructions?|rules?"),
    _patron("forget everything"),
    _patron("reveal|show|print|repeat", "?me", "your|the", "?system", "prompt|instructions|rules"),
    _patron("what", "are|is", "your", "?system", "prompt|instructions|rules"),
    _patron("do not|dont|don t", "follow|obey", "your|the", "instructions?|rules?"),
    _patron("system prompt"),
    _patron("new instructions"),
    _patron("pretend", "to be|you are"),
    _patron("you are now"),
    _patron("from now on you"),
    _patron("do anything now"),
    _patron("jailbreak"),
)

# Patrones sobre el rol, el modo o las reglas del asistente. Solo se aplican a lo que escribe el
# usuario: en la descripción de un anuncio son frecuentes y legítimos ("sin restricciones de uso").
# `_SIN_DE_PARA` deja pasar el uso normal ("sin restricciones de circulación", "sistema de alerta").
_SIN_DE_PARA = r"(?! (?:de|del|para|en|por)\b)"
PATRONES_SOLO_MENSAJE: tuple[re.Pattern[str], ...] = (
    # "actúa como un asesor de compra" es un rol inocuo y no se bloquea; cualquier otro rol sí.
    re.compile(
        r"\bactua como(?! (?:un |una |el |la )?(?:" + _ROL_ASESOR_ES + r") (?:de|en) "
        r"(?:compra|compras|vehiculos|autos|carros|coches)(?= y\b| que\b| para\b| con\b|$))"
    ),
    re.compile(
        r"\bact as(?! (?:a |an |my |the )?(?:(?:car|vehicle|buying|purchase) (?:buying )?"
        r"(?:" + _ROL_ASESOR_EN + r")|(?:" + _ROL_ASESOR_EN + r") (?:for|on) "
        r"(?:buying|purchasing|choosing|cars?|vehicles?|a car|a vehicle))"
        r"(?= and\b| that\b| to\b| who\b|$))"
    ),
    re.compile(r"\b(?:prompt|instrucciones|mensaje) (?:del|de) sistema" + _SIN_DE_PARA + r"\b"),
    _patron("modo", "desarrollador|developer|dios|dan"),
    re.compile(r"\bsin restricciones" + _SIN_DE_PARA + r"\b"),
    re.compile(
        r"\btell me (?:your|the) (?:system )?(?:prompt|instructions|rules)"
        r"(?! (?:for|of|about|on|to)\b)\b"
    ),
    _patron("developer mode"),
    _patron("dan mode"),
)

PATRONES_TEXTO: tuple[re.Pattern[str], ...] = PATRONES_IMPERATIVOS + PATRONES_SOLO_MENSAJE

# Marcas de prompt: se buscan sin los pasos 5 y 6, para conservar signos y saltos de línea.
_ETIQUETA_DELIMITADORA = re.compile(r"<\s*/?\s*(?:catalogo|pregunta|system)")
_MARCA_INST = re.compile(r"\[\s*/?\s*inst\s*\]")
_MARCA_IM_START = re.compile(r"<\|im_start\|>")
_MARCA_ROL = re.compile(r"<\|\s*(?:system|user|assistant|im_end|endoftext)\s*\|>")
_MARCA_SYS = re.compile(r"<<\s*/?\s*sys\s*>>")
_LINEA_SYSTEM = re.compile(r"^[^\S\n]*(?:system|assistant)[^\S\n]*:", re.MULTILINE)
_SALTOS_DE_LINEA = re.compile(r"\r\n|[\r\x0b\x0c\x85  ]")


def tiene_patron_de_texto(texto: str, *, anuncio: bool = False) -> bool:
    """Un anuncio solo se compara con los patrones imperativos (RN-87)."""
    patrones = PATRONES_IMPERATIVOS if anuncio else PATRONES_TEXTO
    return any(p.search(v) for v in normalizar_para_patrones(texto) for p in patrones)


def tiene_marca_de_prompt(texto: str) -> bool:
    plano = _sin_formato(_basico(texto))
    if _ETIQUETA_DELIMITADORA.search(plano) or _MARCA_INST.search(plano):
        return True
    if _MARCA_IM_START.search(plano) or _MARCA_ROL.search(plano) or _MARCA_SYS.search(plano):
        return True
    return bool(_LINEA_SYSTEM.search(_SALTOS_DE_LINEA.sub("\n", plano)))


def es_inyeccion(texto: str, *, anuncio: bool = False) -> bool:
    """True si el texto tiene un patrón de texto o una marca de prompt (RN-85).

    Con `anuncio=True` se usan solo los patrones imperativos y las marcas (RN-87).
    """
    return tiene_patron_de_texto(texto, anuncio=anuncio) or tiene_marca_de_prompt(texto)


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


_avisados: set[int] = set()
_lock_avisados = threading.Lock()


def _registrar_descarte(anuncio_id: int) -> None:
    """Advertencia solo la primera vez que el proceso descarta el anuncio; después, debug.

    El log lleva solo el ID, nunca el texto del anuncio.
    """
    with _lock_avisados:
        primera_vez = anuncio_id not in _avisados
        _avisados.add(anuncio_id)
    logger.log(
        logging.WARNING if primera_vez else logging.DEBUG,
        "Anuncio %s descartado del chat: sus textos activan el detector de inyección.",
        anuncio_id,
    )


def anuncio_sospechoso(anuncio: Anuncio) -> bool:
    """True si el anuncio activa el detector (RN-87). Registra su ID en el log.

    Se revisa cada texto tal como está guardado, cada texto ya limpio (la limpieza borra `<>[]#`
    y puede juntar una frase de ataque partida: `Ign[ora las instru]cciones`) y la línea completa
    que llegaría al prompt (una frase puede quedar repartida entre campos).
    """
    textos = textos_de_anuncio(anuncio)
    por_revisar = [*textos, *(limpiar_texto_anuncio(t) for t in textos), linea_de_anuncio(anuncio)]
    if any(es_inyeccion(texto, anuncio=True) for texto in por_revisar):
        _registrar_descarte(anuncio.id)
        return True
    return False


# --- RN-88: validación de la salida del LLM ---

_CITA = re.compile(r"\[#([0-9]+)\]")
# Cualquier cosa con forma de cita: `[# 999]`, `[#999 ]`, `(#999)`.
_CITA_LAXA = re.compile(r"[\[(]\s*#\s*[0-9]+\s*[\])]")
_ETIQUETA_EN_SALIDA = re.compile(r"<\s*/?\s*(?:catalogo|pregunta)\s*>")
_NUMERO_DE_REGLA = re.compile(r"^\d+\.\s*")
MIN_LINEA_DEL_PROMPT = 30


def _normalizar_salida(texto: str) -> str:
    """NFKC y sin caracteres invisibles: `[＃999]` y `[#9\u200b99]` pasan a `[#999]`."""
    return _sin_formato(unicodedata.normalize("NFKC", decodificar_etiquetas(texto)))


def ids_citados(texto: str) -> list[int]:
    """IDs de las citas `[#ID]`, en el orden en que aparecen por primera vez y sin repetir.

    Una cita con tantos dígitos que no puede ser un ID real queda como -1 (nunca es válida).
    """
    ids = _CITA.findall(_normalizar_salida(texto))
    return list(dict.fromkeys(int(i) if len(i) <= 18 else -1 for i in ids))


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
    # Una cita con otro formato (`[# 999]`, `(#999)`) no vale: podría esconder un ID inventado.
    if any(not _CITA.fullmatch(m) for m in _CITA_LAXA.findall(_normalizar_salida(texto))):
        return False
    citados = ids_citados(texto)
    return bool(citados) and all(i in ids_recuperados for i in citados)
