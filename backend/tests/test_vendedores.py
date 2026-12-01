"""Pruebas de #11: perfil público del vendedor y "Mis anuncios" (CA-11.1 a CA-11.4)."""

from datetime import UTC, datetime, timedelta
from itertools import count

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import create_access_token, hash_password
from app.models.anuncio import Anuncio, Foto
from app.models.usuario import Usuario

_secuencia = count(1)
BASE = datetime(2026, 1, 1, tzinfo=UTC)
ESTADOS = ["pendiente", "aprobado", "rechazado", "pausado", "retirado"]


def _usuario(db: Session, rol: str = "vendedor", activo: bool = True) -> Usuario:
    n = next(_secuencia)
    usuario = Usuario(
        nombre=f"Usuario {n}",
        email=f"usuario{n}@example.com",
        password_hash=hash_password("clave-correcta"),
        telefono="+507 6000-1111" if rol == "vendedor" else None,
        rol=rol,
        activo=activo,
    )
    db.add(usuario)
    db.flush()
    return usuario


def _anuncio(db: Session, vendedor: Usuario, estado: str = "aprobado", minutos: int = 0) -> Anuncio:
    publico = estado in ("aprobado", "pausado", "retirado")
    anuncio = Anuncio(
        vendedor_id=vendedor.id,
        marca="Toyota",
        modelo="Corolla",
        anio=2020,
        precio=15000,
        kilometraje=40000,
        condicion="usado",
        tipo_carroceria="sedan",
        transmision="automatica",
        combustible="gasolina",
        color="Blanco",
        ubicacion="Panamá",
        descripcion="Buen estado.",
        caracteristicas=[],
        estado=estado,
        motivo_rechazo="Fotos poco claras." if estado == "rechazado" else None,
        creado_en=BASE + timedelta(minutes=minutos),
        aprobado_en=BASE + timedelta(minutes=minutos) if publico else None,
    )
    db.add(anuncio)
    db.flush()
    return anuncio


def _cabeceras(usuario: Usuario) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(usuario.id)}"}


def test_ca_11_1_perfil_con_solo_anuncios_publicos_mas_recientes_primero(
    client: TestClient, db: Session
) -> None:
    vendedor = _usuario(db)
    viejo = _anuncio(db, vendedor, "aprobado", minutos=1)
    nuevo = _anuncio(db, vendedor, "aprobado", minutos=5)
    for estado in ("pendiente", "rechazado", "pausado", "retirado"):
        _anuncio(db, vendedor, estado, minutos=9)
    db.add(Foto(anuncio_id=nuevo.id, url="/uploads/anuncios/1/a.jpg", orden=0))
    db.flush()

    respuesta = client.get(f"/api/vendedores/{vendedor.id}")

    assert respuesta.status_code == 200
    datos = respuesta.json()
    assert set(datos) == {"id", "nombre", "telefono", "email", "creado_en", "anuncios"}
    assert datos["id"] == vendedor.id
    assert datos["telefono"] == "+507 6000-1111"
    assert [a["id"] for a in datos["anuncios"]] == [nuevo.id, viejo.id]
    assert datos["anuncios"][0]["foto_portada"] == "/uploads/anuncios/1/a.jpg"
    assert datos["anuncios"][1]["foto_portada"] is None
    assert "estado" not in datos["anuncios"][0]


def test_ca_11_2_perfil_no_vendedor_inactivo_o_inexistente_da_404(
    client: TestClient, db: Session
) -> None:
    ids = [
        _usuario(db, "comprador").id,
        _usuario(db, "admin").id,
        _usuario(db, activo=False).id,
        999_999_999,
    ]
    for id_ in ids:
        respuesta = client.get(f"/api/vendedores/{id_}")
        assert respuesta.status_code == 404
        assert respuesta.json() == {"detail": "Vendedor no encontrado."}


def test_perfil_con_id_no_entero_da_422(client: TestClient) -> None:
    assert client.get("/api/vendedores/abc").status_code == 422


def test_perfil_sin_anuncios_publicos_devuelve_lista_vacia(client: TestClient, db: Session) -> None:
    vendedor = _usuario(db)
    _anuncio(db, vendedor, "pendiente")

    assert client.get(f"/api/vendedores/{vendedor.id}").json()["anuncios"] == []


def test_ca_11_3_mis_anuncios_solo_los_propios_en_todos_los_estados(
    client: TestClient, db: Session
) -> None:
    vendedor = _usuario(db)
    otro = _usuario(db)
    propios = [_anuncio(db, vendedor, estado, minutos=i) for i, estado in enumerate(ESTADOS)]
    _anuncio(db, otro, "aprobado", minutos=50)

    respuesta = client.get("/api/me/anuncios", headers=_cabeceras(vendedor))

    assert respuesta.status_code == 200
    datos = respuesta.json()
    assert [a["id"] for a in datos] == [a.id for a in reversed(propios)]
    assert {a["estado"] for a in datos} == set(ESTADOS)
    rechazado = next(a for a in datos if a["estado"] == "rechazado")
    assert rechazado["motivo_rechazo"] == "Fotos poco claras."
    assert rechazado["aprobado_en"] is None
    for campo in ("creado_en", "actualizado_en", "foto_portada", "precio"):
        assert campo in rechazado


def test_mis_anuncios_vacio_devuelve_arreglo_vacio(client: TestClient, db: Session) -> None:
    vendedor = _usuario(db)

    respuesta = client.get("/api/me/anuncios", headers=_cabeceras(vendedor))

    assert respuesta.status_code == 200
    assert respuesta.json() == []


@pytest.mark.parametrize("rol", ["comprador", "admin"])
def test_ca_11_4_comprador_o_admin_no_pueden_ver_mis_anuncios(
    client: TestClient, db: Session, rol: str
) -> None:
    usuario = _usuario(db, rol)

    respuesta = client.get("/api/me/anuncios", headers=_cabeceras(usuario))

    assert respuesta.status_code == 403
    assert respuesta.json() == {"detail": "No tienes permiso para realizar esta acción."}


def test_ca_11_4_sin_token_da_401(client: TestClient) -> None:
    respuesta = client.get("/api/me/anuncios")

    assert respuesta.status_code == 401
    assert respuesta.json() == {"detail": "No autenticado."}
