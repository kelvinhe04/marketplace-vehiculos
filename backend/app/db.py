from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings

engine = create_engine(get_settings().database_url, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


class Base(DeclarativeBase):
    """Clase base de todos los modelos SQLAlchemy."""


def get_db() -> Iterator[Session]:
    """Dependencia de FastAPI: entrega una sesión por petición y la cierra al terminar."""
    with SessionLocal() as db:
        yield db
