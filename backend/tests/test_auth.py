"""Pruebas de #6 — Registro, login y roles: criterios CA-6.1 a CA-6.14 y CA-6.27 de
`specs/acceptance-criteria.md`.

Cada prueba lleva en su nombre el criterio que comprueba (`test_ca_6_<n>_...`).
"""

import os
import subprocess
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Annotated

import jwt
import pytest
from fastapi import Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.core.deps import require_roles
from app.core.security import hash_password, verify_password
from app.db import get_db
from app.models.usuario import Usuario

BACKEND = Path(__file__).resolve().parents[1]

SIN_CAMPO = object()  # marca "quitar este campo del cuerpo"

REGISTRO = {
    "nombre": "Ana Castillo",
    "email": "ana@example.com",
    "password": "una-clave-segura",
    "telefono": "+507 6000-1111",
    "rol": "comprador",
}

MSG_401_CREDENCIALES = "Email o contraseña incorrectos."
MSG_403_DESACTIVADA = "Tu cuenta está desactivada. Contacta al administrador."
MSG_401_NO_AUTENTICADO = "No autenticado."
MSG_401_SESION = "Sesión inválida o expirada."
MSG_403_PERMISO = "No tienes permiso para realizar esta acción."


def _cuerpo(**cambios: object) -> dict[str, object]:
    cuerpo = {**REGISTRO, **cambios}
    return {campo: valor for campo, valor in cuerpo.items() if valor is not SIN_CAMPO}


def _registrar(client: TestClient, **cambios: object):
    return client.post("/api/auth/registro", json=_cuerpo(**cambios))


def _crear_usuario(db: Session, email: str = "luis@example.com", **campos: object) -> Usuario:
    """Inserta un usuario directo en la base (contraseña: `clave-correcta`)."""
    datos = {
        "nombre": "Luis Pérez",
        "email": email,
        "password_hash": hash_password("clave-correcta"),
        "rol": "comprador",
    }
    usuario = Usuario(**{**datos, **campos})
    db.add(usuario)
    db.flush()
    return usuario


def _login(client: TestClient, email: str, password: str):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _cantidad_usuarios(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(Usuario)) or 0


def _token(usuario_id: int | str, *, secreto: str | None = None, **claims: object) -> str:
    """JWT con la forma del de la app, para armar casos que el backend debe rechazar."""
    payload: dict[str, object] = {"sub": str(usuario_id), "exp": 9999999999, **claims}
    return jwt.encode(payload, secreto or get_settings().jwt_secret, algorithm="HS256")


# ---------------------------------------------------------------------------
# CA-6.1 a CA-6.6 — Registro
# ---------------------------------------------------------------------------


def test_ca_6_1_registro_responde_201_con_token_y_usuario_normalizado(client: TestClient):
    respuesta = client.post(
        "/api/auth/registro",
        json={
            "nombre": "Ana Castillo",
            "email": "  Ana@Example.com ",
            "password": "12345678",
            "rol": "comprador",
        },
    )

    assert respuesta.status_code == 201
    cuerpo = respuesta.json()
    assert cuerpo["token_type"] == "bearer"
    assert cuerpo["access_token"]
    usuario = cuerpo["usuario"]
    assert usuario["email"] == "ana@example.com"
    assert usuario["rol"] == "comprador"
    assert usuario["activo"] is True
    assert usuario["nombre"] == "Ana Castillo"
    assert usuario["telefono"] is None
    assert isinstance(usuario["id"], int)
    assert usuario["creado_en"].endswith("Z")
    for campo in ("password", "password_hash"):
        assert campo not in usuario
        assert campo not in cuerpo
    assert "12345678" not in respuesta.text


def test_ca_6_1_el_token_del_registro_deja_la_sesion_iniciada(client: TestClient):
    cuerpo = _registrar(client).json()

    payload = jwt.decode(cuerpo["access_token"], get_settings().jwt_secret, algorithms=["HS256"])
    assert payload["sub"] == str(cuerpo["usuario"]["id"])
    me = client.get("/api/auth/me", headers=_auth(cuerpo["access_token"]))
    assert me.status_code == 200
    assert me.json() == cuerpo["usuario"]


