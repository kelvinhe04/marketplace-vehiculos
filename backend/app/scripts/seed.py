"""Carga los datos de la demo (#13, RN-53 a RN-58).

Uso, desde `backend/`:

    uv run python -m app.scripts.seed

Es idempotente: los usuarios se identifican por email y los anuncios por (vendedor, marca,
modelo, año); lo que ya existe no se vuelve a crear. No genera embeddings (RN-58).
"""

import re
import sys
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.security import hash_password
from app.db import SessionLocal
from app.models.anuncio import Anuncio, Foto
from app.models.usuario import Usuario
from app.schemas.anuncio import AnuncioEntrada
from app.seed.datos import ANUNCIOS, USUARIOS
from app.services.almacenamiento import Almacenamiento, ErrorAlmacenamiento, crear_almacenamiento
from app.services.imagenes import Imagen

IMAGENES_DIR = Path(__file__).resolve().parents[1] / "seed" / "imagenes"
# Fotos reales por modelo (`<marca>-<modelo>.jpg`); los créditos están en CREDITOS.md.
FOTOS_DIR = Path(__file__).resolve().parents[1] / "seed" / "fotos"
LARGO_MINIMO = 8
LARGO_MAXIMO = 128

# Foto compartida por todos los anuncios de un tipo: no pertenece a ninguno (RN-56).
ANUNCIO_ID_COMPARTIDO = 0
# Separación entre `aprobado_en` de anuncios consecutivos: 23 h, para que sean distintos y
# los 26 anuncios con fecha (24 + pausado + retirado) caigan dentro de los últimos 30 días.
HORAS_ENTRE_ANUNCIOS = 23
HORAS_DESDE_AHORA = 6


@dataclass
class Resumen:
    usuarios_creados: int = 0
    anuncios_creados: int = 0
    fotos_subidas: int = 0


def validar_contrasenas(seed_password: str, seed_admin_password: str) -> list[str]:
    """Devuelve los problemas de las contraseñas (RN-54); lista vacía si todo está bien."""
    errores: list[str] = []
    for nombre, valor in (
        ("SEED_PASSWORD", seed_password),
        ("SEED_ADMIN_PASSWORD", seed_admin_password),
    ):
        if not valor:
            errores.append(f"{nombre} es obligatoria: defínela en el .env o en el entorno.")
        elif not LARGO_MINIMO <= len(valor) <= LARGO_MAXIMO:
            errores.append(f"{nombre} debe tener entre {LARGO_MINIMO} y {LARGO_MAXIMO} caracteres.")
    if seed_password and seed_password == seed_admin_password:
        errores.append("SEED_PASSWORD y SEED_ADMIN_PASSWORD deben ser distintas.")
    return errores


def _crear_usuarios(db: Session, seed_password: str, seed_admin_password: str) -> Resumen:
    resumen = Resumen()
    existentes = set(db.scalars(select(Usuario.email)))
    for datos in USUARIOS:
        if datos.email in existentes:
            continue
        password = seed_admin_password if datos.es_admin else seed_password
        db.add(
            Usuario(
                nombre=datos.nombre,
                email=datos.email,
                password_hash=hash_password(password),
                telefono=datos.telefono,
                rol=datos.rol,
                activo=True,
            )
        )
        resumen.usuarios_creados += 1
    db.flush()
    return resumen


def _url_existente(db: Session, tipo: str) -> str | None:
    """URL de la ilustración de un tipo si una carga anterior ya la subió (RN-56)."""
    return db.scalar(
        select(Foto.url)
        .join(Anuncio, Foto.anuncio_id == Anuncio.id)
        .join(Usuario, Anuncio.vendedor_id == Usuario.id)
        .where(
            Usuario.email.in_([u.email for u in USUARIOS]),
            Anuncio.tipo_carroceria == tipo,
            Foto.public_id.is_(None),
            Foto.url.like("%.svg"),
            Foto.orden == 0,
        )
        .limit(1)
    )


def _subir_ilustracion(almacenamiento: Almacenamiento, tipo: str) -> str:
    contenido = (IMAGENES_DIR / f"{tipo}.svg").read_bytes()
    imagen = Imagen(contenido=contenido, extension="svg", content_type="image/svg+xml")
    return almacenamiento.guardar(ANUNCIO_ID_COMPARTIDO, imagen).url


def _foto_real(marca: str, modelo: str, sufijo: str = "") -> Path | None:
    """Foto real del modelo si existe; si no, el anuncio usa la ilustración de su tipo.

    Con `sufijo="-interior"` busca la foto del interior (`<marca>-<modelo>-interior.jpg`).
    """
    nombre = re.sub(r"[^a-z0-9]+", "-", f"{marca} {modelo}".lower()).strip("-")
    ruta = FOTOS_DIR / f"{nombre}{sufijo}.jpg"
    return ruta if ruta.exists() else None


def _subir_foto_real(almacenamiento: Almacenamiento, ruta: Path) -> str:
    imagen = Imagen(contenido=ruta.read_bytes(), extension="jpg", content_type="image/jpeg")
    return almacenamiento.guardar(ANUNCIO_ID_COMPARTIDO, imagen).url


