"""Pruebas de #15 (embeddings del catálogo): CA-15.1 a CA-15.13 de
`specs/acceptance-criteria.md`. Usan el proveedor `fake`, sin red.
"""

import logging
from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.security import create_access_token, hash_password
from app.models.anuncio import Anuncio
from app.models.embedding import AnuncioEmbedding
from app.models.usuario import Usuario
from app.scripts import reindexar as script_reindexar
from app.services import embeddings
from app.services.embeddings import armar_contenido, buscar_similares, reindexar
from app.services.llm import FakeProvider, LLMNoDisponible

MODELO_FAKE = "fake:bolsa-de-palabras-768"
CONTENIDO_EJEMPLO = (
    "Hyundai Tucson 2019. Tipo: SUV. Transmisión: Automática. Combustible: Gasolina. "
    "Precio: $16,900. Kilometraje: 72,000 km. Características: Cámara de reversa, Bluetooth. "
    "Descripción: Único dueño, mantenimientos en agencia."
)
ESTADOS = ["pendiente", "aprobado", "rechazado", "pausado", "retirado"]
EDICION = {
    "marca": "Hyundai",
    "modelo": "Tucson",
    "anio": 2019,
    "precio": 15000,
    "kilometraje": 72000,
    "condicion": "usado",
    "tipo_carroceria": "suv",
    "transmision": "automatica",
    "combustible": "gasolina",
    "color": "Gris",
    "ubicacion": "Panamá",
    "descripcion": "Único dueño, mantenimientos en agencia.",
    "caracteristicas": ["Cámara de reversa", "Bluetooth"],
}


class ProveedorEspia(FakeProvider):
    """`fake` que cuenta las llamadas a `embeber` (y cuántos textos llevó cada una)."""

    def __init__(self) -> None:
        self.lotes: list[int] = []

    def embeber(self, textos: list[str]) -> list[list[float]]:
        self.lotes.append(len(textos))
        return super().embeber(textos)


class ProveedorQueFalla(FakeProvider):
    def __init__(self, fallar_en_llamada: int = 1) -> None:
        self.llamadas = 0
        self.fallar_en_llamada = fallar_en_llamada

    def embeber(self, textos: list[str]) -> list[list[float]]:
        self.llamadas += 1
        if self.llamadas >= self.fallar_en_llamada:
            raise LLMNoDisponible("Proveedor caído.")
        return super().embeber(textos)


def _usar(monkeypatch: pytest.MonkeyPatch, proveedor: FakeProvider) -> FakeProvider:
    monkeypatch.setattr(embeddings, "get_llm_provider", lambda: proveedor)
    return proveedor


def _usuario(db: Session, email: str, rol: str) -> Usuario:
    usuario = Usuario(
        nombre="Usuario de prueba",
        email=email,
        password_hash=hash_password("clave-correcta"),
        telefono="+507 6000-1111" if rol == "vendedor" else None,
        rol=rol,
    )
    db.add(usuario)
    db.commit()
    return usuario


def _cabeceras(usuario: Usuario) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(usuario.id)}"}


@pytest.fixture
def admin(db: Session) -> Usuario:
    return _usuario(db, "admin@example.com", "admin")


@pytest.fixture
def vendedor(db: Session) -> Usuario:
    return _usuario(db, "vendedor@example.com", "vendedor")


def _anuncio(db: Session, vendedor: Usuario, estado: str = "pendiente", **cambios) -> Anuncio:
    datos = {
        **EDICION,
        "precio": 16900,
        "ubicacion": "Panamá",
        **cambios,
    }
    anuncio = Anuncio(
        vendedor_id=vendedor.id,
        estado=estado,
        aprobado_en=datetime.now(UTC) if estado in ("aprobado", "pausado", "retirado") else None,
        motivo_rechazo="Fotos borrosas." if estado == "rechazado" else None,
        **datos,
    )
    db.add(anuncio)
    db.commit()
    return anuncio


def _embedding(db: Session, anuncio_id: int) -> AnuncioEmbedding | None:
    db.expire_all()
    return db.get(AnuncioEmbedding, anuncio_id)


def _indexar(db: Session, anuncio: Anuncio) -> None:
    """Deja el anuncio con su embedding al día, sin pasar por la API."""
    embeddings.generar_embedding(db, anuncio, FakeProvider())
    assert _embedding(db, anuncio.id) is not None


def _contar_embeddings(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(AnuncioEmbedding)) or 0


# --- CA-15.1 y CA-15.2: contenido y aprobación ---


