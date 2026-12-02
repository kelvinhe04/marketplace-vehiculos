"""Pruebas de #13 — Datos semilla: CA-13.1, CA-13.3, CA-13.4 y CA-13.7 de
`specs/acceptance-criteria.md`.
"""

from collections import Counter
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.anuncio import Anuncio, Foto
from app.models.usuario import Usuario
from app.scripts import seed
from app.seed.datos import ANUNCIOS
from app.services.almacenamiento import AlmacenamientoLocal

CLAVE = "clave-demo-1234"
CLAVE_ADMIN = "clave-admin-5678"


def _cargar(db: Session, tmp_path: Path) -> seed.Resumen:
    return seed.ejecutar(db, CLAVE, CLAVE_ADMIN, AlmacenamientoLocal(raiz=tmp_path))


def _con_interior() -> int:
    """Anuncios semilla cuyo modelo tiene foto de interior en `seed/fotos/`."""
    return sum(seed._foto_real(a["marca"], a["modelo"], "-interior") is not None for a in ANUNCIOS)


def _contar(db: Session, modelo: type) -> int:
    return db.scalar(select(func.count()).select_from(modelo)) or 0


def test_ca_13_1_crea_5_usuarios_y_30_anuncios_y_es_idempotente(
    db: Session, tmp_path: Path
) -> None:
    _cargar(db, tmp_path)

    roles = dict(db.execute(select(Usuario.email, Usuario.rol)).all())
    assert roles == {
        "admin@example.com": "admin",
        "vendedor1@example.com": "vendedor",
        "vendedor2@example.com": "vendedor",
        "vendedor3@example.com": "vendedor",
        "comprador@example.com": "comprador",
    }
    estados = Counter(db.scalars(select(Anuncio.estado)))
    assert estados == {"aprobado": 24, "pendiente": 3, "rechazado": 1, "pausado": 1, "retirado": 1}

    # CA-13.2: una segunda ejecución no cambia nada y no vuelve a subir ilustraciones.
    fotos = _contar(db, Foto)
    archivos = sorted(tmp_path.rglob("*.svg"))
    segunda = _cargar(db, tmp_path)
    assert (segunda.usuarios_creados, segunda.anuncios_creados, segunda.fotos_subidas) == (0, 0, 0)
    assert _contar(db, Usuario) == 5
    assert _contar(db, Anuncio) == 30
    assert _contar(db, Foto) == fotos == 30 + _con_interior()
    assert sorted(tmp_path.rglob("*.svg")) == archivos


def test_los_anuncios_con_foto_real_la_usan_y_el_resto_usa_la_ilustracion(
    db: Session, tmp_path: Path
) -> None:
    _cargar(db, tmp_path)

    urls = db.scalars(select(Foto.url).where(Foto.orden == 0)).all()
    assert sum(url.endswith(".jpg") for url in urls) == 24
    assert all(url.endswith((".jpg", ".svg")) for url in urls)
    assert all(ruta.stat().st_size > 0 for ruta in tmp_path.rglob("*.jpg"))


def test_los_anuncios_con_foto_de_interior_la_tienen_con_orden_1(
    db: Session, tmp_path: Path
) -> None:
    _cargar(db, tmp_path)

    anuncios = db.scalars(select(Anuncio)).all()
    con_interior = [a for a in anuncios if len(a.fotos) == 2]
    assert len(con_interior) == _con_interior() >= 20
    for anuncio in con_interior:
        assert [f.orden for f in anuncio.fotos] == [0, 1]
        assert anuncio.fotos[0].url != anuncio.fotos[1].url
        assert all(f.public_id is None and f.url.endswith(".jpg") for f in anuncio.fotos)
    assert all(len(a.fotos) == 1 for a in anuncios if a not in con_interior)


def test_la_semilla_agrega_la_foto_de_interior_a_los_anuncios_ya_sembrados(
    db: Session, tmp_path: Path
) -> None:
    _cargar(db, tmp_path)
    total = _contar(db, Foto)
    db.execute(Foto.__table__.delete().where(Foto.orden == 1))
    db.expire_all()
    assert _contar(db, Foto) == 30

    resumen = _cargar(db, tmp_path)

    assert resumen.anuncios_creados == 0
    assert _contar(db, Foto) == total
    assert _cargar(db, tmp_path).fotos_subidas == 0
    assert _contar(db, Foto) == total


def test_las_caracteristicas_de_los_aprobados_son_6_a_8_y_validas() -> None:
    aprobados = [a for a in ANUNCIOS if a["estado"] == "aprobado"]
    assert len(aprobados) == 24
    for datos in aprobados:
        caracteristicas = datos["caracteristicas"]
        assert 6 <= len(caracteristicas) <= 8, datos["modelo"]
        assert len(set(caracteristicas)) == len(caracteristicas)
        assert all(1 <= len(c) <= 50 for c in caracteristicas)


@pytest.mark.parametrize(
    ("password", "admin", "nombradas"),
    [
        ("", CLAVE_ADMIN, ["SEED_PASSWORD"]),
        (CLAVE, "", ["SEED_ADMIN_PASSWORD"]),
        ("1234567", CLAVE_ADMIN, ["SEED_PASSWORD"]),
        (CLAVE, "1234567", ["SEED_ADMIN_PASSWORD"]),
        (CLAVE, CLAVE, ["SEED_PASSWORD", "SEED_ADMIN_PASSWORD"]),
    ],
)
def test_ca_13_3_contrasenas_invalidas_terminan_con_error_y_no_crean_nada(
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    password: str,
    admin: str,
    nombradas: list[str],
) -> None:
    monkeypatch.setattr(
        seed,
        "get_settings",
        lambda: SimpleNamespace(seed_password=password, seed_admin_password=admin),
    )

    def sin_base_de_datos() -> None:
        raise AssertionError("no debe abrir la base de datos con contraseñas inválidas")

    monkeypatch.setattr(seed, "SessionLocal", sin_base_de_datos)

    assert seed.main() == 1
    error = capsys.readouterr().err
    for nombre in nombradas:
        assert nombre in error


def test_ca_13_4_login_de_las_cuentas_semilla(
    client: TestClient, db: Session, tmp_path: Path
) -> None:
    _cargar(db, tmp_path)

    def login(email: str, password: str):
        return client.post("/api/auth/login", json={"email": email, "password": password})

    for email, rol in (
        ("vendedor1@example.com", "vendedor"),
        ("vendedor2@example.com", "vendedor"),
        ("vendedor3@example.com", "vendedor"),
        ("comprador@example.com", "comprador"),
    ):
        respuesta = login(email, CLAVE)
        assert respuesta.status_code == 200
        assert respuesta.json()["usuario"]["rol"] == rol

    respuesta = login("admin@example.com", CLAVE_ADMIN)
    assert respuesta.status_code == 200
    assert respuesta.json()["usuario"]["rol"] == "admin"
    assert login("admin@example.com", CLAVE).status_code == 401


def test_ca_13_7_consulta_de_la_demo_devuelve_al_menos_dos(
    client: TestClient, db: Session, tmp_path: Path
) -> None:
    _cargar(db, tmp_path)

    respuesta = client.get(
        "/api/anuncios",
        params={
            "tipo_carroceria": "suv",
            "transmision": "automatica",
            "km_max": 80000,
            "precio_max": 18000,
        },
    )

    assert respuesta.status_code == 200
    assert respuesta.json()["total"] >= 2
