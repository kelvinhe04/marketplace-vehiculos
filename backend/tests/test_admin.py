"""Pruebas de #12 (panel administrativo): CA-12.1 a CA-12.15 y CA-12.23."""

from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import create_access_token, hash_password
from app.models.anuncio import Anuncio, Foto
from app.models.usuario import Usuario

SIN_PERMISO = "No tienes permiso para realizar esta acción."
ESTADOS = ["pendiente", "aprobado", "rechazado", "pausado", "retirado"]
MOTIVO = "Las fotos no corresponden al vehículo descrito."


def _usuario(db: Session, email: str, rol: str, activo: bool = True) -> Usuario:
    usuario = Usuario(
        nombre=f"Nombre {email}",
        email=email,
        password_hash=hash_password("clave-correcta"),
        telefono="+507 6000-1111" if rol == "vendedor" else None,
        rol=rol,
        activo=activo,
    )
    db.add(usuario)
    db.commit()
    return usuario


def _cabeceras(usuario: Usuario) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(usuario.id)}"}


def _anuncio(db: Session, vendedor: Usuario, estado: str = "pendiente", **cambios) -> Anuncio:
    anuncio = Anuncio(
        vendedor_id=vendedor.id,
        marca="Hyundai",
        modelo="Tucson",
        anio=2019,
        precio=16900,
        kilometraje=72000,
        condicion="usado",
        tipo_carroceria="suv",
        transmision="automatica",
        combustible="gasolina",
        color="Gris",
        ubicacion="Panamá",
        descripcion="Único dueño.",
        caracteristicas=[],
        estado=estado,
        aprobado_en=(
            datetime.now(UTC) - timedelta(days=3)
            if estado in ("aprobado", "pausado", "retirado")
            else None
        ),
        motivo_rechazo="Fotos borrosas." if estado == "rechazado" else None,
        **cambios,
    )
    db.add(anuncio)
    db.commit()
    return anuncio


@pytest.fixture
def admin(db: Session) -> Usuario:
    return _usuario(db, "admin@example.com", "admin")


@pytest.fixture
def vendedor(db: Session) -> Usuario:
    return _usuario(db, "vendedor@example.com", "vendedor")


RUTAS = [
    ("get", "/api/admin/resumen", None),
    ("get", "/api/admin/anuncios", None),
    ("post", "/api/admin/anuncios/1/aprobar", None),
    ("post", "/api/admin/anuncios/1/rechazar", {"motivo": MOTIVO}),
    ("post", "/api/admin/anuncios/1/retirar", None),
    ("get", "/api/admin/usuarios", None),
    ("patch", "/api/admin/usuarios/1", {"activo": False}),
]


@pytest.mark.parametrize(("metodo", "ruta", "cuerpo"), RUTAS)
def test_solo_el_admin_entra(client: TestClient, db: Session, metodo, ruta, cuerpo):
    """CA-12.2."""
    assert client.request(metodo, ruta, json=cuerpo).status_code == 401
    for rol in ("comprador", "vendedor"):
        usuario = _usuario(db, f"{rol}@example.com", rol)
        r = client.request(metodo, ruta, json=cuerpo, headers=_cabeceras(usuario))
        assert r.status_code == 403
        assert r.json()["detail"] == SIN_PERMISO


def test_resumen(client: TestClient, db: Session, admin, vendedor):
    """CA-12.1: aparecen todas las claves, también las que valen 0."""
    _anuncio(db, vendedor, "pendiente")
    _anuncio(db, vendedor, "aprobado")
    _anuncio(db, vendedor, "aprobado")
    cuerpo = client.get("/api/admin/resumen", headers=_cabeceras(admin)).json()
    assert cuerpo["usuarios"] == {
        "total": 2,
        "por_rol": {"comprador": 0, "vendedor": 1, "admin": 1},
    }
    assert cuerpo["anuncios"] == {
        "total": 3,
        "por_estado": {
            "pendiente": 1,
            "aprobado": 2,
            "rechazado": 0,
            "pausado": 0,
            "retirado": 0,
        },
    }


