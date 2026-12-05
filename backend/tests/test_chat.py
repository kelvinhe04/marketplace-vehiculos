"""Pruebas de #16 (endpoint `POST /api/chat` con RAG): CA-16.1 a CA-16.14 de
`specs/acceptance-criteria.md`. Usan el proveedor `fake`, sin red.
"""

from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.main import app
from app.models.anuncio import Anuncio, Foto
from app.models.usuario import Usuario
from app.routers.chat import get_proveedor_llm
from app.services import embeddings
from app.services.chat.filtros import extraer_filtros
from app.services.chat.prompt import MAX_DESCRIPCION, PROMPT_SISTEMA
from app.services.chat.servicio import MENSAJE_SIN_RESULTADOS
from app.services.llm import (
    FakeProvider,
    LLMCuotaAgotada,
    LLMNoConfigurado,
    LLMNoDisponible,
    Mensaje,
)

MARCAS = ["Toyota", "Honda", "Hyundai", "Kia"]
MENSAJE_SUV = "busco un SUV automático, menos de 80 000 km y menor a $18 000"


class ProveedorEspia(FakeProvider):
    """`fake` que registra las llamadas y permite reemplazar la respuesta o hacerla fallar."""

    def __init__(
        self,
        respuesta: str | None = None,
        error_generar: Exception | None = None,
        error_embeber: Exception | None = None,
    ) -> None:
        self.respuesta = respuesta
        self.error_generar = error_generar
        self.error_embeber = error_embeber
        self.llamadas_generar: list[tuple[str, list[Mensaje]]] = []
        self.llamadas_embeber: list[list[str]] = []

    def generar_respuesta(self, system: str, mensajes: list[Mensaje]) -> str:
        self.llamadas_generar.append((system, mensajes))
        if self.error_generar:
            raise self.error_generar
        return (
            self.respuesta
            if self.respuesta is not None
            else super().generar_respuesta(system, mensajes)
        )

    def embeber(self, textos: list[str]) -> list[list[float]]:
        self.llamadas_embeber.append(textos)
        if self.error_embeber:
            raise self.error_embeber
        return super().embeber(textos)


@pytest.fixture
def proveedor(client: TestClient) -> ProveedorEspia:
    espia = ProveedorEspia()
    app.dependency_overrides[get_proveedor_llm] = lambda: espia
    return espia


def _vendedor(db: Session, email: str = "vendedor@example.com", activo: bool = True) -> Usuario:
    usuario = Usuario(
        nombre="Vendedor de prueba",
        email=email,
        password_hash=hash_password("clave-correcta"),
        telefono="+507 6000-1111",
        rol="vendedor",
        activo=activo,
    )
    db.add(usuario)
    db.commit()
    return usuario


@pytest.fixture
def vendedor(db: Session) -> Usuario:
    return _vendedor(db)


_contador = {"n": 0}


def _anuncio(
    db: Session,
    vendedor: Usuario,
    estado: str = "aprobado",
    indexar: bool = True,
    **cambios,
) -> Anuncio:
    """Anuncio que cumple la consulta de la demo (SUV automático, 72 000 km, $16 900)."""
    _contador["n"] += 1
    datos = {
        "marca": "Hyundai",
        "modelo": "Tucson",
        "anio": 2019,
        "precio": 16900,
        "kilometraje": 72000,
        "condicion": "usado",
        "tipo_carroceria": "suv",
        "transmision": "automatica",
        "combustible": "gasolina",
        "color": "Gris",
        "ubicacion": "Panamá, Bella Vista",
        "descripcion": "Único dueño, mantenimientos en agencia.",
        "caracteristicas": ["Cámara de reversa", "Bluetooth"],
        # `aprobado_en` distinto por anuncio: el orden `recientes` queda definido.
        "aprobado_en": datetime.now(UTC) - timedelta(days=100 - _contador["n"]),
        **cambios,
    }
    if estado not in ("aprobado", "pausado", "retirado"):
        datos["aprobado_en"] = None
    anuncio = Anuncio(
        vendedor_id=vendedor.id,
        estado=estado,
        motivo_rechazo="Fotos borrosas." if estado == "rechazado" else None,
        **datos,
    )
    db.add(anuncio)
    db.commit()
    if indexar and estado in ("aprobado", "pausado"):
        embeddings.generar_embedding(db, anuncio, FakeProvider())
    return anuncio


