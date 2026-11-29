"""Pruebas esenciales del catálogo público (#8). Las de los criterios CA-8.x completos las
escribe `qa-tester`."""

from datetime import UTC, datetime, timedelta
from itertools import count

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.anuncio import Anuncio, Foto
from app.models.usuario import Usuario

_secuencia = count(1)
BASE = datetime(2026, 1, 1, tzinfo=UTC)


def _vendedor(db: Session, activo: bool = True) -> Usuario:
    n = next(_secuencia)
    usuario = Usuario(
        nombre="Vendedor",
        email=f"vendedor{n}@example.com",
        password_hash=hash_password("clave-correcta"),
        telefono="+507 6000-1111",
        rol="vendedor",
        activo=activo,
    )
    db.add(usuario)
    db.flush()
    return usuario


def _anuncio(db: Session, vendedor: Usuario, estado: str = "aprobado", **campos) -> Anuncio:
    n = next(_secuencia)
    datos = {
        "marca": "Toyota",
        "modelo": "Corolla",
        "anio": 2020,
        "precio": 15000,
        "kilometraje": 40000,
        "condicion": "usado",
        "tipo_carroceria": "sedan",
        "transmision": "automatica",
        "combustible": "gasolina",
        "color": "Blanco",
        "ubicacion": "Panamá",
        "descripcion": "Buen estado.",
        "caracteristicas": [],
        "aprobado_en": BASE + timedelta(minutes=n),
    }
    datos.update(campos)
    if estado in ("pendiente", "rechazado"):
        datos["aprobado_en"] = None
    anuncio = Anuncio(vendedor_id=vendedor.id, estado=estado, **datos)
    if estado == "rechazado":
        anuncio.motivo_rechazo = "Fotos poco claras."
    db.add(anuncio)
    db.flush()
    return anuncio


def _listar(client: TestClient, **params) -> dict:
    respuesta = client.get("/api/anuncios", params=params)
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


def test_solo_muestra_anuncios_publicos(client: TestClient, db: Session) -> None:
    vendedor = _vendedor(db)
    inactivo = _vendedor(db, activo=False)
    publico = _anuncio(db, vendedor)
    for estado in ("pendiente", "rechazado", "pausado", "retirado"):
        _anuncio(db, vendedor, estado=estado)
    _anuncio(db, inactivo)

    datos = _listar(client)

    assert [item["id"] for item in datos["items"]] == [publico.id]
    assert datos["total"] == 1
    assert datos["page"] == 1
    assert datos["page_size"] == 12
    assert datos["pages"] == 1


def test_filtros_combinados_incluyen_los_limites(client: TestClient, db: Session) -> None:
    vendedor = _vendedor(db)
    cumple = _anuncio(
        db, vendedor, tipo_carroceria="suv", precio=18000, kilometraje=80000, anio=2019
    )
    _anuncio(db, vendedor, tipo_carroceria="suv", precio=18001)
    _anuncio(db, vendedor, tipo_carroceria="suv", kilometraje=80001)
    _anuncio(db, vendedor, tipo_carroceria="sedan")
    _anuncio(db, vendedor, tipo_carroceria="suv", transmision="manual")

    datos = _listar(
        client,
        tipo_carroceria="suv",
        transmision="automatica",
        precio_max=18000,
        km_max=80000,
        anio_min=2019,
        anio_max=2019,
    )

    assert [item["id"] for item in datos["items"]] == [cumple.id]


def test_busqueda_de_texto_y_marca_sin_tildes_ni_mayusculas(
    client: TestClient, db: Session
) -> None:
    vendedor = _vendedor(db)
    camara = _anuncio(db, vendedor, marca="Hyundai", caracteristicas=["Cámara de reversa"])
    rav4 = _anuncio(db, vendedor, marca="Toyota", modelo="RAV4")

    def ids(**params) -> list[int]:
        return [item["id"] for item in _listar(client, **params)["items"]]

    assert ids(q="camara") == [camara.id]
    assert ids(q="TOYOTA rav4") == [rav4.id]
    assert ids(q="toyota civic") == []
    assert ids(marca="toyota") == [rav4.id]
    assert ids(q="100%") == []