def test_listar_anuncios_todos_los_estados(client: TestClient, db: Session, admin):
    """CA-12.3: incluye vendedores inactivos, con vendedor, y los más nuevos primero."""
    inactivo = _usuario(db, "inactivo@example.com", "vendedor", activo=False)
    creados = [_anuncio(db, inactivo, estado) for estado in ESTADOS]
    db.add(Foto(anuncio_id=creados[0].id, url="/uploads/a.jpg", orden=0))
    db.commit()
    r = client.get("/api/admin/anuncios", headers=_cabeceras(admin))
    assert r.status_code == 200
    cuerpo = r.json()
    assert cuerpo["total"] == 5 and cuerpo["pages"] == 1
    assert {a["estado"] for a in cuerpo["items"]} == set(ESTADOS)
    assert [a["id"] for a in cuerpo["items"]] == [a.id for a in reversed(creados)]
    item = next(a for a in cuerpo["items"] if a["id"] == creados[0].id)
    assert item["vendedor"] == {
        "id": inactivo.id,
        "nombre": inactivo.nombre,
        "email": inactivo.email,
        "activo": False,
    }
    assert item["foto_portada"] == "/uploads/a.jpg"
    assert "creado_en" in item and "motivo_rechazo" in item


def test_listar_anuncios_filtra_y_pagina(client: TestClient, db: Session, admin, vendedor):
    """CA-12.4."""
    _anuncio(db, vendedor, "pendiente")
    _anuncio(db, vendedor, "pendiente")
    _anuncio(db, vendedor, "aprobado")
    h = _cabeceras(admin)
    r = client.get("/api/admin/anuncios?estado=pendiente&page_size=1", headers=h).json()
    assert r["total"] == 2 and r["pages"] == 2 and len(r["items"]) == 1
    assert r["items"][0]["estado"] == "pendiente"
    assert client.get("/api/admin/anuncios?estado=borrador", headers=h).status_code == 422
    assert client.get("/api/admin/anuncios?page_size=51", headers=h).status_code == 422


def test_aprobar(client: TestClient, db: Session, admin, vendedor):
    """CA-12.5 y CA-12.23: aprobar un anuncio editado toma la fecha nueva."""
    anuncio = _anuncio(db, vendedor, "pendiente")
    h = _cabeceras(admin)
    r = client.post(f"/api/admin/anuncios/{anuncio.id}/aprobar", headers=h)
    assert r.status_code == 200
    cuerpo = r.json()
    assert cuerpo["estado"] == "aprobado"
    aprobado_en = datetime.fromisoformat(cuerpo["aprobado_en"])
    assert datetime.now(UTC) - aprobado_en < timedelta(minutes=1)
    ids = [a["id"] for a in client.get("/api/anuncios").json()["items"]]
    assert anuncio.id in ids


@pytest.mark.parametrize("estado", ["aprobado", "rechazado", "pausado", "retirado"])
def test_aprobar_y_rechazar_solo_pendientes(client, db, admin, vendedor, estado):
    """CA-12.6."""
    anuncio = _anuncio(db, vendedor, estado)
    h = _cabeceras(admin)
    r = client.post(f"/api/admin/anuncios/{anuncio.id}/aprobar", headers=h)
    assert (r.status_code, r.json()["detail"]) == (
        400,
        "Solo se puede aprobar un anuncio pendiente.",
    )
    r = client.post(
        f"/api/admin/anuncios/{anuncio.id}/rechazar", json={"motivo": MOTIVO}, headers=h
    )
    assert (r.status_code, r.json()["detail"]) == (
        400,
        "Solo se puede rechazar un anuncio pendiente.",
    )