def _chat(client: TestClient, mensaje: str = MENSAJE_SUV, **extra):
    return client.post("/api/chat", json={"mensaje": mensaje, **extra})


def _catalogo(proveedor: ProveedorEspia) -> list[str]:
    """Líneas `[#ID] ...` del bloque `<catalogo>` del último mensaje enviado al LLM."""
    ultimo = proveedor.llamadas_generar[-1][1][-1].texto
    bloque = ultimo.split("<catalogo>\n")[1].split("\n</catalogo>")[0]
    return bloque.split("\n")


def _ids_en_prompt(proveedor: ProveedorEspia) -> list[int]:
    return [int(linea.split("]")[0].removeprefix("[#")) for linea in _catalogo(proveedor)]


# --- CA-16.1 y CA-16.2: petición y respuesta ---


def test_ca_16_1_responde_sin_token_con_el_formato_de_la_spec(
    client: TestClient, db: Session, vendedor: Usuario
) -> None:
    anuncio = _anuncio(db, vendedor)
    db.add(Foto(anuncio_id=anuncio.id, url="/uploads/anuncios/1/a.jpg", orden=0))
    db.commit()

    r = _chat(client)

    assert r.status_code == 200
    cuerpo = r.json()
    assert isinstance(cuerpo["respuesta"], str)
    assert cuerpo["bloqueado"] is False
    assert [v["id"] for v in cuerpo["vehiculos"]] == [anuncio.id]
    assert cuerpo["vehiculos"][0]["foto_portada"] == "/uploads/anuncios/1/a.jpg"
    assert f"[#{anuncio.id}]" in cuerpo["respuesta"]
    assert set(cuerpo["vehiculos"][0]) == {
        "id", "marca", "modelo", "anio", "precio", "kilometraje", "condicion",
        "tipo_carroceria", "transmision", "combustible", "ubicacion", "foto_portada",
    }  # fmt: skip


@pytest.mark.parametrize(
    ("cuerpo", "detalle"),
    [
        ({"mensaje": ""}, "mensaje: debe tener al menos 1 caracteres"),
        ({"mensaje": "   "}, "mensaje: debe tener al menos 1 caracteres"),
        ({"mensaje": "a" * 501}, "mensaje: debe tener como máximo 500 caracteres"),
        ({}, "mensaje: es obligatorio"),
        (
            {"mensaje": "hola", "historial": [{"rol": "usuario", "texto": "x"}] * 7},
            "historial: debe tener como máximo 6 elementos",
        ),
        (
            {"mensaje": "hola", "historial": [{"rol": "sistema", "texto": "x"}]},
            "rol: valor no permitido",
        ),
        (
            {"mensaje": "hola", "historial": [{"rol": "usuario", "texto": ""}]},
            "texto: debe tener al menos 1 caracteres",
        ),
        (
            {"mensaje": "hola", "historial": [{"rol": "usuario", "texto": "a" * 2001}]},
            "texto: debe tener como máximo 2000 caracteres",
        ),
    ],
)
def test_ca_16_2_peticion_invalida_da_422(
    client: TestClient, proveedor: ProveedorEspia, cuerpo: dict, detalle: str
) -> None:
    r = client.post("/api/chat", json=cuerpo)

    assert r.status_code == 422
    assert r.json() == {"detail": detalle}
    assert proveedor.llamadas_generar == []
    assert proveedor.llamadas_embeber == []


