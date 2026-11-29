# Prompt — issue #2 — agente `backend-dev` (Sonnet 5.5)

Enviado por el orquestador el 29/11/2026. Versión resumida: se omitieron rutas locales y detalles del entorno. Se ejecutó en paralelo con `frontend-dev` (#3) y `analista` (#5).

---

Actúas como el agente `backend-dev` del proyecto "Marketplace de Vehículos con IA". Lee primero tus instrucciones de rol en `.claude/agents/backend-dev.md` y las reglas en `CLAUDE.md`, y síguelas.

Directorio de trabajo: el repositorio (rama `chore/2-backend` ya creada). No cambies de rama, no hagas commits ni push (el orquestador hace el commit con tu trailer). Trabaja dentro de `backend/`.

Entorno disponible: Python 3.11, `uv`, Docker con la base de desarrollo ya corriendo (PostgreSQL 17 + pgvector en `localhost:5434`, bases `marketplace` y `marketplace_test`). El `.env` de la raíz ya existe.

## Tarea: issue #2 — estructura del backend FastAPI con PostgreSQL, pgvector y Alembic

Solo la base técnica. Las specs de las funcionalidades se están escribiendo en paralelo: no implementes modelos de negocio ni endpoints aparte de health.

1. Proyecto `backend/` con uv, Python 3.11. Dependencias: fastapi, uvicorn, sqlalchemy 2, psycopg, alembic, pgvector, pydantic-settings, email-validator, pyjwt, pwdlib[argon2], python-multipart, httpx; dev: pytest y ruff (line-length 100; reglas E, F, I, B, UP).
2. `app/config.py` con pydantic-settings que lee el `.env` de la raíz del repositorio. Ninguna clave real en el código; si `jwt_secret` está vacío se genera uno aleatorio al arrancar con una advertencia.
3. `app/db.py`: engine, `SessionLocal`, `Base` y la dependencia `get_db()`.
4. `app/main.py`: CORS para `frontend_url`, router con prefijo `/api` y `GET /api/health` → `{"status": "ok"}`. Paquetes vacíos: models, schemas, routers, services, core.
5. Alembic con la primera migración que activa la extensión `vector`.
6. Pruebas: `conftest.py` con base de pruebas, una transacción por prueba que se revierte al final y un `TestClient` que usa esa sesión; prueba de `/api/health`.
7. Verificar ruff, pytest y que el servidor arranca.
8. `backend/README.md` corto.

Termina con un informe corto: archivos creados, comandos con su resultado y decisiones tomadas por tu cuenta.