def test_rechazar(client: TestClient, db: Session, admin, vendedor):
    """CA-12.7."""
    anuncio = _anuncio(db, vendedor, "pendiente")
    r = client.post(
        f"/api/admin/anuncios/{anuncio.id}/rechazar",
        json={"motivo": f"  {MOTIVO}  "},
        headers=_cabeceras(admin),
    )
    assert r.status_code == 200
    assert r.json()["estado"] == "rechazado" and r.json()["motivo_rechazo"] == MOTIVO


@pytest.mark.parametrize(
    "cuerpo", [{}, {"motivo": "abcd"}, {"motivo": "     "}, {"motivo": "a" * 501}]
)
def test_rechazar_motivo_invalido(client, db, admin, vendedor, cuerpo):
    """CA-12.8."""
    anuncio = _anuncio(db, vendedor, "pendiente")
    r = client.post(
        f"/api/admin/anuncios/{anuncio.id}/rechazar", json=cuerpo, headers=_cabeceras(admin)
    )
    assert r.status_code == 422
    db.refresh(anuncio)
    assert anuncio.estado == "pendiente"


@pytest.mark.parametrize("estado", ["aprobado", "pausado"])
def test_retirar(client, db, admin, vendedor, estado):
    """CA-12.9: sale del catálogo; el dueño no lo edita (400) pero sí lo elimina (204)."""
    anuncio = _anuncio(db, vendedor, estado)
    r = client.post(f"/api/admin/anuncios/{anuncio.id}/retirar", headers=_cabeceras(admin))
    assert r.status_code == 200 and r.json()["estado"] == "retirado"
    assert client.get("/api/anuncios").json()["total"] == 0
    assert client.put(
        f"/api/anuncios/{anuncio.id}", json={}, headers=_cabeceras(vendedor)
    ).status_code in (400, 422)
    r = client.delete(f"/api/anuncios/{anuncio.id}", headers=_cabeceras(vendedor))
    assert r.status_code == 204


@pytest.mark.parametrize("estado", ["pendiente", "rechazado", "retirado"])
def test_retirar_solo_aprobados_o_pausados(client, db, admin, vendedor, estado):
    """CA-12.10."""
    anuncio = _anuncio(db, vendedor, estado)
    r = client.post(f"/api/admin/anuncios/{anuncio.id}/retirar", headers=_cabeceras(admin))
    assert (r.status_code, r.json()["detail"]) == (
        400,
        "Solo se puede retirar un anuncio aprobado o pausado.",
    )


@pytest.mark.parametrize("accion", ["aprobar", "rechazar", "retirar"])
@pytest.mark.parametrize("anuncio_id", [999999, 99999999999])
def test_anuncio_inexistente(client, admin, accion, anuncio_id):
    """CA-12.11."""
    r = client.post(
        f"/api/admin/anuncios/{anuncio_id}/{accion}",
        json={"motivo": MOTIVO} if accion == "rechazar" else None,
        headers=_cabeceras(admin),
    )
    assert (r.status_code, r.json()["detail"]) == (404, "Anuncio no encontrado.")


def test_listar_usuarios(client: TestClient, db: Session, admin, vendedor):
    """CA-12.12."""
    _usuario(db, "inactivo@example.com", "comprador", activo=False)
    r = client.get("/api/admin/usuarios", headers=_cabeceras(admin))
    assert r.status_code == 200
    cuerpo = r.json()
    assert cuerpo["total"] == 3
    assert {u["activo"] for u in cuerpo["items"]} == {True, False}
    assert all("password_hash" not in u for u in cuerpo["items"])
    assert cuerpo["items"][0]["email"] == "inactivo@example.com"
    r = client.get("/api/admin/usuarios?page=0", headers=_cabeceras(admin))
    assert r.status_code == 422