def test_peticion_en_el_limite_es_valida(
    client: TestClient, db: Session, vendedor: Usuario, proveedor: ProveedorEspia
) -> None:
    _anuncio(db, vendedor)
    historial = [{"rol": "usuario", "texto": "a" * 2000}] * 6

    assert _chat(client, "a" * 500, historial=historial).status_code == 200


# --- CA-16.3 y CA-16.4: extracción de filtros (RN-77) ---

EJEMPLOS_RN_77 = [
    (
        "busco un SUV automático, menos de 80 000 km y menor a $18 000",
        {"tipo_carroceria": ["suv"], "transmision": ["automatica"], "km_max": 80000,
         "precio_max": 18000},
    ),
    ("un sedán hasta 15 mil", {"tipo_carroceria": ["sedan"], "precio_max": 15000}),
    (
        "pickup diésel del 2018 en adelante",
        {"tipo_carroceria": ["pickup"], "combustible": ["diesel"], "anio_min": 2018},
    ),
    ("algo híbrido de más de $20,000", {"combustible": ["hibrido"], "precio_min": 20000}),
    (
        "Toyota o Honda con menos de 50 mil kilómetros",
        {"marca": ["Toyota", "Honda"], "km_max": 50000},
    ),
    (
        "un carro nuevo eléctrico por debajo de 40k",
        {"condicion": ["nuevo"], "combustible": ["electrico"], "precio_max": 40000},
    ),
    (
        "hatchback manual 2015 o más nuevo",
        {"tipo_carroceria": ["hatchback"], "transmision": ["manual"], "anio_min": 2015},
    ),
    (
        "usado entre $10 000 y $15 000",
        {"condicion": ["usado"], "precio_min": 10000, "precio_max": 15000},
    ),
    ("compara el RAV4 2021 con el CR-V", {}),
    ("¿qué me recomiendas para la familia?", {}),
    (
        "una camioneta con presupuesto de 25000 dólares",
        {"tipo_carroceria": ["suv"], "precio_max": 25000},
    ),
    (
        "muéstrame de nuevo los sedanes automáticos",
        {"tipo_carroceria": ["sedan"], "transmision": ["automatica"]},
    ),
    (
        "un 0 km híbrido o eléctrico",
        {"condicion": ["nuevo"], "combustible": ["hibrido", "electrico"]},
    ),
]  # fmt: skip


@pytest.mark.parametrize(("mensaje", "esperado"), EJEMPLOS_RN_77)
def test_ca_16_3_filtros_de_la_tabla_de_ejemplos(mensaje: str, esperado: dict) -> None:
    filtros = extraer_filtros(mensaje, MARCAS, anio_actual=2026).a_dict()

    assert {k: sorted(v) if isinstance(v, list) else v for k, v in filtros.items()} == {
        k: sorted(v) if isinstance(v, list) else v for k, v in esperado.items()
    }


def test_ca_16_4_marca_que_no_esta_en_el_catalogo_no_filtra() -> None:
    assert extraer_filtros("busco un BMW", MARCAS).a_dict() == {}


@pytest.mark.parametrize(
    ("mensaje", "esperado"),
    [
        ("un auto de 7 pasajeros", {}),
        ("una 4x4 diésel", {"combustible": ["diesel"]}),
        ("hasta 18,000", {"precio_max": 18000}),
        ("hasta 18.000 dólares", {"precio_max": 18000}),
        ("menos de 18k", {"precio_max": 18000}),
        ("con kilometraje menos de 60000", {"km_max": 60000}),
        ("más de 80 000 km", {}),  # un mínimo de kilometraje se ignora
        ("del 2020 hacia atrás", {}),
        ("desde 2017", {"anio_min": 2017}),
        ("busco una van para la familia", {"tipo_carroceria": ["van"]}),
        ("los que van a la playa", {}),  # "van" como verbo
        ("un pick-up o una minivan", {"tipo_carroceria": ["pickup", "van"]}),
        ("seminuevo", {"condicion": ["usado"]}),
        ("cero km", {"condicion": ["nuevo"]}),
        ("busco un nuevo o usado", {"condicion": ["nuevo", "usado"]}),
    ],
)
def test_filtros_de_casos_borde(mensaje: str, esperado: dict) -> None:
    filtros = extraer_filtros(mensaje, MARCAS, anio_actual=2026).a_dict()

    assert {k: sorted(v) if isinstance(v, list) else v for k, v in filtros.items()} == {
        k: sorted(v) if isinstance(v, list) else v for k, v in esperado.items()
    }


