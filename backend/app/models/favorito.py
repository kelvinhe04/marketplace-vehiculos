from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class Favorito(Base):
    """Anuncio que un comprador guardó (#97, RN-93). PK compuesta: no se repite un anuncio."""

    __tablename__ = "favoritos"
    __table_args__ = (Index("ix_favoritos_usuario_id_creado_en", "usuario_id", "creado_en"),)

    usuario_id: Mapped[int] = mapped_column(
        ForeignKey("usuarios.id", ondelete="CASCADE", name="fk_favoritos_usuario_id"),
        primary_key=True,
    )
    anuncio_id: Mapped[int] = mapped_column(
        ForeignKey("anuncios.id", ondelete="CASCADE", name="fk_favoritos_anuncio_id"),
        primary_key=True,
    )
    creado_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