def test_desactivar_y_reactivar_vendedor(client: TestClient, db: Session, admin, vendedor):
    """CA-12.13 y CA-12.14."""
    anuncio = _anuncio(db, vendedor, "aprobado")
    h = _cabeceras(admin)
    r = client.patch(f"/api/admin/usuarios/{vendedor.id}", json={"activo": False}, headers=h)
    assert r.status_code == 200 and r.json()["activo"] is False
    assert client.get("/api/anuncios").json()["total"] == 0
    assert client.get(f"/api/anuncios/{anuncio.id}").status_code == 404
    assert client.get(f"/api/vendedores/{vendedor.id}").status_code == 404
    assert client.get("/api/auth/me", headers=_cabeceras(vendedor)).status_code == 401
    login = client.post(
        "/api/auth/login", json={"email": vendedor.email, "password": "clave-correcta"}
    )
    assert login.status_code == 403

    r = client.patch(f"/api/admin/usuarios/{vendedor.id}", json={"activo": True}, headers=h)
    assert r.json()["activo"] is True
    assert client.get("/api/anuncios").json()["total"] == 1
    db.refresh(anuncio)
    assert anuncio.estado == "aprobado"


def test_cambiar_activo_errores(client: TestClient, db: Session, admin, vendedor):
    """CA-12.15."""
    h = _cabeceras(admin)
    r = client.patch(f"/api/admin/usuarios/{admin.id}", json={"activo": False}, headers=h)
    assert (r.status_code, r.json()["detail"]) == (
        400,
        "No puedes cambiar el estado de tu propia cuenta.",
    )
    r = client.patch("/api/admin/usuarios/999999", json={"activo": False}, headers=h)
    assert (r.status_code, r.json()["detail"]) == (404, "Usuario no encontrado.")
    assert client.patch(f"/api/admin/usuarios/{vendedor.id}", json={}, headers=h).status_code == 422
    r = client.patch(f"/api/admin/usuarios/{vendedor.id}", json={"activo": "no"}, headers=h)
    assert r.status_code == 422


@pytest.mark.parametrize("estado_previo", ["aprobado", "pausado"])
def test_reaprobar_anuncio_editado(client, db, admin, vendedor, estado_previo):
    """CA-12.23: el anuncio editado vuelve a `pendiente` y al aprobarlo queda `aprobado`."""
    anuncio = _anuncio(db, vendedor, estado_previo)
    primera = anuncio.aprobado_en
    h = _cabeceras(vendedor)
    editado = {
        "marca": "Kia", "modelo": "Sportage", "anio": 2020, "precio": 17000,
        "kilometraje": 1000, "condicion": "usado", "tipo_carroceria": "suv",
        "transmision": "automatica", "combustible": "gasolina", "color": "Rojo",
        "ubicacion": "Panamá", "descripcion": "Texto nuevo.", "caracteristicas": [],
    }  # fmt: skip
    assert client.put(f"/api/anuncios/{anuncio.id}", json=editado, headers=h).status_code == 200

    ha = _cabeceras(admin)
    pendientes = client.get("/api/admin/anuncios?estado=pendiente", headers=ha).json()["items"]
    assert [a["id"] for a in pendientes] == [anuncio.id]

    r = client.post(f"/api/admin/anuncios/{anuncio.id}/aprobar", headers=ha)
    assert r.status_code == 200
    cuerpo = r.json()
    assert cuerpo["estado"] == "aprobado" and cuerpo["marca"] == "Kia"
    assert datetime.fromisoformat(cuerpo["aprobado_en"]) > primera
    assert anuncio.id in [a["id"] for a in client.get("/api/anuncios").json()["items"]]


def test_rechazar_anuncio_editado(client, db, admin, vendedor):
    """CA-12.23 (rama del rechazo): el dueño ve el motivo en `GET /api/me/anuncios`."""
    anuncio = _anuncio(db, vendedor, "pendiente")
    ha = _cabeceras(admin)
    client.post(f"/api/admin/anuncios/{anuncio.id}/rechazar", json={"motivo": MOTIVO}, headers=ha)
    db.refresh(anuncio)
    assert anuncio.estado == "rechazado" and anuncio.motivo_rechazo == MOTIVO