# --- CA-16.5 a CA-16.8: qué anuncios entran al prompt ---


def test_ca_16_5_solo_anuncios_publicos(
    client: TestClient, db: Session, vendedor: Usuario, proveedor: ProveedorEspia
) -> None:
    inactivo = _vendedor(db, "inactivo@example.com", activo=False)
    for estado in ("pendiente", "rechazado", "pausado", "retirado"):
        _anuncio(db, vendedor, estado=estado)
    _anuncio(db, inactivo)
    publico = _anuncio(db, vendedor)

    r = _chat(client)

    assert r.status_code == 200
    assert _ids_en_prompt(proveedor) == [publico.id]
    assert [v["id"] for v in r.json()["vehiculos"]] == [publico.id]


def test_ca_16_6_el_prompt_solo_tiene_anuncios_que_cumplen_los_filtros(
    client: TestClient, db: Session, vendedor: Usuario, proveedor: ProveedorEspia
) -> None:
    buenos = [_anuncio(db, vendedor), _anuncio(db, vendedor, precio=18000, kilometraje=80000)]
    _anuncio(db, vendedor, tipo_carroceria="sedan")
    _anuncio(db, vendedor, transmision="manual")
    _anuncio(db, vendedor, kilometraje=80001)
    _anuncio(db, vendedor, precio=18001)

    _chat(client)

    assert sorted(_ids_en_prompt(proveedor)) == sorted(a.id for a in buenos)


def test_ca_16_7_como_maximo_5_anuncios(
    client: TestClient, db: Session, vendedor: Usuario, proveedor: ProveedorEspia
) -> None:
    for _ in range(8):
        _anuncio(db, vendedor)

    _chat(client)

    assert len(_catalogo(proveedor)) == 5


def test_ca_16_8_primero_el_anuncio_mas_parecido_al_mensaje(
    client: TestClient, db: Session, vendedor: Usuario, proveedor: ProveedorEspia
) -> None:
    # El anuncio parecido es el más viejo: sin similitud quedaría segundo.
    parecido = _anuncio(db, vendedor, descripcion="Techo panorámico y asientos de cuero.")
    _anuncio(db, vendedor, descripcion="Único dueño.")

    _chat(client, "busco un SUV con techo panorámico y asientos de cuero")

    assert _ids_en_prompt(proveedor)[0] == parecido.id


def test_los_anuncios_sin_embedding_van_despues_de_los_que_tienen(
    client: TestClient, db: Session, vendedor: Usuario, proveedor: ProveedorEspia
) -> None:
    reciente_sin_embedding = _anuncio(db, vendedor, indexar=False)
    con_embedding = _anuncio(db, vendedor, descripcion="Techo panorámico.")

    _chat(client, "techo panorámico")

    assert _ids_en_prompt(proveedor) == [con_embedding.id, reciente_sin_embedding.id]


def test_marca_del_mensaje_filtra_los_anuncios(
    client: TestClient, db: Session, vendedor: Usuario, proveedor: ProveedorEspia
) -> None:
    toyota = _anuncio(db, vendedor, marca="Toyota", modelo="RAV4")
    _anuncio(db, vendedor, marca="Honda", modelo="CR-V")

    _chat(client, "un SUV Toyota")

    assert _ids_en_prompt(proveedor) == [toyota.id]


# --- CA-16.9: sin embeddings o con el proveedor de embeddings caído ---