def test_ca_15_1_aprobar_crea_el_embedding(
    client: TestClient, db: Session, admin: Usuario, vendedor: Usuario
) -> None:
    anuncio = _anuncio(db, vendedor, caracteristicas=["Cámara de reversa", "Bluetooth"])

    r = client.post(f"/api/admin/anuncios/{anuncio.id}/aprobar", headers=_cabeceras(admin))

    assert r.status_code == 200
    fila = _embedding(db, anuncio.id)
    assert fila is not None
    assert fila.modelo == MODELO_FAKE
    assert len(fila.embedding) == 768
    assert fila.contenido == CONTENIDO_EJEMPLO


def test_ca_15_2_contenido_del_ejemplo_y_sin_caracteristicas(
    db: Session, vendedor: Usuario
) -> None:
    anuncio = _anuncio(db, vendedor)
    assert armar_contenido(anuncio) == CONTENIDO_EJEMPLO

    anuncio.caracteristicas = []
    contenido = armar_contenido(anuncio)
    assert "Características" not in contenido
    assert contenido == CONTENIDO_EJEMPLO.replace(
        " Características: Cámara de reversa, Bluetooth.", ""
    )


def test_el_contenido_es_una_sola_linea(db: Session, vendedor: Usuario) -> None:
    anuncio = _anuncio(db, vendedor, descripcion="Línea uno.\n\nLínea   dos.")
    assert "\n" not in armar_contenido(anuncio)
    assert armar_contenido(anuncio).endswith("Descripción: Línea uno. Línea dos.")


# --- CA-15.3 a CA-15.6: ciclo de vida ---


@pytest.mark.parametrize("estado", ["aprobado", "pausado"])
def test_ca_15_3_editar_borra_el_embedding_y_aprobar_lo_recrea_con_el_precio_nuevo(
    client: TestClient,
    db: Session,
    admin: Usuario,
    vendedor: Usuario,
    monkeypatch: pytest.MonkeyPatch,
    estado: str,
) -> None:
    anuncio = _anuncio(db, vendedor, estado)
    _indexar(db, anuncio)
    espia = _usar(monkeypatch, ProveedorEspia())

    r = client.put(f"/api/anuncios/{anuncio.id}", json=EDICION, headers=_cabeceras(vendedor))

    assert r.status_code == 200
    assert r.json()["estado"] == "pendiente"
    assert _embedding(db, anuncio.id) is None
    assert espia.lotes == []

    client.post(f"/api/admin/anuncios/{anuncio.id}/aprobar", headers=_cabeceras(admin))
    fila = _embedding(db, anuncio.id)
    assert fila is not None
    assert "Precio: $15,000." in fila.contenido


@pytest.mark.parametrize("estado", ["pendiente", "rechazado"])
def test_ca_15_4_editar_pendiente_o_rechazado_no_crea_embedding(
    client: TestClient, db: Session, vendedor: Usuario, estado: str
) -> None:
    anuncio = _anuncio(db, vendedor, estado)

    r = client.put(f"/api/anuncios/{anuncio.id}", json=EDICION, headers=_cabeceras(vendedor))

    assert r.status_code == 200
    assert _embedding(db, anuncio.id) is None


def test_ca_15_5_pausar_conserva_y_reanudar_sin_embedding_lo_crea(
    client: TestClient, db: Session, vendedor: Usuario
) -> None:
    con_embedding = _anuncio(db, vendedor, "aprobado")
    _indexar(db, con_embedding)
    r = client.post(f"/api/anuncios/{con_embedding.id}/pausar", headers=_cabeceras(vendedor))
    assert r.json()["estado"] == "pausado"
    assert _embedding(db, con_embedding.id) is not None

    sin_embedding = _anuncio(db, vendedor, "pausado")
    assert _embedding(db, sin_embedding.id) is None
    r = client.post(f"/api/anuncios/{sin_embedding.id}/reanudar", headers=_cabeceras(vendedor))
    assert r.json()["estado"] == "aprobado"
    assert _embedding(db, sin_embedding.id) is not None


def test_ca_15_6_retirar_y_eliminar_borran_el_embedding(
    client: TestClient, db: Session, admin: Usuario, vendedor: Usuario
) -> None:
    retirado = _anuncio(db, vendedor, "aprobado")
    _indexar(db, retirado)
    r = client.post(f"/api/admin/anuncios/{retirado.id}/retirar", headers=_cabeceras(admin))
    assert r.status_code == 200
    assert _embedding(db, retirado.id) is None

    eliminado = _anuncio(db, vendedor, "pausado")
    _indexar(db, eliminado)
    r = client.delete(f"/api/anuncios/{eliminado.id}", headers=_cabeceras(vendedor))
    assert r.status_code == 204
    assert _embedding(db, eliminado.id) is None