def _url_subida(
    almacenamiento: Almacenamiento, urls: dict[str, str], ruta: Path, resumen: Resumen
) -> str:
    """Sube la foto una sola vez por ejecución y devuelve su URL."""
    if str(ruta) not in urls:
        urls[str(ruta)] = _subir_foto_real(almacenamiento, ruta)
        resumen.fotos_subidas += 1
    return urls[str(ruta)]


def _crear_anuncios(db: Session, almacenamiento: Almacenamiento, ahora: datetime) -> Resumen:
    resumen = Resumen()
    vendedores = {u.email: u.id for u in db.scalars(select(Usuario))}
    urls: dict[str, str] = {}
    indice_fecha = 0

    for datos in ANUNCIOS:
        con_fecha = datos["estado"] in ("aprobado", "pausado", "retirado")
        aprobado_en = None
        if con_fecha:
            horas = HORAS_DESDE_AHORA + HORAS_ENTRE_ANUNCIOS * indice_fecha
            aprobado_en = ahora - timedelta(hours=horas)
            indice_fecha += 1

        vendedor_id = vendedores[datos["vendedor"]]
        existe = db.scalar(
            select(Anuncio).where(
                Anuncio.vendedor_id == vendedor_id,
                Anuncio.marca == datos["marca"],
                Anuncio.modelo == datos["modelo"],
                Anuncio.anio == datos["anio"],
            )
        )
        real = _foto_real(datos["marca"], datos["modelo"])
        interior = _foto_real(datos["marca"], datos["modelo"], "-interior")
        if existe is not None:
            # Una carga anterior pudo dejar la ilustración: se cambia por la foto real.
            foto = existe.fotos[0] if existe.fotos else None
            if real is not None and foto is not None and foto.url.endswith(".svg"):
                if str(real) not in urls:
                    urls[str(real)] = _subir_foto_real(almacenamiento, real)
                    resumen.fotos_subidas += 1
                foto.url = urls[str(real)]
            # Y le falta la foto del interior (orden 1) si la carga anterior no la tenía.
            if interior is not None and not any(f.orden == 1 for f in existe.fotos):
                url = _url_subida(almacenamiento, urls, interior, resumen)
                existe.fotos.append(Foto(url=url, public_id=None, orden=1))
            continue

        # Las mismas reglas que la API: si un dato semilla no las cumple, falla aquí.
        campos = AnuncioEntrada(
            **{k: v for k, v in datos.items() if k not in ("vendedor", "estado", "motivo_rechazo")}
        ).model_dump()

        tipo = datos["tipo_carroceria"]
        clave = str(real) if real is not None else tipo
        if clave not in urls:
            if real is not None:
                urls[clave] = _subir_foto_real(almacenamiento, real)
                resumen.fotos_subidas += 1
            else:
                url = _url_existente(db, tipo)
                if url is None:
                    url = _subir_ilustracion(almacenamiento, tipo)
                    resumen.fotos_subidas += 1
                urls[clave] = url

        fotos = [Foto(url=urls[clave], public_id=None, orden=0)]
        if interior is not None:
            url = _url_subida(almacenamiento, urls, interior, resumen)
            fotos.append(Foto(url=url, public_id=None, orden=1))

        creado_en = (aprobado_en or ahora - timedelta(hours=HORAS_DESDE_AHORA)) - timedelta(hours=2)
        db.add(
            Anuncio(
                vendedor_id=vendedor_id,
                estado=datos["estado"],
                motivo_rechazo=datos["motivo_rechazo"],
                aprobado_en=aprobado_en,
                creado_en=creado_en,
                actualizado_en=aprobado_en or creado_en,
                fotos=fotos,
                **campos,
            )
        )
        resumen.anuncios_creados += 1
    db.flush()
    return resumen


def ejecutar(
    db: Session,
    seed_password: str,
    seed_admin_password: str,
    almacenamiento: Almacenamiento,
    ahora: datetime | None = None,
) -> Resumen:
    """Carga usuarios y anuncios en la sesión (sin hacer commit)."""
    errores = validar_contrasenas(seed_password, seed_admin_password)
    if errores:
        raise ValueError(" ".join(errores))
    ahora = ahora or datetime.now(UTC)
    usuarios = _crear_usuarios(db, seed_password, seed_admin_password)
    anuncios = _crear_anuncios(db, almacenamiento, ahora)
    return Resumen(
        usuarios_creados=usuarios.usuarios_creados,
        anuncios_creados=anuncios.anuncios_creados,
        fotos_subidas=anuncios.fotos_subidas,
    )


def main() -> int:
    settings = get_settings()
    errores = validar_contrasenas(settings.seed_password, settings.seed_admin_password)
    if errores:
        for error in errores:
            print(f"Error: {error}", file=sys.stderr)
        print("No se creó nada.", file=sys.stderr)
        return 1

    with SessionLocal() as db:
        try:
            resumen = ejecutar(
                db, settings.seed_password, settings.seed_admin_password, crear_almacenamiento()
            )
            db.commit()
        except ErrorAlmacenamiento as error:
            db.rollback()
            print(f"Error: {error}", file=sys.stderr)
            return 1

    print(
        f"Listo: {resumen.usuarios_creados} usuarios y {resumen.anuncios_creados} anuncios "
        f"creados ({resumen.fotos_subidas} fotos subidas)."
    )
    print("Recuerda reindexar los embeddings del chatbot (RN-58).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
