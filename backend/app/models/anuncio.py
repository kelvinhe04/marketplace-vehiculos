from datetime import UTC, datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Identity,
    Index,
    SmallInteger,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base
from app.models.usuario import Usuario

# Valores cerrados (`data-model.md`, "Valores permitidos"). Se guardan tal cual en la base.
CONDICIONES = ("nuevo", "usado")
TIPOS_CARROCERIA = ("sedan", "suv", "pickup", "hatchback", "coupe", "van", "otro")
TRANSMISIONES = ("automatica", "manual")
COMBUSTIBLES = ("gasolina", "diesel", "hibrido", "electrico")
ESTADOS = ("pendiente", "aprobado", "rechazado", "pausado", "retirado")


def _en_lista(columna: str, valores: tuple[str, ...]) -> str:
    return f"{columna} IN ({', '.join(repr(valor) for valor in valores)})"


def _ahora() -> datetime:
    return datetime.now(UTC)


class Anuncio(Base):
    """Anuncio de un vehículo publicado por un vendedor (RN-15 a RN-28)."""

    __tablename__ = "anuncios"
    __table_args__ = (
        CheckConstraint("anio >= 1980", name="ck_anuncios_anio"),
        CheckConstraint("precio BETWEEN 100 AND 1000000", name="ck_anuncios_precio"),
        CheckConstraint("kilometraje BETWEEN 0 AND 1000000", name="ck_anuncios_kilometraje"),
        CheckConstraint(_en_lista("condicion", CONDICIONES), name="ck_anuncios_condicion"),
        CheckConstraint("condicion <> 'nuevo' OR kilometraje <= 500", name="ck_anuncios_nuevo_km"),
        CheckConstraint(
            _en_lista("tipo_carroceria", TIPOS_CARROCERIA), name="ck_anuncios_tipo_carroceria"
        ),
        CheckConstraint(_en_lista("transmision", TRANSMISIONES), name="ck_anuncios_transmision"),
        CheckConstraint(_en_lista("combustible", COMBUSTIBLES), name="ck_anuncios_combustible"),
        CheckConstraint(
            "char_length(descripcion) BETWEEN 1 AND 2000", name="ck_anuncios_descripcion"
        ),
        CheckConstraint("cardinality(caracteristicas) <= 20", name="ck_anuncios_caracteristicas"),
        CheckConstraint(_en_lista("estado", ESTADOS), name="ck_anuncios_estado"),
        CheckConstraint(
            "(estado = 'rechazado') = (motivo_rechazo IS NOT NULL)", name="ck_anuncios_motivo"
        ),
        CheckConstraint(
            "(estado IN ('aprobado', 'pausado', 'retirado')) = (aprobado_en IS NOT NULL)",
            name="ck_anuncios_aprobado_en",
        ),
    )

    id: Mapped[int] = mapped_column(Identity(), primary_key=True)
    vendedor_id: Mapped[int] = mapped_column(
        ForeignKey("usuarios.id", ondelete="RESTRICT", name="fk_anuncios_vendedor_id")
    )
    marca: Mapped[str] = mapped_column(String(50))
    modelo: Mapped[str] = mapped_column(String(80))
    anio: Mapped[int] = mapped_column(SmallInteger)
    precio: Mapped[int]
    kilometraje: Mapped[int]
    condicion: Mapped[str] = mapped_column(String(10))
    tipo_carroceria: Mapped[str] = mapped_column(String(20))
    transmision: Mapped[str] = mapped_column(String(20))
    combustible: Mapped[str] = mapped_column(String(20))
    color: Mapped[str] = mapped_column(String(30))
    ubicacion: Mapped[str] = mapped_column(String(100))
    descripcion: Mapped[str] = mapped_column(Text)
    caracteristicas: Mapped[list[str]] = mapped_column(
        ARRAY(String(50)), default=list, server_default=text("'{}'")
    )
    estado: Mapped[str] = mapped_column(
        String(20), default="pendiente", server_default=text("'pendiente'")
    )
    motivo_rechazo: Mapped[str | None] = mapped_column(String(500), default=None)
    # Las fechas se asignan con el reloj de Python (UTC) y no con `now()` de la base: dentro de
    # una misma transacción `now()` no avanza y dos cambios seguidos tendrían la misma fecha.
    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_ahora, server_default=func.now()
    )
    actualizado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_ahora, onupdate=_ahora, server_default=func.now()
    )
    aprobado_en: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=None)

    vendedor: Mapped[Usuario] = relationship()
    fotos: Mapped[list["Foto"]] = relationship(
        back_populates="anuncio",
        order_by="Foto.orden",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


Index("ix_anuncios_vendedor_id", Anuncio.vendedor_id)
Index("ix_anuncios_estado_aprobado_en", Anuncio.estado, Anuncio.aprobado_en.desc())
Index("ix_anuncios_precio", Anuncio.precio)
Index("ix_anuncios_marca", func.lower(Anuncio.marca))


class Foto(Base):
    """Foto de un anuncio. `orden` 0 es la portada (RN-32)."""

    __tablename__ = "fotos"
    __table_args__ = (CheckConstraint("orden >= 0", name="ck_fotos_orden"),)

    id: Mapped[int] = mapped_column(Identity(), primary_key=True)
    anuncio_id: Mapped[int] = mapped_column(
        ForeignKey("anuncios.id", ondelete="CASCADE", name="fk_fotos_anuncio_id")
    )
    url: Mapped[str] = mapped_column(String(500))
    # Nulo si el archivo es compartido y no se debe borrar (fotos semilla, RN-56).
    public_id: Mapped[str | None] = mapped_column(String(255), default=None)
    orden: Mapped[int] = mapped_column(SmallInteger)

    anuncio: Mapped[Anuncio] = relationship(back_populates="fotos")


Index("ix_fotos_anuncio_id_orden", Foto.anuncio_id, Foto.orden)