def test_ca_6_2_registro_de_vendedor_guarda_rol_y_telefono(client: TestClient):
    respuesta = _registrar(client, rol="vendedor", telefono="+507 6000-1111")

    assert respuesta.status_code == 201
    usuario = respuesta.json()["usuario"]
    assert usuario["rol"] == "vendedor"
    assert usuario["telefono"] == "+507 6000-1111"


@pytest.mark.parametrize(
    "telefono", ["", "   ", None, SIN_CAMPO], ids=["vacio", "espacios", "null", "ausente"]
)
def test_ca_6_2_telefono_vacio_de_un_comprador_queda_como_null(
    client: TestClient, db: Session, telefono: object
):
    respuesta = _registrar(client, rol="comprador", telefono=telefono)

    assert respuesta.status_code == 201
    assert respuesta.json()["usuario"]["rol"] == "comprador"
    assert respuesta.json()["usuario"]["telefono"] is None
    assert db.scalars(select(Usuario)).one().telefono is None


def test_ca_6_2_un_comprador_con_telefono_lo_conserva(client: TestClient, db: Session):
    respuesta = _registrar(client, rol="comprador", telefono="+507 6000-1111")

    assert respuesta.status_code == 201
    assert respuesta.json()["usuario"]["telefono"] == "+507 6000-1111"
    assert db.scalars(select(Usuario)).one().telefono == "+507 6000-1111"


def test_ca_6_2_el_vendedor_con_telefono_queda_guardado_en_la_base(client: TestClient, db: Session):
    _registrar(client, rol="vendedor", telefono="+507 6000-1111")

    usuario = db.scalars(select(Usuario)).one()
    assert (usuario.rol, usuario.telefono) == ("vendedor", "+507 6000-1111")


def test_ca_6_3_registro_con_rol_admin_da_422_y_no_crea_usuario(client: TestClient, db: Session):
    respuesta = _registrar(client, rol="admin")

    assert respuesta.status_code == 422
    assert respuesta.json() == {"detail": "rol: valor no permitido"}
    assert _cantidad_usuarios(db) == 0


@pytest.mark.parametrize("rol", ["superusuario", "", "Vendedor", 1, SIN_CAMPO])
def test_ca_6_3_cualquier_rol_fuera_de_comprador_o_vendedor_da_422(
    client: TestClient, db: Session, rol: object
):
    respuesta = _registrar(client, rol=rol)

    assert respuesta.status_code == 422
    assert respuesta.json()["detail"].startswith("rol: ")
    assert _cantidad_usuarios(db) == 0


@pytest.mark.parametrize(
    ("campo", "valor", "detalle"),
    [
        ("password", "1234567", "password: debe tener al menos 8 caracteres"),
        ("email", "sin-arroba", "email: no es un email válido"),
        ("nombre", "A", "nombre: debe tener al menos 2 caracteres"),
        ("nombre", "     ", "nombre: debe tener al menos 2 caracteres"),
        ("telefono", "abc12345", "telefono: valor no válido"),
        ("email", SIN_CAMPO, "email: es obligatorio"),
    ],
    ids=[
        "password_de_7",
        "email_sin_arroba",
        "nombre_de_1_caracter",
        "nombre_solo_espacios",
        "telefono_con_letras",
        "sin_email",
    ],
)
def test_ca_6_4_registro_con_dato_invalido_da_422_y_no_crea_usuario(
    client: TestClient, db: Session, campo: str, valor: object, detalle: str
):
    respuesta = _registrar(client, **{campo: valor})

    assert respuesta.status_code == 422
    texto = respuesta.json()["detail"]
    assert isinstance(texto, str)
    assert texto.startswith(f"{campo}:")
    assert texto == detalle
    assert _cantidad_usuarios(db) == 0


