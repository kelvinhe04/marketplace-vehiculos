"""Pruebas mínimas del backend de #7 (anuncios del vendedor y fotos).

Comprueban el código nuevo; las pruebas de los criterios CA-7.x las escribe `qa-tester`.
"""

from collections.abc import Iterator
from datetime import UTC, datetime
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.security import create_access_token, hash_password
from app.main import app
from app.models.anuncio import Anuncio, Foto
from app.models.usuario import Usuario
from app.services.almacenamiento import (
    UPLOADS_DIR,
    AlmacenamientoCloudinary,
    AlmacenamientoLocal,
    crear_almacenamiento,
)
from app.services.imagenes import TAMANO_MAXIMO_BYTES, Imagen, detectar_formato

SIN_PERMISO = "No tienes permiso para realizar esta acción."
NO_ENCONTRADO = "Anuncio no encontrado."

JPG = b"\xff\xd8\xff\xe0" + b"\x00" * 32
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
WEBP = b"RIFF\x24\x00\x00\x00WEBPVP8 " + b"\x00" * 32

ANUNCIO = {
    "marca": "  Hyundai ",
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
}


def _usuario(db: Session, email: str, rol: str = "vendedor", activo: bool = True) -> Usuario:
    usuario = Usuario(
        nombre="Usuario de prueba",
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


def _poner_estado(db: Session, anuncio_id: int, estado: str) -> None:
    """Deja el anuncio en un estado respetando `ck_anuncios_aprobado_en` y `ck_anuncios_motivo`."""
    anuncio = db.get(Anuncio, anuncio_id)
    anuncio.estado = estado
    anuncio.aprobado_en = (
        datetime.now(UTC) if estado in ("aprobado", "pausado", "retirado") else None
    )
    anuncio.motivo_rechazo = "Las fotos no corresponden." if estado == "rechazado" else None
    db.commit()


@pytest.fixture
def vendedor(db: Session) -> Usuario:
    return _usuario(db, "vendedor@example.com")


@pytest.fixture
def otro_vendedor(db: Session) -> Usuario:
    return _usuario(db, "otro@example.com")


@pytest.fixture
def almacenamiento_tmp(tmp_path: Path) -> Iterator[AlmacenamientoLocal]:
    """Guarda las fotos en una carpeta temporal en lugar de `backend/uploads/`."""
    almacenamiento = AlmacenamientoLocal(tmp_path)
    app.dependency_overrides[crear_almacenamiento] = lambda: almacenamiento
    yield almacenamiento
    app.dependency_overrides.pop(crear_almacenamiento, None)


def _publicar(client: TestClient, usuario: Usuario, **cambios: object) -> dict:
    respuesta = client.post(
        "/api/anuncios", json={**ANUNCIO, **cambios}, headers=_cabeceras(usuario)
    )
    assert respuesta.status_code == 201, respuesta.text
    return respuesta.json()


def _subir(client: TestClient, usuario: Usuario, anuncio_id: int, *archivos: bytes):
    return client.post(
        f"/api/anuncios/{anuncio_id}/fotos",
        files=[
            ("archivos", (f"foto{i}.bin", contenido, "image/jpeg"))
            for i, contenido in enumerate(archivos)
        ],
        headers=_cabeceras(usuario),
    )


# --- Publicar y validar ---


def test_publicar_deja_el_anuncio_pendiente_e_ignora_campos_ajenos(
    client: TestClient, vendedor: Usuario, otro_vendedor: Usuario
) -> None:
    anuncio = _publicar(client, vendedor, estado="aprobado", vendedor_id=otro_vendedor.id)

    assert anuncio["estado"] == "pendiente"
    assert anuncio["vendedor"] == {
        "id": vendedor.id,
        "nombre": "Usuario de prueba",
        "telefono": "+507 6000-1111",
        "email": "vendedor@example.com",
    }
    assert anuncio["marca"] == "Hyundai"
    assert anuncio["fotos"] == []
    assert anuncio["motivo_rechazo"] is None
    assert anuncio["aprobado_en"] is None
    assert anuncio["creado_en"].endswith("Z")


def test_publicar_exige_sesion_y_rol_vendedor(client: TestClient, db: Session) -> None:
    comprador = _usuario(db, "comprador@example.com", rol="comprador")
    admin = _usuario(db, "admin@example.com", rol="admin")

    assert client.post("/api/anuncios", json=ANUNCIO).json() == {"detail": "No autenticado."}
    for usuario in (comprador, admin):
        respuesta = client.post("/api/anuncios", json=ANUNCIO, headers=_cabeceras(usuario))
        assert respuesta.status_code == 403
        assert respuesta.json() == {"detail": SIN_PERMISO}


@pytest.mark.parametrize(
    ("cambios", "mensaje"),
    [
        ({"anio": 1979}, f"anio: debe estar entre 1980 y {datetime.now(UTC).year + 1}"),
        (
            {"anio": datetime.now(UTC).year + 2},
            f"anio: debe estar entre 1980 y {datetime.now(UTC).year + 1}",
        ),
        (
            {"condicion": "nuevo", "kilometraje": 501},
            "kilometraje: un vehículo nuevo debe tener como máximo 500 km",
        ),
        ({"precio": 99}, "precio: debe ser mayor o igual a 100"),
        ({"precio": "caro"}, "precio: debe ser un número entero"),
        ({"marca": "   "}, "marca: debe tener al menos 1 caracteres"),
        ({"caracteristicas": ["x"] * 21}, "caracteristicas: debe tener como máximo 20 elementos"),
        ({"caracteristicas": ["x" * 51]}, "caracteristicas: debe tener como máximo 50 caracteres"),
        ({"tipo_carroceria": "avion"}, "tipo_carroceria: valor no permitido"),
    ],
)
def test_publicar_rechaza_datos_invalidos(
    client: TestClient, db: Session, vendedor: Usuario, cambios: dict, mensaje: str
) -> None:
    respuesta = client.post(
        "/api/anuncios", json={**ANUNCIO, **cambios}, headers=_cabeceras(vendedor)
    )

    assert respuesta.status_code == 422
    assert respuesta.json() == {"detail": mensaje}
    assert db.scalar(select(func.count()).select_from(Anuncio)) == 0


def test_publicar_acepta_los_limites(client: TestClient, vendedor: Usuario) -> None:
    anio_max = datetime.now(UTC).year + 1
    for cambios in (
        {"anio": 1980},
        {"anio": anio_max},
        {"condicion": "nuevo", "kilometraje": 500},
        {"caracteristicas": ["x" * 50] * 20, "descripcion": "d" * 2000},
    ):
        assert (
            client.post(
                "/api/anuncios", json={**ANUNCIO, **cambios}, headers=_cabeceras(vendedor)
            ).status_code
            == 201
        )


# --- Editar, pausar y reanudar ---


@pytest.mark.parametrize("estado", ["aprobado", "pausado", "rechazado", "pendiente"])
def test_editar_deja_el_anuncio_pendiente(
    client: TestClient, db: Session, vendedor: Usuario, estado: str
) -> None:
    anuncio = _publicar(client, vendedor)
    _poner_estado(db, anuncio["id"], estado)

    respuesta = client.put(
        f"/api/anuncios/{anuncio['id']}",
        json={**ANUNCIO, "precio": 15000},
        headers=_cabeceras(vendedor),
    )

    assert respuesta.status_code == 200
    editado = respuesta.json()
    assert editado["precio"] == 15000
    assert editado["estado"] == "pendiente"
    assert editado["motivo_rechazo"] is None
    assert editado["aprobado_en"] is None
    assert editado["actualizado_en"] > anuncio["actualizado_en"]
    assert editado["creado_en"] == anuncio["creado_en"]


def test_editar_un_anuncio_retirado_da_400(
    client: TestClient, db: Session, vendedor: Usuario
) -> None:
    anuncio = _publicar(client, vendedor)
    _poner_estado(db, anuncio["id"], "retirado")

    respuesta = client.put(
        f"/api/anuncios/{anuncio['id']}", json=ANUNCIO, headers=_cabeceras(vendedor)
    )

    assert respuesta.status_code == 400
    assert respuesta.json() == {"detail": "No se puede editar un anuncio retirado."}


def test_pausar_y_reanudar_conservan_aprobado_en(
    client: TestClient, db: Session, vendedor: Usuario
) -> None:
    anuncio = _publicar(client, vendedor)
    _poner_estado(db, anuncio["id"], "aprobado")
    ruta = f"/api/anuncios/{anuncio['id']}"

    pausado = client.post(f"{ruta}/pausar", headers=_cabeceras(vendedor))
    assert pausado.status_code == 200
    assert pausado.json()["estado"] == "pausado"
    aprobado_en = pausado.json()["aprobado_en"]
    assert aprobado_en is not None

    reanudado = client.post(f"{ruta}/reanudar", headers=_cabeceras(vendedor))
    assert reanudado.status_code == 200
    assert reanudado.json()["estado"] == "aprobado"
    assert reanudado.json()["aprobado_en"] == aprobado_en


def test_pausar_y_reanudar_validan_el_estado(
    client: TestClient, db: Session, vendedor: Usuario
) -> None:
    anuncio = _publicar(client, vendedor)  # pendiente
    ruta = f"/api/anuncios/{anuncio['id']}"

    pausar = client.post(f"{ruta}/pausar", headers=_cabeceras(vendedor))
    reanudar = client.post(f"{ruta}/reanudar", headers=_cabeceras(vendedor))

    assert (pausar.status_code, pausar.json()) == (
        400,
        {"detail": "Solo se puede pausar un anuncio aprobado."},
    )
    assert (reanudar.status_code, reanudar.json()) == (
        400,
        {"detail": "Solo se puede reanudar un anuncio pausado."},
    )


# --- Permisos sobre anuncios de otro vendedor (RN-26) ---


def test_otro_vendedor_recibe_403_si_es_publico_y_404_si_no(
    client: TestClient, db: Session, vendedor: Usuario, otro_vendedor: Usuario
) -> None:
    anuncio = _publicar(client, vendedor)
    ruta = f"/api/anuncios/{anuncio['id']}"
    ajeno = _cabeceras(otro_vendedor)

    # pendiente: no es público, no se revela que existe
    assert client.put(ruta, json=ANUNCIO, headers=ajeno).json() == {"detail": NO_ENCONTRADO}
    assert client.delete(ruta, headers=ajeno).status_code == 404

    _poner_estado(db, anuncio["id"], "aprobado")  # público
    for respuesta in (
        client.put(ruta, json=ANUNCIO, headers=ajeno),
        client.post(f"{ruta}/pausar", headers=ajeno),
        client.post(f"{ruta}/reanudar", headers=ajeno),
        client.delete(ruta, headers=ajeno),
        _subir(client, otro_vendedor, anuncio["id"], JPG),
        client.delete(f"{ruta}/fotos/1", headers=ajeno),
    ):
        assert respuesta.status_code == 403
        assert respuesta.json() == {"detail": SIN_PERMISO}

    # Si su vendedor está inactivo, el anuncio aprobado deja de ser público: 404.
    vendedor.activo = False
    db.commit()
    assert client.put(ruta, json=ANUNCIO, headers=ajeno).status_code == 404
    assert db.get(Anuncio, anuncio["id"]).estado == "aprobado"


def test_id_inexistente_o_invalido(client: TestClient, db: Session, vendedor: Usuario) -> None:
    cabeceras = _cabeceras(vendedor)

    assert client.put("/api/anuncios/999999", json=ANUNCIO, headers=cabeceras).json() == {
        "detail": NO_ENCONTRADO
    }
    assert client.delete("/api/anuncios/99999999999", headers=cabeceras).status_code == 404
    assert client.delete("/api/anuncios/0", headers=cabeceras).status_code == 404
    assert client.delete("/api/anuncios/abc", headers=cabeceras).json() == {
        "detail": "id: debe ser un número entero"
    }
    admin = _usuario(db, "admin@example.com", rol="admin")
    assert (
        client.put("/api/anuncios/999999", json=ANUNCIO, headers=_cabeceras(admin)).status_code
        == 403
    )


# --- Fotos ---


def test_subir_fotos_las_agrega_al_final_con_nombre_nuevo(
    client: TestClient, vendedor: Usuario, almacenamiento_tmp: AlmacenamientoLocal
) -> None:
    anuncio = _publicar(client, vendedor)

    primera = _subir(client, vendedor, anuncio["id"], JPG, PNG)
    segunda = _subir(client, vendedor, anuncio["id"], WEBP)

    assert primera.status_code == 201
    assert [f["orden"] for f in primera.json()] == [0, 1]
    assert [f["orden"] for f in segunda.json()] == [0, 1, 2]
    urls = [f["url"] for f in segunda.json()]
    assert all(url.startswith(f"/uploads/anuncios/{anuncio['id']}/") for url in urls)
    assert [url.rsplit(".", 1)[1] for url in urls] == ["jpg", "png", "webp"]
    assert all("foto" not in url for url in urls)  # nunca el nombre original
    for foto in segunda.json():
        assert (almacenamiento_tmp.raiz / foto["url"].removeprefix("/uploads/")).is_file()


def test_subir_fotos_con_un_archivo_invalido_no_guarda_ninguno(
    client: TestClient, db: Session, vendedor: Usuario, almacenamiento_tmp: AlmacenamientoLocal
) -> None:
    anuncio = _publicar(client, vendedor)

    respuesta = _subir(client, vendedor, anuncio["id"], PNG, b"esto es texto, no una imagen")

    assert respuesta.status_code == 422
    assert respuesta.json() == {"detail": "Formato de imagen no permitido. Usa JPG, PNG o WEBP."}
    assert db.scalar(select(func.count()).select_from(Foto)) == 0
    assert not list(almacenamiento_tmp.raiz.rglob("*.*"))


def test_subir_fotos_valida_el_tamano(
    client: TestClient, db: Session, vendedor: Usuario, almacenamiento_tmp: AlmacenamientoLocal
) -> None:
    anuncio = _publicar(client, vendedor)
    justo = WEBP + b"\x00" * (TAMANO_MAXIMO_BYTES - len(WEBP))
    pesado = justo + b"\x00"

    assert _subir(client, vendedor, anuncio["id"], justo).status_code == 201
    respuesta = _subir(client, vendedor, anuncio["id"], pesado)

    assert respuesta.status_code == 422
    assert respuesta.json() == {"detail": "Cada foto debe pesar como máximo 5 MB."}
    assert db.scalar(select(func.count()).select_from(Foto)) == 1


def test_subir_fotos_sin_el_campo_archivos(client: TestClient, vendedor: Usuario) -> None:
    anuncio = _publicar(client, vendedor)

    respuesta = client.post(f"/api/anuncios/{anuncio['id']}/fotos", headers=_cabeceras(vendedor))

    assert respuesta.status_code == 422
    assert respuesta.json() == {"detail": "archivos: es obligatorio"}


def test_subir_fotos_comprador_recibe_403_aunque_falte_el_campo(
    client: TestClient, db: Session
) -> None:
    comprador = _usuario(db, "comprador@example.com", rol="comprador")

    respuesta = client.post("/api/anuncios/1/fotos", headers=_cabeceras(comprador))

    assert respuesta.status_code == 403


def test_maximo_de_10_fotos(
    client: TestClient, vendedor: Usuario, almacenamiento_tmp: AlmacenamientoLocal
) -> None:
    anuncio = _publicar(client, vendedor)
    assert _subir(client, vendedor, anuncio["id"], *[JPG] * 9).status_code == 201

    demasiadas = _subir(client, vendedor, anuncio["id"], JPG, JPG)
    assert demasiadas.status_code == 400
    assert demasiadas.json() == {"detail": "Un anuncio puede tener como máximo 10 fotos."}

    assert len(_subir(client, vendedor, anuncio["id"], JPG).json()) == 10


def test_borrar_foto_renumera_y_borra_el_archivo(
    client: TestClient, db: Session, vendedor: Usuario, almacenamiento_tmp: AlmacenamientoLocal
) -> None:
    anuncio = _publicar(client, vendedor)
    fotos = _subir(client, vendedor, anuncio["id"], JPG, PNG, WEBP).json()
    _poner_estado(db, anuncio["id"], "aprobado")
    portada = almacenamiento_tmp.raiz / fotos[0]["url"].removeprefix("/uploads/")

    respuesta = client.delete(
        f"/api/anuncios/{anuncio['id']}/fotos/{fotos[0]['id']}", headers=_cabeceras(vendedor)
    )

    assert respuesta.status_code == 200
    assert [(f["id"], f["orden"]) for f in respuesta.json()] == [
        (fotos[1]["id"], 0),
        (fotos[2]["id"], 1),
    ]
    assert not portada.exists()
    assert db.get(Anuncio, anuncio["id"]).estado == "aprobado"  # las fotos no cambian el estado


def test_borrar_foto_de_otro_anuncio_da_404(
    client: TestClient, vendedor: Usuario, almacenamiento_tmp: AlmacenamientoLocal
) -> None:
    uno = _publicar(client, vendedor)
    dos = _publicar(client, vendedor, modelo="Santa Fe")
    foto_de_dos = _subir(client, vendedor, dos["id"], JPG).json()[0]

    respuesta = client.delete(
        f"/api/anuncios/{uno['id']}/fotos/{foto_de_dos['id']}", headers=_cabeceras(vendedor)
    )

    assert respuesta.status_code == 404
    assert respuesta.json() == {"detail": "Foto no encontrada."}
    assert len(_subir(client, vendedor, dos["id"], PNG).json()) == 2


def test_fotos_de_un_anuncio_retirado_dan_400(
    client: TestClient, db: Session, vendedor: Usuario, almacenamiento_tmp: AlmacenamientoLocal
) -> None:
    anuncio = _publicar(client, vendedor)
    foto = _subir(client, vendedor, anuncio["id"], JPG).json()[0]
    _poner_estado(db, anuncio["id"], "retirado")
    mensaje = {"detail": "No se pueden cambiar las fotos de un anuncio retirado."}

    subir = _subir(client, vendedor, anuncio["id"], JPG)
    borrar = client.delete(
        f"/api/anuncios/{anuncio['id']}/fotos/{foto['id']}", headers=_cabeceras(vendedor)
    )

    assert (subir.status_code, subir.json()) == (400, mensaje)
    assert (borrar.status_code, borrar.json()) == (400, mensaje)


# --- Eliminar ---


@pytest.mark.parametrize("estado", ["pendiente", "aprobado", "rechazado", "pausado", "retirado"])
def test_eliminar_borra_filas_y_archivos(
    client: TestClient,
    db: Session,
    vendedor: Usuario,
    almacenamiento_tmp: AlmacenamientoLocal,
    estado: str,
) -> None:
    anuncio = _publicar(client, vendedor)
    fotos = _subir(client, vendedor, anuncio["id"], JPG, PNG).json()
    _poner_estado(db, anuncio["id"], estado)
    archivos = [almacenamiento_tmp.raiz / f["url"].removeprefix("/uploads/") for f in fotos]
    assert all(archivo.is_file() for archivo in archivos)

    respuesta = client.delete(f"/api/anuncios/{anuncio['id']}", headers=_cabeceras(vendedor))

    assert respuesta.status_code == 204
    assert respuesta.content == b""
    assert db.get(Anuncio, anuncio["id"]) is None
    assert db.scalar(select(func.count()).select_from(Foto)) == 0
    assert not any(archivo.exists() for archivo in archivos)


def test_eliminar_no_borra_archivos_compartidos_sin_public_id(
    client: TestClient, db: Session, vendedor: Usuario, almacenamiento_tmp: AlmacenamientoLocal
) -> None:
    anuncio = _publicar(client, vendedor)
    compartido = almacenamiento_tmp.raiz / "semilla.jpg"
    compartido.write_bytes(JPG)
    db.add(Foto(anuncio_id=anuncio["id"], url="/uploads/semilla.jpg", public_id=None, orden=0))
    db.commit()

    assert (
        client.delete(f"/api/anuncios/{anuncio['id']}", headers=_cabeceras(vendedor)).status_code
        == 204
    )

    assert compartido.exists()
    assert db.scalar(select(func.count()).select_from(Foto)) == 0


def test_las_fotos_se_sirven_en_uploads(client: TestClient, vendedor: Usuario) -> None:
    """Sin `CLOUDINARY_URL`, la foto queda en `backend/uploads/` y se sirve en `/uploads/...`."""
    anuncio = _publicar(client, vendedor)
    try:
        fotos = _subir(client, vendedor, anuncio["id"], PNG).json()
        archivo = UPLOADS_DIR / fotos[0]["url"].removeprefix("/uploads/")
        assert archivo.is_file()

        servida = client.get(fotos[0]["url"])
        assert servida.status_code == 200
        assert servida.content == PNG
    finally:
        client.delete(f"/api/anuncios/{anuncio['id']}", headers=_cabeceras(vendedor))
    assert not archivo.exists()


# --- Unidades: formato y Cloudinary ---


@pytest.mark.parametrize(
    ("contenido", "esperado"),
    [
        (JPG, "jpg"),
        (PNG, "png"),
        (WEBP, "webp"),
        (b"GIF89a", None),
        (b"RIFF\x00\x00\x00\x00WAVE", None),
        (b"", None),
    ],
)
def test_detectar_formato_por_la_firma(contenido: bytes, esperado: str | None) -> None:
    formato = detectar_formato(contenido[:12])
    assert (formato[0] if formato else None) == esperado


def test_cloudinary_sube_a_la_carpeta_del_anuncio_y_borra_por_public_id() -> None:
    class ClienteFalso:
        def __init__(self) -> None:
            self.subidas: list[tuple[bytes, dict]] = []
            self.borradas: list[str] = []

        def upload(self, archivo: bytes, **opciones: object) -> dict:
            self.subidas.append((archivo, opciones))
            return {
                "secure_url": "https://res.cloudinary.com/demo/image/upload/x.jpg",
                "public_id": "marketplace/anuncios/7/x",
            }

        def destroy(self, public_id: str, **opciones: object) -> dict:
            self.borradas.append(public_id)
            return {"result": "ok"}

    cliente = ClienteFalso()
    almacenamiento = AlmacenamientoCloudinary("cloudinary://123:secreto@demo", uploader=cliente)

    guardada = almacenamiento.guardar(
        7, Imagen(contenido=JPG, extension="jpg", content_type="image/jpeg")
    )
    almacenamiento.borrar(guardada.public_id)

    assert cliente.subidas[0][1]["folder"] == "marketplace/anuncios/7"
    assert guardada.url == "https://res.cloudinary.com/demo/image/upload/x.jpg"
    assert guardada.public_id == "marketplace/anuncios/7/x"
    assert cliente.borradas == ["marketplace/anuncios/7/x"]