def test_ca_16_9_sin_embeddings_ordena_por_recientes(
    client: TestClient, db: Session, vendedor: Usuario, proveedor: ProveedorEspia
) -> None:
    viejo = _anuncio(db, vendedor, indexar=False)
    nuevo = _anuncio(db, vendedor, indexar=False)

    r = _chat(client)

    assert r.status_code == 200
    assert _ids_en_prompt(proveedor) == [nuevo.id, viejo.id]


def test_ca_16_9_si_embeber_falla_ordena_por_recientes(
    client: TestClient, db: Session, vendedor: Usuario
) -> None:
    viejo = _anuncio(db, vendedor)
    nuevo = _anuncio(db, vendedor)
    espia = ProveedorEspia(error_embeber=LLMNoDisponible("Caído."))
    app.dependency_overrides[get_proveedor_llm] = lambda: espia

    r = _chat(client, "busco un SUV con la descripción del viejo")

    assert r.status_code == 200
    assert _ids_en_prompt(espia) == [nuevo.id, viejo.id]


# --- CA-16.10 y CA-16.11: llamadas al proveedor ---


def test_ca_16_10_sin_resultados_no_llama_al_llm(
    client: TestClient, db: Session, vendedor: Usuario, proveedor: ProveedorEspia
) -> None:
    _anuncio(db, vendedor, precio=30000)

    r = _chat(client)

    assert r.status_code == 200
    assert r.json() == {"respuesta": MENSAJE_SIN_RESULTADOS, "vehiculos": [], "bloqueado": False}
    assert r.json()["respuesta"] == (
        "No encontré vehículos en el catálogo con esos criterios. "
        "Prueba con otro presupuesto, otro tipo de vehículo o menos filtros."
    )
    assert proveedor.llamadas_generar == []


def test_ca_16_11_una_llamada_a_generar_y_una_a_embeber_como_maximo(
    client: TestClient, db: Session, vendedor: Usuario, proveedor: ProveedorEspia
) -> None:
    _anuncio(db, vendedor)
    _anuncio(db, vendedor)

    _chat(client)

    assert len(proveedor.llamadas_generar) == 1
    assert len(proveedor.llamadas_embeber) <= 1
    assert proveedor.llamadas_embeber == [[MENSAJE_SUV]]


# --- CA-16.12: el prompt ---


def test_ca_16_12_prompt_con_sistema_historial_catalogo_y_pregunta(
    client: TestClient, db: Session, vendedor: Usuario, proveedor: ProveedorEspia
) -> None:
    anuncio = _anuncio(db, vendedor, descripcion="x" * 400)
    historial = [
        {"rol": "usuario", "texto": "Hola"},
        {"rol": "asistente", "texto": "Hola, ¿qué vehículo buscas?"},
    ]

    _chat(client, historial=historial)

    system, mensajes = proveedor.llamadas_generar[0]
    assert system == PROMPT_SISTEMA
    assert [(m.rol, m.texto) for m in mensajes[:2]] == [
        ("usuario", "Hola"),
        ("asistente", "Hola, ¿qué vehículo buscas?"),
    ]
    assert len(mensajes) == 3
    assert mensajes[2].rol == "usuario"
    assert mensajes[2].texto == (
        "<catalogo>\n"
        f"[#{anuncio.id}] Hyundai Tucson 2019 | SUV | Automática | Gasolina | Usado | "
        "Precio: $16,900 | Kilometraje: 72,000 km | Color: Gris | "
        "Ubicación: Panamá, Bella Vista | Características: Cámara de reversa; Bluetooth | "
        f"Descripción: {'x' * MAX_DESCRIPCION}\n"
        "</catalogo>\n"
        f"<pregunta>\n{MENSAJE_SUV}\n</pregunta>"
    )