@pytest.mark.parametrize(
    ("cambio", "detalle"),
    [
        ({"password": "x" * 129}, "password: debe tener como máximo 128 caracteres"),
        ({"password": SIN_CAMPO}, "password: es obligatorio"),
        ({"nombre": "N" * 101}, "nombre: debe tener como máximo 100 caracteres"),
        ({"nombre": SIN_CAMPO}, "nombre: es obligatorio"),
        ({"email": "a" * 250 + "@example.com"}, "email: debe tener como máximo 255 caracteres"),
        ({"email": ""}, "email: no es un email válido"),
        ({"telefono": "123456"}, "telefono: debe tener al menos 7 caracteres"),
        ({"telefono": "1" * 21}, "telefono: debe tener como máximo 20 caracteres"),
        ({"telefono": "+507 6000-1111#"}, "telefono: valor no válido"),
    ],
    ids=[
        "password_de_129",
        "sin_password",
        "nombre_de_101",
        "sin_nombre",
        "email_de_mas_de_255",
        "email_vacio",
        "telefono_de_6",
        "telefono_de_21",
        "telefono_con_simbolo_no_permitido",
    ],
)
def test_ca_6_4_limites_de_longitud_y_campos_obligatorios(
    client: TestClient, db: Session, cambio: dict[str, object], detalle: str
):
    respuesta = _registrar(client, **cambio)

    assert respuesta.status_code == 422
    assert respuesta.json() == {"detail": detalle}
    assert _cantidad_usuarios(db) == 0


@pytest.mark.parametrize(
    "cambio",
    [
        {"password": "12345678"},
        {"password": "x" * 128},
        {"nombre": "Al"},
        {"nombre": "N" * 100},
        {"telefono": "1234567"},
        {"telefono": "(507) 6000-111 +"},
    ],
    ids=["password_8", "password_128", "nombre_2", "nombre_100", "telefono_7", "telefono_simbolos"],
)
def test_ca_6_4_los_valores_en_el_limite_si_se_aceptan(
    client: TestClient, cambio: dict[str, object]
):
    assert _registrar(client, **cambio).status_code == 201


def test_ca_6_4_cuerpo_que_no_es_json_da_422_en_espanol(client: TestClient, db: Session):
    respuesta = client.post(
        "/api/auth/registro", content="{no es json", headers={"Content-Type": "application/json"}
    )

    assert respuesta.status_code == 422
    assert respuesta.json() == {"detail": "El cuerpo de la petición no es un JSON válido."}
    assert _cantidad_usuarios(db) == 0


def test_ca_6_5_email_repetido_sin_distinguir_mayusculas_da_409(client: TestClient, db: Session):
    primero = _registrar(client, email="ana@example.com")
    assert primero.status_code == 201
    hash_original = db.scalars(select(Usuario)).one().password_hash

    for email in ("ANA@example.com", "  Ana@Example.COM  ", "ana@example.com"):
        repetido = _registrar(client, email=email, password="otra-clave-distinta", rol="vendedor")
        assert repetido.status_code == 409
        assert repetido.json() == {"detail": "Ya existe una cuenta con ese email."}

    # La cuenta original no cambia y no se creó ninguna otra.
    usuario = db.scalars(select(Usuario)).one()
    assert usuario.password_hash == hash_original
    assert usuario.rol == "comprador"


def test_ca_6_5_dos_registros_simultaneos_con_el_mismo_email_dan_409_no_500(
    client: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
):
    """Si otro registro gana la carrera, la restricción única de la base responde 409."""
    assert _registrar(client).status_code == 201
    # Simula que la comprobación previa no ve la cuenta que otro proceso acaba de crear.
    comprobaciones: list[object] = []

    def no_ve_la_cuenta(*args: object, **kwargs: object) -> None:
        comprobaciones.append(args)

    monkeypatch.setattr(db, "scalar", no_ve_la_cuenta)

    repetido = _registrar(client, email="ANA@example.com")

    assert len(comprobaciones) == 1  # llegó hasta el INSERT: lo frenó la restricción única
    assert repetido.status_code == 409
    assert repetido.json() == {"detail": "Ya existe una cuenta con ese email."}
    monkeypatch.undo()
    assert _cantidad_usuarios(db) == 1


def test_ca_6_6_la_contrasena_se_guarda_como_hash_argon2(client: TestClient, db: Session):
    _registrar(client, password="una-clave-segura")

    usuario = db.scalars(select(Usuario).where(Usuario.email == "ana@example.com")).one()
    assert usuario.password_hash != "una-clave-segura"
    assert "una-clave-segura" not in usuario.password_hash
    assert usuario.password_hash.startswith("$argon2")
    assert verify_password("una-clave-segura", usuario.password_hash)
    assert not verify_password("otra-clave", usuario.password_hash)


