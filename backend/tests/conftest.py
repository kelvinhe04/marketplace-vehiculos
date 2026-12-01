import os

# Debe ir antes de importar la app: las pruebas nunca usan un LLM real ni un secreto real.
os.environ["LLM_PROVIDER"] = "fake"
os.environ["JWT_SECRET"] = "secreto-solo-para-pruebas-de-la-api-marketplace"

from collections.abc import Iterator  # noqa: E402

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, text  # noqa: E402
from sqlalchemy.engine import Engine, make_url  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.config import get_settings  # noqa: E402

TEST_DATABASE_URL = get_settings().test_database_url

# Las pruebas crean y borran tablas: nunca deben apuntar a la base de desarrollo.
# Se fija antes de importar los modelos, porque importan app.db y este crea el engine.
os.environ["DATABASE_URL"] = TEST_DATABASE_URL
get_settings.cache_clear()

from app import models  # noqa: E402, F401  (registra los modelos en Base.metadata)
from app.db import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.services.chat.guardrails import reiniciar_contadores  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def engine() -> Iterator[Engine]:
    """Crea las extensiones (vector, unaccent) y las tablas al inicio; las borra al final."""
    database = make_url(TEST_DATABASE_URL).database or ""
    if not database.endswith("_test"):
        raise RuntimeError(
            "TEST_DATABASE_URL debe apuntar a una base cuyo nombre termine en '_test' "
            f"(base actual: {database!r})."
        )

    engine = create_engine(TEST_DATABASE_URL, pool_pre_ping=True)
    with engine.begin() as connection:
        connection.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
        connection.execute(text("CREATE EXTENSION IF NOT EXISTS unaccent"))
    Base.metadata.create_all(engine)
    yield engine
    Base.metadata.drop_all(engine)
    engine.dispose()


@pytest.fixture
def db(engine: Engine) -> Iterator[Session]:
    """Sesión dentro de una transacción que se revierte al terminar cada prueba."""
    connection = engine.connect()
    transaction = connection.begin()
    session = Session(bind=connection, join_transaction_mode="create_savepoint")
    try:
        yield session
    finally:
        session.close()
        transaction.rollback()
        connection.close()


@pytest.fixture(autouse=True)
def reiniciar_guardrails() -> Iterator[None]:
    """El límite por IP y el tope diario viven en memoria: cada prueba parte de cero (RN-84)."""
    reiniciar_contadores()
    yield
    reiniciar_contadores()


@pytest.fixture
def client(db: Session) -> Iterator[TestClient]:
    """Cliente HTTP de pruebas que usa la sesión transaccional de la fixture `db`."""

    def override_get_db() -> Iterator[Session]:
        yield db

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