def test_el_prompt_de_sistema_tiene_las_siete_reglas() -> None:
    reglas = [
        linea
        for linea in PROMPT_SISTEMA.splitlines()
        if linea[:2] in {f"{n}." for n in range(1, 8)}
    ]

    assert len(reglas) == 7
    assert "[#12]" in PROMPT_SISTEMA
    assert "150 palabras" in PROMPT_SISTEMA
    assert "texto plano" in PROMPT_SISTEMA
    assert "en su propia línea" in PROMPT_SISTEMA


def test_la_descripcion_con_saltos_de_linea_queda_en_una_sola_linea(
    client: TestClient, db: Session, vendedor: Usuario, proveedor: ProveedorEspia
) -> None:
    _anuncio(db, vendedor, descripcion="Línea uno.\nLínea dos.\n\nLínea tres.")

    _chat(client)

    assert len(_catalogo(proveedor)) == 1
    assert "Descripción: Línea uno. Línea dos. Línea tres." in _catalogo(proveedor)[0]


def test_anuncio_sin_caracteristicas_omite_esa_parte(
    client: TestClient, db: Session, vendedor: Usuario, proveedor: ProveedorEspia
) -> None:
    _anuncio(db, vendedor, caracteristicas=[])

    _chat(client)

    assert "Características" not in _catalogo(proveedor)[0]


# --- CA-16.13: citas ---


def test_ca_16_13_vehiculos_son_los_citados_en_orden_y_sin_repetir(
    client: TestClient, db: Session, vendedor: Usuario
) -> None:
    a = _anuncio(db, vendedor)
    b = _anuncio(db, vendedor)
    c = _anuncio(db, vendedor)

    espia = ProveedorEspia()
    app.dependency_overrides[get_proveedor_llm] = lambda: espia
    r = _chat(client)
    assert {v["id"] for v in r.json()["vehiculos"]} == {a.id, b.id, c.id}
    assert all(f"[#{i}]" in r.json()["respuesta"] for i in (a.id, b.id, c.id))

    espia = ProveedorEspia(respuesta=f"Mira el [#{c.id}], luego el [#{a.id}] y otra vez [#{c.id}].")
    app.dependency_overrides[get_proveedor_llm] = lambda: espia
    r = _chat(client)
    assert [v["id"] for v in r.json()["vehiculos"]] == [c.id, a.id]
    assert r.json()["respuesta"] == f"Mira el [#{c.id}], luego el [#{a.id}] y otra vez [#{c.id}]."


def test_citar_un_id_no_recuperado_da_el_resumen_sin_llm(
    client: TestClient, db: Session, vendedor: Usuario
) -> None:
    a = _anuncio(db, vendedor)
    app.dependency_overrides[get_proveedor_llm] = lambda: ProveedorEspia(
        respuesta=f"El [#{a.id}] y el [#99999]."
    )

    r = _chat(client)

    assert "[#99999]" not in r.json()["respuesta"]
    assert r.json()["respuesta"].splitlines()[1].startswith(f"- [#{a.id}] ")
    assert [v["id"] for v in r.json()["vehiculos"]] == [a.id]


# --- CA-16.14: errores del proveedor ---


@pytest.mark.parametrize(
    ("error", "detalle"),
    [
        (
            LLMNoConfigurado("Falta la clave."),
            "El asistente no está configurado. Intenta más tarde.",
        ),
        (
            LLMCuotaAgotada("Cupo agotado."),
            "El asistente alcanzó su límite de uso por hoy. Intenta más tarde.",
        ),
        (
            LLMNoDisponible("Caído."),
            "El asistente no está disponible en este momento. Intenta más tarde.",
        ),
    ],
)
def test_ca_16_14_errores_del_proveedor_dan_503(
    client: TestClient, db: Session, vendedor: Usuario, error: Exception, detalle: str
) -> None:
    _anuncio(db, vendedor)
    app.dependency_overrides[get_proveedor_llm] = lambda: ProveedorEspia(error_generar=error)

    r = _chat(client)

    assert r.status_code == 503
    assert r.json() == {"detail": detalle}