def test_ca_6_6_dos_usuarios_con_la_misma_contrasena_tienen_hashes_distintos(
    client: TestClient, db: Session
):
    _registrar(client, email="a@example.com", password="misma-clave-123")
    _registrar(client, email="b@example.com", password="misma-clave-123")

    hashes = db.scalars(select(Usuario.password_hash)).all()
    assert len(hashes) == 2
    assert hashes[0] != hashes[1]


# ---------------------------------------------------------------------------
# CA-6.27 — El teléfono es obligatorio para los vendedores (RN-5)
# ---------------------------------------------------------------------------

MSG_422_TELEFONO_VENDEDOR = "telefono: es obligatorio para vendedores"


@pytest.mark.parametrize(
    "telefono",
    [SIN_CAMPO, None, "", "   ", " \t "],
    ids=["ausente", "null", "vacio", "espacios", "espacios_y_tabulacion"],
)
def test_ca_6_27_vendedor_sin_telefono_da_422_y_no_crea_usuario(
    client: TestClient, db: Session, telefono: object
):
    respuesta = _registrar(client, rol="vendedor", telefono=telefono)

    assert respuesta.status_code == 422
    assert respuesta.json() == {"detail": MSG_422_TELEFONO_VENDEDOR}
    assert _cantidad_usuarios(db) == 0


def test_ca_6_27_el_rechazo_no_deja_la_cuenta_creada_ni_el_email_ocupado(
    client: TestClient, db: Session
):
    """Sin teléfono no se crea nada: el mismo email se puede registrar después con teléfono."""
    rechazado = _registrar(client, rol="vendedor", telefono=None)
    assert rechazado.status_code == 422
    assert "access_token" not in rechazado.json()

    aceptado = _registrar(client, rol="vendedor", telefono="+507 6000-1111")

    assert aceptado.status_code == 201
    assert aceptado.json()["usuario"]["telefono"] == "+507 6000-1111"
    assert _cantidad_usuarios(db) == 1


def test_ca_6_27_el_mismo_registro_como_comprador_si_se_acepta(client: TestClient, db: Session):
    """El teléfono solo es obligatorio para el vendedor: con el rol comprador pasa."""
    assert _registrar(client, rol="vendedor", telefono=None).status_code == 422

    respuesta = _registrar(client, rol="comprador", telefono=None)

    assert respuesta.status_code == 201
    assert respuesta.json()["usuario"]["telefono"] is None
    assert _cantidad_usuarios(db) == 1


@pytest.mark.parametrize(
    ("cambio", "detalle"),
    [
        ({"password": "1234567"}, "password: debe tener al menos 8 caracteres"),
        ({"email": "sin-arroba"}, "email: no es un email válido"),
        ({"nombre": "A"}, "nombre: debe tener al menos 2 caracteres"),
    ],
    ids=["password_corta", "email_invalido", "nombre_corto"],
)
def test_ca_6_27_si_otro_campo_es_invalido_se_responde_el_error_de_ese_campo(
    client: TestClient, db: Session, cambio: dict[str, object], detalle: str
):
    """La comprobación del teléfono va después de validar cada campo (specs/api.md)."""
    respuesta = _registrar(client, rol="vendedor", telefono=None, **cambio)

    assert respuesta.status_code == 422
    assert respuesta.json() == {"detail": detalle}
    assert _cantidad_usuarios(db) == 0


def test_ca_6_27_un_telefono_con_formato_invalido_da_el_error_de_formato(
    client: TestClient, db: Session
):
    respuesta = _registrar(client, rol="vendedor", telefono="abc12345")

    assert respuesta.status_code == 422
    assert respuesta.json() == {"detail": "telefono: valor no válido"}
    assert _cantidad_usuarios(db) == 0


def test_ca_6_27_la_base_rechaza_un_vendedor_sin_telefono(db: Session):
    """Restricción `ck_usuarios_telefono_vendedor`: la regla también vale fuera de la API."""
    with pytest.raises(IntegrityError, match="ck_usuarios_telefono_vendedor"):
        with db.begin_nested():
            _crear_usuario(db, email="vendedor@example.com", rol="vendedor", telefono=None)

    assert _cantidad_usuarios(db) == 0