# --- CA-15.7 y CA-15.8: sin llamadas de más y fallos del proveedor ---


def test_ca_15_7_reanudar_con_el_embedding_al_dia_no_llama_a_embeber(
    client: TestClient, db: Session, vendedor: Usuario, monkeypatch: pytest.MonkeyPatch
) -> None:
    anuncio = _anuncio(db, vendedor, "pausado")
    _indexar(db, anuncio)
    espia = _usar(monkeypatch, ProveedorEspia())

    r = client.post(f"/api/anuncios/{anuncio.id}/reanudar", headers=_cabeceras(vendedor))

    assert r.status_code == 200
    assert espia.lotes == []


def test_reanudar_con_contenido_viejo_vuelve_a_generar(
    client: TestClient, db: Session, vendedor: Usuario, monkeypatch: pytest.MonkeyPatch
) -> None:
    anuncio = _anuncio(db, vendedor, "pausado")
    _indexar(db, anuncio)
    anuncio.precio = 12000
    db.commit()
    espia = _usar(monkeypatch, ProveedorEspia())

    client.post(f"/api/anuncios/{anuncio.id}/reanudar", headers=_cabeceras(vendedor))

    assert espia.lotes == [1]
    assert "Precio: $12,000." in _embedding(db, anuncio.id).contenido


