"""Pruebas esenciales del backend de #9 (detalle del anuncio, CA-9.1 a CA-9.6)."""

from datetime import UTC, datetime, timedelta

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import create_access_token, hash_password
from app.models.anuncio import Anuncio, Foto
from app.models.usuario import Usuario

NO_ENCONTRADO = "Anuncio no encontrado."


def _usuario(db: Session, email: str, rol: str = "vendedor", activo: bool = True) -> Usuario:
    usuario = Usuario(
        nombre=f"Usuario {rol}",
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


def _anuncio(db: Session, vendedor: Usuario, estado: str = "aprobado") -> Anuncio:
    anuncio = Anuncio(
        vendedor_id=vendedor.id,
        estado=estado,
        motivo_rechazo="Las fotos no corresponden." if estado == "rechazado" else None,
        aprobado_en=datetime.now(UTC) if estado in ("aprobado", "pausado", "retirado") else None,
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
        ubicacion="Panamá, Bella Vista",
        descripcion="Único dueño.",
        caracteristicas=["Bluetooth"],
    )
    db.add(anuncio)
    db.commit()
    return anuncio


@pytest.fixture
def vendedor(db: Session) -> Usuario:
    return _usuario(db, "vendedor@example.com")


def test_ca_9_1_visitante_ve_detalle_publico_con_fotos_ordenadas(
    client: TestClient, db: Session, vendedor: Usuario
) -> None:
    anuncio = _anuncio(db, vendedor)
    db.add_all(
        [
            Foto(anuncio_id=anuncio.id, url="/uploads/b.jpg", public_id="b", orden=1),
            Foto(anuncio_id=anuncio.id, url="/uploads/a.jpg", public_id="a", orden=0),
        ]
    )
    db.commit()

    respuesta = client.get(f"/api/anuncios/{anuncio.id}")

    assert respuesta.status_code == 200
    datos = respuesta.json()
    assert datos["id"] == anuncio.id
    assert [foto["orden"] for foto in datos["fotos"]] == [0, 1]
    assert datos["vendedor"] == {
        "id": vendedor.id,
        "nombre": "Usuario vendedor",
        "telefono": "+507 6000-1111",
        "email": "vendedor@example.com",
    }


@pytest.mark.parametrize(
    "estado", ["pendiente", "rechazado", "pausado", "retirado", "aprobado_inactivo"]
)
def test_ca_9_2_anuncio_no_publico_da_404_a_visitante_comprador_y_otro_vendedor(
    client: TestClient, db: Session, estado: str
) -> None:
    inactivo = estado == "aprobado_inactivo"
    dueno = _usuario(db, "dueno@example.com", activo=not inactivo)
    anuncio = _anuncio(db, dueno, "aprobado" if inactivo else estado)
    comprador = _usuario(db, "comprador@example.com", rol="comprador")
    otro = _usuario(db, "otro@example.com")

    for cabeceras in ({}, _cabeceras(comprador), _cabeceras(otro)):
        respuesta = client.get(f"/api/anuncios/{anuncio.id}", headers=cabeceras)
        assert respuesta.status_code == 404
        assert respuesta.json() == {"detail": NO_ENCONTRADO}


def test_ca_9_3_dueno_ve_su_anuncio_rechazado_con_motivo(
    client: TestClient, db: Session, vendedor: Usuario
) -> None:
    anuncio = _anuncio(db, vendedor, "rechazado")

    respuesta = client.get(f"/api/anuncios/{anuncio.id}", headers=_cabeceras(vendedor))

    assert respuesta.status_code == 200
    assert respuesta.json()["estado"] == "rechazado"
    assert respuesta.json()["motivo_rechazo"] == "Las fotos no corresponden."


def test_ca_9_4_admin_ve_anuncio_en_cualquier_estado(
    client: TestClient, db: Session, vendedor: Usuario
) -> None:
    admin = _usuario(db, "admin@example.com", rol="admin")
    for estado in ("pendiente", "pausado", "retirado"):
        anuncio = _anuncio(db, vendedor, estado)
        respuesta = client.get(f"/api/anuncios/{anuncio.id}", headers=_cabeceras(admin))
        assert respuesta.status_code == 200
        assert respuesta.json()["estado"] == estado


def test_ca_9_5_token_invalido_o_expirado_se_trata_como_anonimo(
    client: TestClient, db: Session, vendedor: Usuario
) -> None:
    publico = _anuncio(db, vendedor)
    pendiente = _anuncio(db, vendedor, "pendiente")
    expirado = jwt.encode(
        {"sub": str(vendedor.id), "exp": datetime.now(UTC) - timedelta(hours=1)},
        "otra-clave-que-no-es-la-del-servidor-0123456789",
        algorithm="HS256",
    )
    for token in (expirado, "no.es.un.token"):
        cabeceras = {"Authorization": f"Bearer {token}"}
        assert client.get(f"/api/anuncios/{publico.id}", headers=cabeceras).status_code == 200
        respuesta = client.get(f"/api/anuncios/{pendiente.id}", headers=cabeceras)
        assert respuesta.status_code == 404
        assert respuesta.json() == {"detail": NO_ENCONTRADO}


def test_ca_9_6_id_inexistente_da_404_y_no_entero_da_422(client: TestClient) -> None:
    respuesta = client.get("/api/anuncios/999999")
    assert respuesta.status_code == 404
    assert respuesta.json() == {"detail": NO_ENCONTRADO}
    assert client.get("/api/anuncios/abc").status_code == 422
    # `/opciones` sigue declarada antes que `/{id}`.
    assert client.get("/api/anuncios/opciones").status_code == 200