def test_ca_6_27_la_restriccion_de_la_base_solo_afecta_a_los_vendedores(db: Session):
    _crear_usuario(db, email="vendedor@example.com", rol="vendedor", telefono="+507 6000-1111")
    _crear_usuario(db, email="comprador@example.com", rol="comprador", telefono=None)
    _crear_usuario(db, email="admin@example.com", rol="admin", telefono=None)

    assert _cantidad_usuarios(db) == 3


def test_ca_6_27_no_se_puede_dejar_a_un_vendedor_existente_sin_telefono(db: Session):
    vendedor = _crear_usuario(db, rol="vendedor", telefono="+507 6000-1111")

    with pytest.raises(IntegrityError, match="ck_usuarios_telefono_vendedor"):
        with db.begin_nested():
            vendedor.telefono = None
            db.flush()


# ---------------------------------------------------------------------------
# CA-6.7 a CA-6.9 — Login
# ---------------------------------------------------------------------------


def test_ca_6_7_login_con_email_en_mayusculas_devuelve_auth_respuesta(
    client: TestClient, db: Session
):
    registrado = _registrar(client, email="ana@example.com").json()["usuario"]

    respuesta = _login(client, "ANA@EXAMPLE.COM", "una-clave-segura")

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert set(cuerpo) == {"access_token", "token_type", "usuario"}
    assert cuerpo["token_type"] == "bearer"
    assert cuerpo["access_token"]
    assert cuerpo["usuario"] == registrado


def test_ca_6_7_el_email_del_login_se_recorta(client: TestClient):
    _registrar(client)

    assert _login(client, "  Ana@Example.com  ", "una-clave-segura").status_code == 200


def test_ca_6_7_el_token_lleva_sub_y_vence_segun_jwt_expires_minutes(
    client: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
):
    ajustes = get_settings()
    monkeypatch.setattr(ajustes, "jwt_expires_minutes", 45)
    _registrar(client)
    usuario = db.scalars(select(Usuario)).one()

    antes = datetime.now(UTC)
    respuesta = _login(client, "ANA@example.com", "una-clave-segura")
    despues = datetime.now(UTC)

    assert respuesta.status_code == 200
    payload = jwt.decode(respuesta.json()["access_token"], ajustes.jwt_secret, algorithms=["HS256"])
    assert payload["sub"] == str(usuario.id)
    expira = datetime.fromtimestamp(payload["exp"], UTC)
    esperado = timedelta(minutes=45)
    tolerancia = timedelta(minutes=1)
    assert antes + esperado - tolerancia <= expira <= despues + esperado + tolerancia


def test_ca_6_7_el_token_usa_la_duracion_configurada_por_defecto(client: TestClient, db: Session):
    _registrar(client)
    login = _login(client, "ana@example.com", "una-clave-segura").json()

    payload = jwt.decode(login["access_token"], get_settings().jwt_secret, algorithms=["HS256"])
    duracion = datetime.fromtimestamp(payload["exp"], UTC) - datetime.now(UTC)
    esperada = timedelta(minutes=get_settings().jwt_expires_minutes)
    assert abs(duracion - esperada) <= timedelta(minutes=1)


def test_ca_6_8_credenciales_incorrectas_dan_el_mismo_401(client: TestClient, db: Session):
    _crear_usuario(db, email="luis@example.com")

    contrasena_mala = _login(client, "luis@example.com", "clave-incorrecta")
    email_inexistente = _login(client, "nadie@example.com", "clave-correcta")

    assert contrasena_mala.status_code == 401
    assert email_inexistente.status_code == 401
    assert contrasena_mala.json() == {"detail": MSG_401_CREDENCIALES}
    assert email_inexistente.json() == contrasena_mala.json()


def test_ca_6_8_con_un_email_inexistente_igual_se_verifica_una_contrasena(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
):
    """RN-6: el tiempo de respuesta no debe delatar si la cuenta existe."""
    llamadas: list[str] = []
    monkeypatch.setattr(
        "app.routers.auth.verify_password_de_relleno", lambda password: llamadas.append(password)
    )

    respuesta = _login(client, "nadie@example.com", "clave-cualquiera")

    assert respuesta.status_code == 401
    assert llamadas == ["clave-cualquiera"]