def test_ca_15_8_si_el_proveedor_falla_aprobar_y_reanudar_responden_200(
    client: TestClient,
    db: Session,
    admin: Usuario,
    vendedor: Usuario,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    _usar(monkeypatch, ProveedorQueFalla())
    pendiente = _anuncio(db, vendedor)
    pausado = _anuncio(db, vendedor, "pausado")

    with caplog.at_level(logging.WARNING, logger="app.services.embeddings"):
        r = client.post(f"/api/admin/anuncios/{pendiente.id}/aprobar", headers=_cabeceras(admin))
    assert r.status_code == 200
    assert r.json()["estado"] == "aprobado"
    assert _embedding(db, pendiente.id) is None
    assert "Proveedor caído." in caplog.text

    r = client.post(f"/api/anuncios/{pausado.id}/reanudar", headers=_cabeceras(vendedor))
    assert r.status_code == 200
    assert r.json()["estado"] == "aprobado"
    assert _embedding(db, pausado.id) is None


def test_si_el_proveedor_falla_se_conserva_el_embedding_anterior(
    db: Session, vendedor: Usuario
) -> None:
    anuncio = _anuncio(db, vendedor, "aprobado")
    _indexar(db, anuncio)
    anuncio.precio = 12000
    db.commit()

    embeddings.generar_embedding(db, anuncio, ProveedorQueFalla())

    assert "Precio: $16,900." in _embedding(db, anuncio.id).contenido


# --- CA-15.9 a CA-15.12: reindexación ---


def test_ca_15_9_reindexar_deja_el_catalogo_al_dia(
    db: Session, vendedor: Usuario, capsys: pytest.CaptureFixture[str]
) -> None:
    por_estado = {
        estado: _anuncio(db, vendedor, estado, marca=estado.title()) for estado in ESTADOS
    }
    al_dia = _anuncio(db, vendedor, "aprobado", marca="AlDia")
    _indexar(db, al_dia)
    viejo = _anuncio(db, vendedor, "aprobado", marca="Viejo")
    _indexar(db, viejo)
    viejo.precio = 5000  # el contenido guardado ya no coincide
    db.commit()
    otro_modelo = _anuncio(db, vendedor, "pausado", marca="OtroModelo")
    _indexar(db, otro_modelo)
    _embedding(db, otro_modelo.id).modelo = "ollama:nomic-embed-text"
    db.commit()
    # Sobrantes de anuncios que no deben tener embedding.
    for estado in ("pendiente", "retirado"):
        db.add(
            AnuncioEmbedding(
                anuncio_id=por_estado[estado].id,
                modelo=MODELO_FAKE,
                embedding=[0.1] * 768,
                contenido="viejo",
            )
        )
    db.commit()

    codigo = script_reindexar.ejecutar(db)

    assert codigo == 0
    assert (
        "Reindexación terminada: 4 anuncios indexados, 1 ya estaban al día, 2 embeddings borrados."
        in capsys.readouterr().out
    )
    db.expire_all()
    for anuncio in db.scalars(select(Anuncio)):
        fila = db.get(AnuncioEmbedding, anuncio.id)
        if anuncio.estado in ("aprobado", "pausado"):
            assert fila is not None
            assert fila.modelo == MODELO_FAKE
            assert fila.contenido == armar_contenido(anuncio)
        else:
            assert fila is None


def test_ca_15_10_una_segunda_reindexacion_no_llama_a_embeber(
    db: Session, vendedor: Usuario, monkeypatch: pytest.MonkeyPatch, capsys
) -> None:
    for estado in ("aprobado", "pausado"):
        _anuncio(db, vendedor, estado)
    assert script_reindexar.ejecutar(db) == 0
    capsys.readouterr()
    espia = _usar(monkeypatch, ProveedorEspia())

    assert script_reindexar.ejecutar(db) == 0

    assert espia.lotes == []
    assert "0 anuncios indexados, 2 ya estaban al día, 0 embeddings borrados" in (
        capsys.readouterr().out
    )


def test_ca_15_11_reindexar_manda_lotes_de_100_como_maximo(db: Session, vendedor: Usuario) -> None:
    for i in range(150):
        db.add(
            Anuncio(
                vendedor_id=vendedor.id,
                estado="aprobado",
                aprobado_en=datetime.now(UTC),
                **{**EDICION, "modelo": f"Modelo {i}"},
            )
        )
    db.commit()
    espia = ProveedorEspia()

    resumen = reindexar(db, espia)

    assert espia.lotes == [100, 50]
    assert resumen.indexados == 150
    assert _contar_embeddings(db) == 150


def test_ca_15_12_si_el_proveedor_falla_el_script_sale_con_error_y_conserva_lo_indexado(
    db: Session,
    vendedor: Usuario,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    for i in range(150):
        db.add(
            Anuncio(
                vendedor_id=vendedor.id,
                estado="aprobado",
                aprobado_en=datetime.now(UTC),
                **{**EDICION, "modelo": f"Modelo {i}"},
            )
        )
    db.commit()
    _usar(monkeypatch, ProveedorQueFalla(fallar_en_llamada=2))

    codigo = script_reindexar.ejecutar(db)

    assert codigo != 0
    salida = capsys.readouterr()
    assert "Proveedor caído." in salida.err
    assert _contar_embeddings(db) == 100  # el primer lote se conservó


# --- CA-15.13: búsqueda por similitud ---


def test_ca_15_13_la_busqueda_usa_solo_el_modelo_configurado_y_ordena_por_coseno(
    db: Session, vendedor: Usuario
) -> None:
    proveedor = FakeProvider()
    textos = {
        "Toyota": "SUV automática familiar con cámara",
        "Honda": "sedán económico manual",
        "Mazda": "SUV automática familiar con cámara de reversa",
    }
    anuncios = {marca: _anuncio(db, vendedor, "aprobado", marca=marca) for marca in textos}
    for marca, anuncio in anuncios.items():
        db.add(
            AnuncioEmbedding(
                anuncio_id=anuncio.id,
                modelo=MODELO_FAKE,
                embedding=proveedor.embeber([textos[marca]])[0],
                contenido=textos[marca],
            )
        )
    # Mismo texto que la consulta, pero de otro modelo: debe ignorarse.
    ajeno = _anuncio(db, vendedor, "aprobado", marca="Ajeno")
    db.add(
        AnuncioEmbedding(
            anuncio_id=ajeno.id,
            modelo="ollama:nomic-embed-text",
            embedding=proveedor.embeber(["SUV automática familiar con cámara de reversa"])[0],
            contenido="otro modelo",
        )
    )
    db.commit()

    consulta = proveedor.embeber(["SUV automática familiar con cámara de reversa"])[0]
    resultado = buscar_similares(db, consulta, proveedor.modelo_embeddings, limite=10)

    assert [a.marca for a, _ in resultado] == ["Mazda", "Toyota", "Honda"]
    distancias = [d for _, d in resultado]
    assert distancias == sorted(distancias)
    assert distancias[0] == pytest.approx(0, abs=1e-6)

    limitado = buscar_similares(
        db, consulta, proveedor.modelo_embeddings, limite=10, condiciones=[Anuncio.marca == "Honda"]
    )
    assert [a.marca for a, _ in limitado] == ["Honda"]
