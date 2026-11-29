"""Pruebas mínimas del backend de #6. Las pruebas de los criterios de aceptación las escribe QA."""

import jwt
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.core.deps import require_roles
from app.core.errors import mensaje_de_validacion
from app.core.security import hash_password
from app.models.usuario import Usuario

REGISTRO = {
    "nombre": "Ana Castillo",
    "email": "  Ana.Castillo@Example.com ",
    "password": "una-clave-segura",
    "telefono": "+507 6000-1111",
    "rol": "vendedor",
}


def _crear_usuario(db: Session, email: str = "luis@example.com", **campos: object) -> Usuario:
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


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_registro_login_y_me(client: TestClient, db: Session) -> None:
    respuesta = client.post("/api/auth/registro", json=REGISTRO)

    assert respuesta.status_code == 201
    cuerpo = respuesta.json()
    assert cuerpo["token_type"] == "bearer"
    assert cuerpo["usuario"]["email"] == "ana.castillo@example.com"
    assert cuerpo["usuario"]["rol"] == "vendedor"
    assert cuerpo["usuario"]["activo"] is True
    assert cuerpo["usuario"]["creado_en"].endswith("Z")
    assert "password" not in cuerpo["usuario"]
    assert "password_hash" not in cuerpo["usuario"]

    guardado = db.scalars(select(Usuario).where(Usuario.email == "ana.castillo@example.com")).one()
    assert guardado.password_hash.startswith("$argon2")

    login = client.post(
        "/api/auth/login",
        json={"email": "ANA.CASTILLO@example.com", "password": "una-clave-segura"},
    )
    assert login.status_code == 200
    payload = jwt.decode(
        login.json()["access_token"], get_settings().jwt_secret, algorithms=["HS256"]
    )
    assert payload["sub"] == str(guardado.id)

    me = client.get("/api/auth/me", headers=_auth(login.json()["access_token"]))
    assert me.status_code == 200
    assert me.json()["id"] == guardado.id


def test_registro_duplicado_y_telefono_vacio(client: TestClient, db: Session) -> None:
    primero = client.post("/api/auth/registro", json={**REGISTRO, "telefono": ""})
    assert primero.status_code == 201
    assert primero.json()["usuario"]["telefono"] is None

    repetido = client.post(
        "/api/auth/registro", json={**REGISTRO, "email": "ANA.castillo@example.com"}
    )
    assert repetido.status_code == 409
    assert repetido.json() == {"detail": "Ya existe una cuenta con ese email."}


@pytest.mark.parametrize(
    ("cambio", "detalle"),
    [
        ({"rol": "admin"}, "rol: valor no permitido"),
        ({"password": "1234567"}, "password: debe tener al menos 8 caracteres"),
        ({"email": "sin-arroba"}, "email: no es un email válido"),
        ({"email": "a" * 250 + "@example.com"}, "email: debe tener como máximo 255 caracteres"),
        ({"nombre": "   "}, "nombre: debe tener al menos 2 caracteres"),
        ({"telefono": "abc12345"}, "telefono: valor no válido"),
        ({"telefono": "123"}, "telefono: debe tener al menos 7 caracteres"),
    ],
)
def test_registro_invalido_da_422_en_espanol(
    client: TestClient, db: Session, cambio: dict[str, object], detalle: str
) -> None:
    respuesta = client.post("/api/auth/registro", json={**REGISTRO, **cambio})

    assert respuesta.status_code == 422
    assert respuesta.json() == {"detail": detalle}
    assert db.scalars(select(Usuario)).all() == []


def test_registro_sin_campo_y_json_invalido(client: TestClient) -> None:
    sin_email = {k: v for k, v in REGISTRO.items() if k != "email"}
    assert client.post("/api/auth/registro", json=sin_email).json() == {
        "detail": "email: es obligatorio"
    }

    roto = client.post(
        "/api/auth/registro", content="{no es json", headers={"Content-Type": "application/json"}
    )
    assert roto.status_code == 422
    assert roto.json() == {"detail": "El cuerpo de la petición no es un JSON válido."}


def test_login_credenciales_y_cuenta_desactivada(client: TestClient, db: Session) -> None:
    _crear_usuario(db, activo=False)
    mensaje_401 = {"detail": "Email o contraseña incorrectos."}

    mala = client.post("/api/auth/login", json={"email": "luis@example.com", "password": "mala"})
    assert (mala.status_code, mala.json()) == (401, mensaje_401)

    inexistente = client.post("/api/auth/login", json={"email": "no@example.com", "password": "x"})
    assert (inexistente.status_code, inexistente.json()) == (401, mensaje_401)

    inactivo = client.post(
        "/api/auth/login", json={"email": "luis@example.com", "password": "clave-correcta"}
    )
    assert inactivo.status_code == 403
    assert inactivo.json() == {"detail": "Tu cuenta está desactivada. Contacta al administrador."}

    sin_password = client.post("/api/auth/login", json={"email": "luis@example.com"})
    assert sin_password.status_code == 422
    assert sin_password.json() == {"detail": "password: es obligatorio"}