def test_ca_6_8_un_login_fallido_no_entrega_token(client: TestClient, db: Session):
    _crear_usuario(db)

    respuesta = _login(client, "luis@example.com", "clave-incorrecta")

    assert "access_token" not in respuesta.json()


@pytest.mark.parametrize(
    ("cuerpo", "detalle"),
    [
        ({"email": "luis@example.com"}, "password: es obligatorio"),
        ({"password": "clave-correcta"}, "email: es obligatorio"),
        ({}, "email: es obligatorio"),
    ],
    ids=["sin_password", "sin_email", "cuerpo_vacio"],
)
def test_ca_6_8_login_con_campos_faltantes_da_422(
    client: TestClient, cuerpo: dict[str, str], detalle: str
):
    respuesta = client.post("/api/auth/login", json=cuerpo)

    assert respuesta.status_code == 422
    assert respuesta.json() == {"detail": detalle}


def test_ca_6_9_usuario_inactivo_con_contrasena_correcta_da_403(client: TestClient, db: Session):
    _crear_usuario(db, activo=False)

    respuesta = _login(client, "luis@example.com", "clave-correcta")

    assert respuesta.status_code == 403
    assert respuesta.json() == {"detail": MSG_403_DESACTIVADA}


def test_ca_6_9_usuario_inactivo_con_contrasena_incorrecta_da_401(client: TestClient, db: Session):
    _crear_usuario(db, activo=False)

    respuesta = _login(client, "luis@example.com", "clave-incorrecta")

    assert respuesta.status_code == 401
    assert respuesta.json() == {"detail": MSG_401_CREDENCIALES}


# ---------------------------------------------------------------------------
# CA-6.10 a CA-6.12 — Sesión (GET /api/auth/me)
# ---------------------------------------------------------------------------


def test_ca_6_10_me_devuelve_el_usuario_dueno_del_token(client: TestClient):
    registrado = _registrar(client, rol="vendedor").json()
    _registrar(client, email="otra@example.com", nombre="Otra Persona")  # otro usuario en la base

    respuesta = client.get("/api/auth/me", headers=_auth(registrado["access_token"]))

    assert respuesta.status_code == 200
    assert respuesta.json() == registrado["usuario"]
    assert respuesta.json()["email"] == "ana@example.com"
    assert "password_hash" not in respuesta.json()
    assert "password" not in respuesta.json()


def test_ca_6_10_me_funciona_con_el_token_del_login(client: TestClient):
    registrado = _registrar(client).json()["usuario"]
    token = _login(client, "ana@example.com", "una-clave-segura").json()["access_token"]

    respuesta = client.get("/api/auth/me", headers=_auth(token))

    assert respuesta.status_code == 200
    assert respuesta.json() == registrado


def test_ca_6_11_me_sin_encabezado_authorization_da_401_no_autenticado(client: TestClient):
    respuesta = client.get("/api/auth/me")

    assert respuesta.status_code == 401
    assert respuesta.json() == {"detail": MSG_401_NO_AUTENTICADO}


@pytest.mark.parametrize(
    "caso",
    [
        "mal_firmado",
        "expirado",
        "no_es_jwt",
        "sin_exp",
        "sub_no_numerico",
        "usuario_inexistente",
        "alg_none",
    ],
)
def test_ca_6_11_me_con_token_que_no_sirve_da_401_sesion_invalida(
    client: TestClient, db: Session, caso: str
):
    usuario = _crear_usuario(db)
    tokens = {
        "mal_firmado": _token(usuario.id, secreto="otro-secreto-que-no-es-el-de-la-app-0123456789"),
        "expirado": _token(usuario.id, exp=1),
        "no_es_jwt": "esto-no-es-un-jwt",
        "sin_exp": jwt.encode({"sub": str(usuario.id)}, get_settings().jwt_secret, "HS256"),
        "sub_no_numerico": _token("abc"),
        "usuario_inexistente": _token(usuario.id + 100_000),
        "alg_none": jwt.encode({"sub": str(usuario.id), "exp": 9999999999}, None, algorithm="none"),
    }

    respuesta = client.get("/api/auth/me", headers=_auth(tokens[caso]))

    assert respuesta.status_code == 401
    assert respuesta.json() == {"detail": MSG_401_SESION}


