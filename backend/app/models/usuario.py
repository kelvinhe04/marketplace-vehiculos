from datetime import datetime

from sqlalchemy import Boolean, CheckConstraint, DateTime, Identity, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.sql import true

from app.db import Base


class Usuario(Base):
    """Cuenta de la aplicación. Los usuarios no se borran: se desactivan (RN-51)."""

    __tablename__ = "usuarios"
    __table_args__ = (
        UniqueConstraint("email", name="uq_usuarios_email"),
        CheckConstraint("email = lower(email)", name="ck_usuarios_email_minusculas"),
        CheckConstraint("rol IN ('comprador', 'vendedor', 'admin')", name="ck_usuarios_rol"),
        # El teléfono es obligatorio para los vendedores (RN-5).
        CheckConstraint(
            "rol <> 'vendedor' OR telefono IS NOT NULL", name="ck_usuarios_telefono_vendedor"
        ),
    )

    id: Mapped[int] = mapped_column(Identity(), primary_key=True)
    nombre: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(String(255))
    password_hash: Mapped[str] = mapped_column(String(255))
    telefono: Mapped[str | None] = mapped_column(String(20), default=None)
    rol: Mapped[str] = mapped_column(String(20))
    activo: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())
    creado_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