def test_me_rechaza_tokens_que_no_sirven(client: TestClient, db: Session) -> None:
    usuario = _crear_usuario(db)
    secreto = get_settings().jwt_secret
    vencido = jwt.encode({"sub": str(usuario.id), "exp": 1}, secreto, algorithm="HS256")
    ajeno = jwt.encode(
        {"sub": str(usuario.id), "exp": 9999999999},
        "otro-secreto-que-no-es-el-de-la-app-0123456789",
        "HS256",
    )

    sin_token = client.get("/api/auth/me")
    assert (sin_token.status_code, sin_token.json()) == (401, {"detail": "No autenticado."})

    for token in (vencido, ajeno, "esto-no-es-un-jwt"):
        respuesta = client.get("/api/auth/me", headers=_auth(token))
        assert respuesta.status_code == 401
        assert respuesta.json() == {"detail": "Sesión inválida o expirada."}


def test_me_con_usuario_desactivado_da_401(client: TestClient, db: Session) -> None:
    client.post("/api/auth/registro", json=REGISTRO)
    token = client.post(
        "/api/auth/login",
        json={"email": REGISTRO["email"], "password": REGISTRO["password"]},
    ).json()["access_token"]
    assert client.get("/api/auth/me", headers=_auth(token)).status_code == 200

    db.scalars(select(Usuario)).one().activo = False
    db.flush()

    respuesta = client.get("/api/auth/me", headers=_auth(token))
    assert respuesta.status_code == 401
    assert respuesta.json() == {"detail": "Sesión inválida o expirada."}


def test_require_roles_deja_pasar_solo_los_roles_indicados() -> None:
    vendedor = Usuario(rol="vendedor")
    comprador = Usuario(rol="comprador")
    dependencia = require_roles("vendedor", "admin")

    assert dependencia(vendedor) is vendedor
    with pytest.raises(HTTPException) as error:
        dependencia(comprador)
    assert error.value.status_code == 403
    assert error.value.detail == "No tienes permiso para realizar esta acción."


def test_settings_sin_jwt_secret_falla_nombrando_la_variable(monkeypatch) -> None:
    monkeypatch.setenv("JWT_SECRET", "")

    with pytest.raises(ValidationError, match="JWT_SECRET"):
        Settings(_env_file=None)


def test_mensajes_de_validacion_de_la_tabla() -> None:
    def error(tipo: str, loc: tuple, **ctx: object) -> dict:
        return {"type": tipo, "loc": loc, "msg": "", "ctx": ctx}

    assert (
        mensaje_de_validacion([error("too_long", ("body", "caracteristicas"), max_length=20)])
        == "caracteristicas: debe tener como máximo 20 elementos"
    )
    assert (
        mensaje_de_validacion([error("int_parsing", ("body", "caracteristicas", 3))])
        == "caracteristicas: debe ser un número entero"
    )
    assert (
        mensaje_de_validacion([error("greater_than_equal", ("body", "precio"), ge=100)])
        == "precio: debe ser mayor o igual a 100"
    )
    assert (
        mensaje_de_validacion([error("less_than_equal", ("query", "page_size"), le=50)])
        == "page_size: debe ser menor o igual a 50"
    )
    assert mensaje_de_validacion([error("bool_type", ("body", "activo"))]) == (
        "activo: debe ser verdadero o falso"
    )
    assert mensaje_de_validacion([error("string_type", ("body", "color"))]) == (
        "color: valor no válido"
    )
    propio = {
        "type": "value_error",
        "loc": ("body",),
        "msg": "Value error, kilometraje: un vehículo nuevo debe tener como máximo 500 km",
        "ctx": {},
    }
    assert mensaje_de_validacion([propio]) == (
        "kilometraje: un vehículo nuevo debe tener como máximo 500 km"
    )
    por_campo = {
        "type": "value_error",
        "loc": ("body", "anio"),
        "msg": "Value error, debe estar entre 1980 y 2027",
        "ctx": {},
    }
    assert mensaje_de_validacion([por_campo]) == "anio: debe estar entre 1980 y 2027"