def test_ca_6_12_el_token_de_un_usuario_desactivado_deja_de_servir(client: TestClient, db: Session):
    token = _registrar(client).json()["access_token"]
    assert client.get("/api/auth/me", headers=_auth(token)).status_code == 200

    db.scalars(select(Usuario)).one().activo = False
    db.flush()

    respuesta = client.get("/api/auth/me", headers=_auth(token))
    assert respuesta.status_code == 401
    assert respuesta.json() == {"detail": MSG_401_SESION}


def test_ca_6_12_un_usuario_desactivado_tampoco_puede_volver_a_iniciar_sesion(
    client: TestClient, db: Session
):
    _registrar(client)
    db.scalars(select(Usuario)).one().activo = False
    db.flush()

    respuesta = _login(client, "ana@example.com", "una-clave-segura")

    assert respuesta.status_code == 403
    assert respuesta.json() == {"detail": MSG_403_DESACTIVADA}


# ---------------------------------------------------------------------------
# CA-6.13 y CA-6.14 — Pruebas unitarias
# ---------------------------------------------------------------------------


def test_ca_6_13_require_roles_lanza_403_con_otro_rol():
    dependencia = require_roles("vendedor")

    with pytest.raises(HTTPException) as error:
        dependencia(Usuario(rol="comprador"))

    assert error.value.status_code == 403
    assert error.value.detail == MSG_403_PERMISO


def test_ca_6_13_require_roles_deja_pasar_con_el_rol_correcto():
    vendedor = Usuario(rol="vendedor")

    assert require_roles("vendedor")(vendedor) is vendedor


def test_ca_6_13_require_roles_con_varios_roles_acepta_cualquiera_de_ellos():
    dependencia = require_roles("vendedor", "admin")

    for rol in ("vendedor", "admin"):
        usuario = Usuario(rol=rol)
        assert dependencia(usuario) is usuario
    with pytest.raises(HTTPException) as error:
        dependencia(Usuario(rol="comprador"))
    assert error.value.status_code == 403


@pytest.mark.parametrize(
    ("rol_exigido", "rol_usuario"),
    [
        ("admin", "vendedor"),
        ("admin", "comprador"),
        ("vendedor", "admin"),
        ("vendedor", "comprador"),
    ],
)
def test_ca_6_13_ningun_rol_pasa_por_otro(rol_exigido: str, rol_usuario: str):
    with pytest.raises(HTTPException) as error:
        require_roles(rol_exigido)(Usuario(rol=rol_usuario))

    assert error.value.status_code == 403
    assert error.value.detail == MSG_403_PERMISO


def test_ca_6_13_en_una_ruta_primero_se_comprueba_el_token_y_despues_el_rol(
    client: TestClient, db: Session
):
    """Sin token da 401; con token de otro rol, 403; con el rol correcto, 200."""
    mini = FastAPI()

    solo_vendedor = Annotated[Usuario, Depends(require_roles("vendedor"))]

    @mini.get("/solo-vendedores")
    def solo_vendedores(usuario: solo_vendedor) -> dict[str, int]:
        return {"id": usuario.id}

    mini.dependency_overrides[get_db] = lambda: db
    comprador = _registrar(client, email="comprador@example.com", rol="comprador").json()
    vendedor = _registrar(client, email="vendedor@example.com", rol="vendedor").json()

    with TestClient(mini) as http:
        sin_token = http.get("/solo-vendedores")
        assert (sin_token.status_code, sin_token.json()) == (
            401,
            {"detail": MSG_401_NO_AUTENTICADO},
        )

        mal_token = http.get("/solo-vendedores", headers=_auth("basura"))
        assert (mal_token.status_code, mal_token.json()) == (401, {"detail": MSG_401_SESION})

        otro_rol = http.get("/solo-vendedores", headers=_auth(comprador["access_token"]))
        assert (otro_rol.status_code, otro_rol.json()) == (403, {"detail": MSG_403_PERMISO})

        permitido = http.get("/solo-vendedores", headers=_auth(vendedor["access_token"]))
        assert permitido.status_code == 200
        assert permitido.json() == {"id": vendedor["usuario"]["id"]}

        # RN-8: vale el rol de la base de datos, no el que tenía al emitirse el token.
        db.scalars(
            select(Usuario).where(Usuario.email == "comprador@example.com")
        ).one().rol = "vendedor"
        db.flush()
        ascendido = http.get("/solo-vendedores", headers=_auth(comprador["access_token"]))
        assert ascendido.status_code == 200