def test_orden_y_desempate_por_id(client: TestClient, db: Session) -> None:
    vendedor = _vendedor(db)
    a = _anuncio(db, vendedor, precio=20000, kilometraje=10, anio=2018)
    b = _anuncio(db, vendedor, precio=10000, kilometraje=30, anio=2022)
    c = _anuncio(db, vendedor, precio=10000, kilometraje=20, anio=2020)

    def ids(orden: str) -> list[int]:
        return [item["id"] for item in _listar(client, orden=orden)["items"]]

    assert ids("recientes") == [c.id, b.id, a.id]
    assert ids("precio_asc") == [c.id, b.id, a.id]
    assert ids("precio_desc") == [a.id, c.id, b.id]
    assert ids("km_asc") == [a.id, c.id, b.id]
    assert ids("anio_desc") == [b.id, c.id, a.id]


def test_paginacion(client: TestClient, db: Session) -> None:
    vendedor = _vendedor(db)
    for _ in range(30):
        _anuncio(db, vendedor)

    pagina3 = _listar(client, page=3, page_size=12)
    assert (pagina3["total"], pagina3["pages"], len(pagina3["items"])) == (30, 3, 6)

    pagina4 = _listar(client, page=4)
    assert (pagina4["total"], pagina4["items"]) == (30, [])

    assert _listar(client, page=10000)["items"] == []


def test_catalogo_vacio(client: TestClient) -> None:
    datos = _listar(client)
    assert (datos["total"], datos["pages"], datos["items"]) == (0, 0, [])


@pytest.mark.parametrize(
    "params",
    [
        {"page": 0},
        {"page": 10001},
        {"page": 10000000000000000000},
        {"page_size": 0},
        {"page_size": 51},
        {"tipo_carroceria": "avion"},
        {"orden": "barato"},
        {"condicion": "seminuevo"},
        {"precio_max": "abc"},
        {"q": "x" * 101},
    ],
)
def test_parametros_invalidos_dan_422(client: TestClient, params: dict) -> None:
    respuesta = client.get("/api/anuncios", params=params)
    assert respuesta.status_code == 422
    assert isinstance(respuesta.json()["detail"], str)


def test_parametros_vacios_se_ignoran_y_minimo_mayor_que_maximo_da_lista_vacia(
    client: TestClient, db: Session
) -> None:
    _anuncio(db, _vendedor(db))

    sin_parametros = _listar(client)
    vacios = client.get("/api/anuncios?q=%20%20&marca=&precio_max=&orden=&page=").json()
    assert vacios == sin_parametros
    assert _listar(client, precio_min=20000, precio_max=10000)["items"] == []


def test_foto_portada_y_forma_del_resumen(client: TestClient, db: Session) -> None:
    vendedor = _vendedor(db)
    con_fotos = _anuncio(db, vendedor)
    sin_fotos = _anuncio(db, vendedor)
    db.add_all(
        [
            Foto(anuncio_id=con_fotos.id, url="/uploads/b.jpg", orden=1),
            Foto(anuncio_id=con_fotos.id, url="/uploads/a.jpg", orden=0),
        ]
    )
    db.flush()

    items = {item["id"]: item for item in _listar(client)["items"]}

    assert items[con_fotos.id]["foto_portada"] == "/uploads/a.jpg"
    assert items[sin_fotos.id]["foto_portada"] is None
    assert set(items[sin_fotos.id]) == {
        "id", "marca", "modelo", "anio", "precio", "kilometraje", "condicion",
        "tipo_carroceria", "transmision", "combustible", "ubicacion", "foto_portada",
    }  # fmt: skip


def test_opciones_con_marcas_publicas_unicas(client: TestClient, db: Session) -> None:
    vendedor = _vendedor(db)
    _anuncio(db, vendedor, marca="Toyota")
    _anuncio(db, vendedor, marca="Toyota")
    _anuncio(db, vendedor, marca="toyota")
    _anuncio(db, vendedor, marca="Honda")
    _anuncio(db, vendedor, marca="Ford", estado="pendiente")

    respuesta = client.get("/api/anuncios/opciones")

    assert respuesta.status_code == 200
    datos = respuesta.json()
    assert datos["marcas"] == ["Honda", "Toyota"]
    assert datos["ordenes"] == ["recientes", "precio_asc", "precio_desc", "km_asc", "anio_desc"]
    assert datos["tipos_carroceria"] == [
        "sedan", "suv", "pickup", "hatchback", "coupe", "van", "otro"
    ]  # fmt: skip
