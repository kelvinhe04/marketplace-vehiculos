# Backend — Marketplace de Vehículos

API REST con FastAPI, SQLAlchemy 2 y PostgreSQL 17 + pgvector. Todas las rutas llevan el prefijo `/api`.

## Requisitos

- Python 3.11 y [uv](https://docs.astral.sh/uv/)
- Docker (para la base de datos de desarrollo)
- Un archivo `.env` en la **raíz del repositorio** (cópialo de `.env.example`). `JWT_SECRET` es obligatorio: si está vacío, la app y las migraciones no arrancan

## Instalar

```bash
# Desde la raíz del repositorio: base de datos con pgvector en el puerto 5434
docker compose up -d db

cd backend
uv sync
```

## Migrar

```bash
uv run alembic upgrade head
```

Para crear una migración nueva después de cambiar un modelo (impórtalo antes en `app/models/__init__.py`):

```bash
uv run alembic revision --autogenerate -m "descripcion corta"
```

## Correr

```bash
uv run uvicorn app.main:app --reload
```

- Documentación interactiva: http://localhost:8000/docs
- Health check: http://localhost:8000/api/health → `{"status": "ok"}`

## Probar

```bash
uv run ruff check .
uv run ruff format --check .
uv run pytest
```

Las pruebas usan la base `marketplace_test` (`TEST_DATABASE_URL`): crean las tablas al inicio, las borran al final y revierten cada prueba con una transacción. Nunca usan la base de desarrollo.

## Estructura

```
backend/
├── app/
│   ├── main.py          # App FastAPI, CORS y router /api
│   ├── config.py        # Settings (variables de entorno y .env de la raíz)
│   ├── db.py            # Engine, SessionLocal, Base y get_db()
│   ├── models/          # Modelos SQLAlchemy
│   ├── schemas/         # Esquemas Pydantic
│   ├── routers/         # Endpoints (health.py, auth.py)
│   ├── services/        # Lógica de negocio
│   └── core/            # security.py (Argon2 y JWT), deps.py (usuario actual y roles), errors.py (422 en español)
├── alembic/             # Migraciones (versions/)
├── alembic.ini
├── tests/               # conftest.py y pruebas con pytest
└── pyproject.toml       # Dependencias (uv), ruff y pytest
```
