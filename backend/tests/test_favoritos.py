"""Pruebas de #97: favoritos del comprador (CA-97.1 a CA-97.10)."""

from datetime import UTC, datetime, timedelta
from itertools import count

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.security import create_access_token, hash_password
from app.models.anuncio import Anuncio
from app.models.favorito import Favorito
from app.models.usuario import Usuario

_secuencia = count(1)
BASE = datetime(2026, 1, 1, tzinfo=UTC)
NO_ENCONTRADO = {"detail": "Anuncio no encontrado."}


def _usuario(db: Session, rol: str = "comprador", activo: bool = True) -> Usuario:
    n = next(_secuencia)
    usuario = Usuario(
        nombre=f"Usuario {n}",
        email=f"favoritos{n}@example.com",
        password_hash=hash_password("clave-correcta"),
        telefono="+507 6000-1111" if rol == "vendedor" else None,
        rol=rol,
        activo=activo,
    )
    db.add(usuario)
    db.flush()
    return usuario


def _anuncio(db: Session, vendedor: Usuario, estado: str = "aprobado") -> Anuncio:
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
        creado_en=BASE,
        aprobado_en=BASE if estado in ("aprobado", "pausado", "retirado") else None,
    )
    db.add(anuncio)
    db.flush()
    return anuncio


def _cabeceras(usuario: Usuario) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(usuario.id)}"}


def _ids(client: TestClient, comprador: Usuario) -> list[int]:
    respuesta = client.get("/api/me/favoritos", headers=_cabeceras(comprador))
    assert respuesta.status_code == 200
    return [a["id"] for a in respuesta.json()]


def test_ca_97_1_guardar_un_anuncio_publico_lo_agrega_a_favoritos(
    client: TestClient, db: Session
) -> None:
    comprador = _usuario(db)
    anuncio = _anuncio(db, _usuario(db, "vendedor"))

    respuesta = client.put(f"/api/me/favoritos/{anuncio.id}", headers=_cabeceras(comprador))

    assert respuesta.status_code == 204
    assert respuesta.content == b""
    assert _ids(client, comprador) == [anuncio.id]


def test_ca_97_2_guardar_dos_veces_no_duplica(client: TestClient, db: Session) -> None:
    comprador = _usuario(db)
    anuncio = _anuncio(db, _usuario(db, "vendedor"))
    for _ in range(2):
        assert (
            client.put(f"/api/me/favoritos/{anuncio.id}", headers=_cabeceras(comprador)).status_code
            == 204
        )

    assert _ids(client, comprador) == [anuncio.id]
    total = db.scalar(select(func.count()).select_from(Favorito))
    assert total == 1


def test_ca_97_3_quitar_un_favorito_y_quitar_uno_que_no_lo_era(
    client: TestClient, db: Session
) -> None:
    comprador = _usuario(db)
    anuncio = _anuncio(db, _usuario(db, "vendedor"))
    client.put(f"/api/me/favoritos/{anuncio.id}", headers=_cabeceras(comprador))

    primera = client.delete(f"/api/me/favoritos/{anuncio.id}", headers=_cabeceras(comprador))
    segunda = client.delete(f"/api/me/favoritos/{anuncio.id}", headers=_cabeceras(comprador))
    inexistente = client.delete("/api/me/favoritos/999999999", headers=_cabeceras(comprador))

    assert (primera.status_code, segunda.status_code, inexistente.status_code) == (204, 204, 204)
    assert _ids(client, comprador) == []


@pytest.mark.parametrize("estado", ["pendiente", "rechazado", "pausado", "retirado"])
def test_ca_97_4_no_se_guarda_un_anuncio_que_no_es_publico(
    client: TestClient, db: Session, estado: str
) -> None:
    comprador = _usuario(db)
    anuncio = _anuncio(db, _usuario(db, "vendedor"), estado)

    respuesta = client.put(f"/api/me/favoritos/{anuncio.id}", headers=_cabeceras(comprador))

    assert respuesta.status_code == 404
    assert respuesta.json() == NO_ENCONTRADO
    assert db.scalar(select(func.count()).select_from(Favorito)) == 0


def test_ca_97_4_no_se_guarda_un_anuncio_de_un_vendedor_inactivo_ni_uno_inexistente(
    client: TestClient, db: Session
) -> None:
    comprador = _usuario(db)
    de_inactivo = _anuncio(db, _usuario(db, "vendedor", activo=False))

    for id_ in (de_inactivo.id, 999_999_999):
        respuesta = client.put(f"/api/me/favoritos/{id_}", headers=_cabeceras(comprador))
        assert respuesta.status_code == 404
        assert respuesta.json() == NO_ENCONTRADO