def test_ca_6_14_settings_con_jwt_secret_vacio_falla_nombrando_la_variable(
    monkeypatch: pytest.MonkeyPatch,
):
    monkeypatch.setenv("JWT_SECRET", "")

    with pytest.raises(ValidationError, match="JWT_SECRET"):
        Settings(_env_file=None)


@pytest.mark.parametrize("valor", ["   ", "\t\n"], ids=["espacios", "tabulaciones"])
def test_ca_6_14_un_jwt_secret_de_solo_espacios_tambien_falla(
    monkeypatch: pytest.MonkeyPatch, valor: str
):
    monkeypatch.setenv("JWT_SECRET", valor)

    with pytest.raises(ValidationError, match="JWT_SECRET"):
        Settings(_env_file=None)


def test_ca_6_14_settings_sin_la_variable_jwt_secret_falla(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.delenv("JWT_SECRET", raising=False)

    with pytest.raises(ValidationError, match="JWT_SECRET"):
        Settings(_env_file=None)


def test_ca_6_14_con_jwt_secret_definido_las_settings_cargan(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("JWT_SECRET", "un-secreto-valido")

    assert Settings(_env_file=None).jwt_secret == "un-secreto-valido"


def test_ca_6_14_un_jwt_secret_vacio_en_el_archivo_env_tambien_falla(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
):
    """RN-92: `JWT_SECRET=` en un `.env` impide arrancar (se usa un `.env` propio, no el real)."""
    env = tmp_path / ".env"
    env.write_text("JWT_SECRET=\nLLM_PROVIDER=fake\n", encoding="utf-8")
    monkeypatch.delenv("JWT_SECRET", raising=False)

    with pytest.raises(ValidationError, match="JWT_SECRET"):
        Settings(_env_file=env)


def test_rn_92_una_variable_opcional_vacia_toma_su_valor_por_defecto(
    monkeypatch: pytest.MonkeyPatch,
):
    """`JWT_EXPIRES_MINUTES=` vale 480 y `FRONTEND_URL=` su valor por defecto (RN-7, RN-92)."""
    monkeypatch.setenv("JWT_SECRET", "un-secreto-valido")
    monkeypatch.setenv("JWT_EXPIRES_MINUTES", "")
    monkeypatch.setenv("FRONTEND_URL", "")

    ajustes = Settings(_env_file=None)

    assert ajustes.jwt_expires_minutes == 480
    assert ajustes.frontend_url == "http://localhost:5173"


def test_ca_6_14_el_error_de_settings_no_filtra_otros_secretos(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("JWT_SECRET", "")
    monkeypatch.setenv("GEMINI_API_KEY", "clave-de-api-que-no-debe-aparecer")

    with pytest.raises(ValidationError) as error:
        Settings(_env_file=None)

    assert "clave-de-api-que-no-debe-aparecer" not in str(error.value)


def test_ca_6_14_la_aplicacion_no_arranca_sin_jwt_secret():
    """Importar la app en un proceso nuevo sin JWT_SECRET falla nombrando la variable."""
    entorno = {"JWT_SECRET": "", "LLM_PROVIDER": "fake"}
    # Una variable vacía cuenta como ausente (RN-92): sin esto el proceso leería el JWT_SECRET
    # del .env real del repositorio. Se desactiva el .env para que solo cuente el entorno.
    codigo = (
        "from app.config import Settings; Settings.model_config['env_file'] = None; import app.main"
    )
    resultado = subprocess.run(
        [sys.executable, "-c", codigo],
        cwd=BACKEND,
        env={**os.environ, **entorno},
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=60,
    )

    assert resultado.returncode != 0
    assert "JWT_SECRET" in resultado.stderr
