# Marketplace de Vehículos con IA

[![CI](https://github.com/kelvinhe04/marketplace-vehiculos/actions/workflows/ci.yml/badge.svg)](https://github.com/kelvinhe04/marketplace-vehiculos/actions/workflows/ci.yml)

Plataforma web de marketplace de vehículos nuevos y usados. Los vendedores publican y administran sus anuncios; los compradores buscan, filtran y comparan modelos por marca, año, precio, kilometraje y características; un administrador modera las publicaciones. Incluye un **chatbot asistente (RAG)** que recomienda y compara vehículos usando solo los datos reales del catálogo, con protección contra prompt injection.

Proyecto final de **Tópicos Especiales II** (UTP, FISC, grupo 1GS-242, II semestre 2026): *¿Cómo podemos utilizar IA con multiagentes para acelerar el ciclo completo de desarrollo de software sin sacrificar calidad?*

> Estado: funcionalidades completas (catálogo, comparador, favoritos del comprador, perfil, panel admin y chatbot RAG). Ver el avance en [Issues](../../issues) y [Pull Requests](../../pulls).

## Stack

| Parte | Tecnología |
|---|---|
| Frontend | React + Vite + TypeScript, Tailwind CSS |
| Backend | FastAPI (Python 3.11), SQLAlchemy, Alembic |
| Base de datos | PostgreSQL + pgvector |
| Imágenes | Disco local (`backend/uploads/`) |
| LLM del chatbot | Intercambiable con `LLM_PROVIDER`: Gemini API, Ollama (local), Groq o `fake` (pruebas); embeddings en pgvector |
| Pruebas | pytest, Vitest + Testing Library y Playwright (E2E) |
| CI | GitHub Actions |

## Cómo se desarrolla

El proyecto sigue **ODD → SDD → desarrollo con un equipo de agentes de IA**:

1. **ODD (Outcome-Driven Development):** cada funcionalidad aporta a un outcome medible (`specs/outcome.md`).
2. **SDD (Spec-Driven Development):** antes de programar se escribe la spec en `specs/`.
3. **Multiagente:** el director (humano) dirige; el orquestador (Claude Code) reparte el trabajo entre 5 agentes con roles: `analista`, `backend-dev`, `frontend-dev`, `qa-tester` y `revisor` (`specs/agents.md`).
4. **Git:** un issue por tarea, una rama por issue, Pull Request con CI y revisión. Los commits de los agentes llevan el trailer `Agente:`; el merge lo hace el orquestador cuando el CI está en verde (decisión del director).

## Documentación

| Documento | Contenido |
|---|---|
| [`specs/outcome.md`](specs/outcome.md) | Problema, outcomes, alcance y criterios de éxito |
| [`specs/architecture.md`](specs/architecture.md) | Diagrama y decisiones de arquitectura (versión final: [`docs/arquitectura/diagrama-v2.png`](docs/arquitectura/diagrama-v2.png)) |
| [`specs/data-model.md`](specs/data-model.md), [`specs/business-rules.md`](specs/business-rules.md), [`specs/api.md`](specs/api.md), [`specs/acceptance-criteria.md`](specs/acceptance-criteria.md) | Modelo de datos, reglas de negocio, contrato de la API y criterios de aceptación |
| [`specs/agents.md`](specs/agents.md) | Equipo de agentes, roles y flujo |
| [`specs/ai-log.md`](specs/ai-log.md) | AI Development Log |
| [`CHANGELOG.md`](CHANGELOG.md) | Historial de cambios |
| [`docs/plan.md`](docs/plan.md) | Plan completo del proyecto |
| [`docs/presentacion.md`](docs/presentacion.md) | Láminas y guion de la presentación (4 minutos) |

## Cómo correrlo en local

Requisitos: Docker, Python 3.11 con [uv](https://docs.astral.sh/uv/) y Node.js 20 o superior.

### 1. Variables de entorno y base de datos

```bash
cp .env.example .env          # y llenar los valores (el archivo .env nunca se sube)
docker compose up -d db       # PostgreSQL + pgvector en el puerto 5434
```

Variables que debes definir en `.env` (la lista completa y sus valores por defecto están en [`.env.example`](.env.example)):

| Variable | Para qué sirve |
|---|---|
| `JWT_SECRET` | Obligatoria: sin ella el backend no arranca. Genera una con `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
| `SEED_PASSWORD` y `SEED_ADMIN_PASSWORD` | Contraseñas de las cuentas de demo y del admin (8 a 128 caracteres, distintas entre sí). Solo las usa el script de datos semilla |
| `LLM_PROVIDER` | Proveedor del chatbot: `ollama` (por defecto, para desarrollo local), `gemini` (necesita `GEMINI_API_KEY`), `groq` (necesita `GROQ_API_KEY`; sus embeddings van por Gemini) o `fake` (sin red, para pruebas y CI) |
| `LLM_MAX_LLAMADAS_DIA` | Tope diario opcional de llamadas al LLM; vacío = sin tope. Con el modelo por defecto (`gemini-3.5-flash-lite`) el cupo gratis es de 500 por día y 15 por minuto; se recomienda `400` para dejar margen a las pruebas previas a la demo y a los reintentos |
| `PROXIES_CONFIABLES` | Proxies delante del backend para leer la IP real en el límite del chat (0 en local) |
| `CLOUDINARY_URL` | Opcional: si está vacía, las fotos se guardan en `backend/uploads/` |

**Un solo worker.** El límite por IP y el tope diario del chat (RN-84 y RN-91) cuentan en la memoria de cada proceso. El backend debe correr con un solo worker (`uvicorn` sin `--workers`, o `--workers 1`); con varios, cada uno llevaría su propia cuenta y el límite real se multiplicaría.

### 2. Backend

```bash
cd backend
uv sync
uv run alembic upgrade head
uv run python -m app.scripts.seed          # datos de demo: 5 usuarios y 30 anuncios (se puede repetir)
uv run python -m app.scripts.reindexar     # embeddings del catálogo para el chat (se puede repetir)
uv run uvicorn app.main:app --reload       # http://localhost:8000/docs
```

Las cuentas de demo son `admin@example.com`, `vendedor1@example.com`, `vendedor2@example.com`, `vendedor3@example.com` y `comprador@example.com`; los vendedores y el comprador usan `SEED_PASSWORD` y el admin usa `SEED_ADMIN_PASSWORD`. Corre `reindexar` después de cargar la semilla y cada vez que cambies de `LLM_PROVIDER`: sin embeddings el chat sigue funcionando, pero ordena por los anuncios más recientes en lugar de por similitud.

### 3. Frontend

```bash
cd frontend
npm install
npm run dev                                # http://localhost:5173
```

### Pruebas

```bash
cd backend  && uv run ruff check . && uv run pytest   # lint y pruebas del backend (base marketplace_test)
cd frontend && npm run lint && npm test               # lint y pruebas del frontend
cd frontend && npm run e2e                             # pruebas E2E con Playwright
```

`npm run e2e` usa una base aparte (`marketplace_e2e`, configurable con `E2E_DATABASE_URL`; su nombre debe terminar en `_e2e`). Antes de correr los 5 flujos crea la base si falta, aplica las migraciones, carga la semilla y reindexa, todo con `LLM_PROVIDER=fake`, y levanta el backend y Vite. La primera vez instala el navegador con `npx playwright install chromium`. Con el CI, cada Pull Request corre el lint y las pruebas del backend y del frontend, y las E2E.
