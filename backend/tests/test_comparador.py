"""Pruebas del backend de #10 (comparador, CA-10.1 a CA-10.6)."""

from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import create_access_token, hash_password
from app.models.anuncio import Anuncio, Foto
from app.models.usuario import Usuario

NO_DISPONIBLE = "Uno o más anuncios no están disponibles para comparar."
CANTIDAD = "Debes elegir entre 2 y 3 anuncios distintos."


def _vendedor(db: Session, email: str = "vendedor@example.com", activo: bool = True) -> Usuario:
    usuario = Usuario(
        nombre="Vendedor",
        email=email,
        password_hash=hash_password("clave-correcta"),
        telefono="+507 6000-1111",
        rol="vendedor",
        activo=activo,
    )
    db.add(usuario)
    db.commit()
    return usuario


def _anuncio(db: Session, vendedor: Usuario, estado: str = "aprobado", modelo: str = "Tucson"):
    anuncio = Anuncio(
        vendedor_id=vendedor.id,
        estado=estado,
        aprobado_en=datetime.now(UTC) if estado != "pendiente" else None,
        marca="Hyundai",
        modelo=modelo,
        anio=2019,
        precio=16900,
        kilometraje=72000,
        condicion="usado",
        tipo_carroceria="suv",
        transmision="automatica",
        combustible="gasolina",
        color="Gris",
        ubicacion="Panamá, Bella Vista",
        descripcion="Único dueño.",
        caracteristicas=["Bluetooth", "Cámara de reversa"],
    )
    db.add(anuncio)
    db.commit()
    return anuncio


@pytest.fixture
def vendedor(db: Session) -> Usuario:
    return _vendedor(db)


def test_ca_10_1_respeta_el_orden_pedido_y_trae_portada(
    client: TestClient, db: Session, vendedor: Usuario
) -> None:
    a = _anuncio(db, vendedor, modelo="A")
    b = _anuncio(db, vendedor, modelo="B")
    db.add_all(
        [
            Foto(anuncio_id=a.id, url="/uploads/a1.jpg", public_id="a1", orden=1),
            Foto(anuncio_id=a.id, url="/uploads/a0.jpg", public_id="a0", orden=0),
        ]
    )
    db.commit()

    respuesta = client.get(f"/api/anuncios/comparar?ids={b.id},{a.id}")

    assert respuesta.status_code == 200
    datos = respuesta.json()
    assert [item["id"] for item in datos] == [b.id, a.id]
    assert datos[0]["foto_portada"] is None
    assert datos[1]["foto_portada"] == "/uploads/a0.jpg"


def test_ca_10_2_tres_anuncios_con_color_y_caracteristicas(
    client: TestClient, db: Session, vendedor: Usuario
) -> None:
    ids = [_anuncio(db, vendedor).id for _ in range(3)]

    respuesta = client.get("/api/anuncios/comparar", params={"ids": ",".join(map(str, ids))})

    assert respuesta.status_code == 200
    datos = respuesta.json()
    assert len(datos) == 3
    for item in datos:
        assert item["color"] == "Gris"
        assert item["caracteristicas"] == ["Bluetooth", "Cámara de reversa"]
        assert "descripcion" not in item


def test_ca_10_3_cantidad_invalida_o_repetidos_da_400(
    client: TestClient, db: Session, vendedor: Usuario
) -> None:
    ids = [_anuncio(db, vendedor).id for _ in range(4)]
    casos = [str(ids[0]), ",".join(map(str, ids)), f"{ids[0]},{ids[0]}"]

    for valor in casos:
        respuesta = client.get("/api/anuncios/comparar", params={"ids": valor})
        assert respuesta.status_code == 400
        assert respuesta.json() == {"detail": CANTIDAD}


@pytest.mark.parametrize("caso", ["pausado", "inexistente", "vendedor_inactivo"])
def test_ca_10_4_anuncio_no_publico_da_404(
    client: TestClient, db: Session, vendedor: Usuario, caso: str
) -> None:
    publico = _anuncio(db, vendedor)
    if caso == "inexistente":
        otro_id = 999_999
    elif caso == "pausado":
        otro_id = _anuncio(db, vendedor, "pausado").id
    else:
        otro_id = _anuncio(db, _vendedor(db, "inactivo@example.com", activo=False)).id

    respuesta = client.get(f"/api/anuncios/comparar?ids={publico.id},{otro_id}")

    assert respuesta.status_code == 404
    assert respuesta.json() == {"detail": NO_DISPONIBLE}


def test_id_fuera_de_rango_da_404_y_no_falla(client: TestClient, db: Session) -> None:
    respuesta = client.get("/api/anuncios/comparar?ids=1,99999999999")

    assert respuesta.status_code == 404
    assert respuesta.json() == {"detail": NO_DISPONIBLE}


@pytest.mark.parametrize(
    ("consulta", "detalle"),
    [
        ("?ids=1,abc", "ids: debe ser una lista de números enteros separados por comas"),
        ("?ids=1,,2", "ids: debe ser una lista de números enteros separados por comas"),
        ("", "ids: es obligatorio"),
        ("?ids=", "ids: es obligatorio"),
    ],
)
def test_ca_10_5_ids_mal_formados_dan_422(client: TestClient, consulta: str, detalle: str) -> None:
    respuesta = client.get(f"/api/anuncios/comparar{consulta}")

    assert respuesta.status_code == 422
    assert respuesta.json() == {"detail": detalle}


def test_ca_10_6_es_publico_con_o_sin_token(
    client: TestClient, db: Session, vendedor: Usuario
) -> None:
    a = _anuncio(db, vendedor)
    b = _anuncio(db, vendedor)
    url = f"/api/anuncios/comparar?ids={a.id},{b.id}"
    token = {"Authorization": f"Bearer {create_access_token(vendedor.id)}"}

    sin_token = client.get(url)
    con_token = client.get(url, headers=token)

    assert sin_token.status_code == con_token.status_code == 200
    assert sin_token.json() == con_token.json()
