from datetime import UTC, datetime

from pgvector.sqlalchemy import Vector
from sqlalchemy import DateTime, ForeignKey, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base

DIMENSIONES = 768  # RN-62


def _ahora() -> datetime:
    return datetime.now(UTC)


class AnuncioEmbedding(Base):
    """Vector de un anuncio `aprobado` o `pausado` (RN-67). Sin índice vectorial (RN-73)."""

    __tablename__ = "anuncio_embeddings"

    anuncio_id: Mapped[int] = mapped_column(
        ForeignKey("anuncios.id", ondelete="CASCADE", name="fk_anuncio_embeddings_anuncio_id"),
        primary_key=True,
    )
    # `<proveedor>:<modelo>` (RN-59): los vectores de modelos distintos no se comparan.
    modelo: Mapped[str] = mapped_column(String(100))
    embedding: Mapped[list[float]] = mapped_column(Vector(DIMENSIONES))
    # Texto indexado (RN-71): sirve para saber si hay que recalcular (RN-69).
    contenido: Mapped[str] = mapped_column(Text)
    actualizado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_ahora, onupdate=_ahora, server_default=func.now()
    )