def test_ca_97_5_el_ultimo_guardado_aparece_primero(client: TestClient, db: Session) -> None:
    comprador = _usuario(db)
    vendedor = _usuario(db, "vendedor")
    anuncios = [_anuncio(db, vendedor) for _ in range(3)]
    for orden, anuncio in enumerate(anuncios):
        db.add(
            Favorito(
                usuario_id=comprador.id,
                anuncio_id=anuncio.id,
                creado_en=BASE + timedelta(minutes=orden),
            )
        )
    db.flush()

    respuesta = client.get("/api/me/favoritos", headers=_cabeceras(comprador))

    assert [a["id"] for a in respuesta.json()] == [a.id for a in reversed(anuncios)]
    assert set(respuesta.json()[0]) == {
        "id",
        "marca",
        "modelo",
        "anio",
        "precio",
        "kilometraje",
        "condicion",
        "tipo_carroceria",
        "transmision",
        "combustible",
        "ubicacion",
        "foto_portada",
    }


def test_ca_97_6_un_favorito_pausado_desaparece_y_reaparece_al_reanudar(
    client: TestClient, db: Session
) -> None:
    comprador = _usuario(db)
    anuncio = _anuncio(db, _usuario(db, "vendedor"))
    client.put(f"/api/me/favoritos/{anuncio.id}", headers=_cabeceras(comprador))

    anuncio.estado = "pausado"
    db.flush()
    assert _ids(client, comprador) == []

    anuncio.estado = "aprobado"
    db.flush()
    assert _ids(client, comprador) == [anuncio.id]


def test_ca_97_7_cada_comprador_ve_solo_sus_favoritos(client: TestClient, db: Session) -> None:
    ana, luis = _usuario(db), _usuario(db)
    vendedor = _usuario(db, "vendedor")
    de_ana, de_luis = _anuncio(db, vendedor), _anuncio(db, vendedor)
    client.put(f"/api/me/favoritos/{de_ana.id}", headers=_cabeceras(ana))
    client.put(f"/api/me/favoritos/{de_luis.id}", headers=_cabeceras(luis))

    assert _ids(client, ana) == [de_ana.id]
    assert _ids(client, luis) == [de_luis.id]


@pytest.mark.parametrize("rol", ["vendedor", "admin"])
def test_ca_97_8_vendedor_y_admin_reciben_403_y_el_visitante_401(
    client: TestClient, db: Session, rol: str
) -> None:
    usuario = _usuario(db, rol)
    anuncio = _anuncio(db, _usuario(db, "vendedor"))
    peticiones = [
        ("get", "/api/me/favoritos"),
        ("put", f"/api/me/favoritos/{anuncio.id}"),
        ("delete", f"/api/me/favoritos/{anuncio.id}"),
    ]
    for metodo, ruta in peticiones:
        con_rol = getattr(client, metodo)(ruta, headers=_cabeceras(usuario))
        assert con_rol.status_code == 403
        assert con_rol.json() == {"detail": "No tienes permiso para realizar esta acción."}
        sin_token = getattr(client, metodo)(ruta)
        assert sin_token.status_code == 401
        assert sin_token.json() == {"detail": "No autenticado."}


def test_ca_97_9_al_eliminar_el_anuncio_se_borra_el_favorito(
    client: TestClient, db: Session
) -> None:
    comprador = _usuario(db)
    vendedor = _usuario(db, "vendedor")
    anuncio = _anuncio(db, vendedor)
    client.put(f"/api/me/favoritos/{anuncio.id}", headers=_cabeceras(comprador))

    respuesta = client.delete(f"/api/anuncios/{anuncio.id}", headers=_cabeceras(vendedor))

    assert respuesta.status_code == 204
    assert _ids(client, comprador) == []
    assert db.scalar(select(func.count()).select_from(Favorito)) == 0


def test_ca_97_10_un_id_que_no_es_entero_da_422(client: TestClient, db: Session) -> None:
    comprador = _usuario(db)

    assert client.put("/api/me/favoritos/abc", headers=_cabeceras(comprador)).status_code == 422
    assert client.delete("/api/me/favoritos/abc", headers=_cabeceras(comprador)).status_code == 422
