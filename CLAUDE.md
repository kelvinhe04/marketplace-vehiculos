# Marketplace de Vehículos — reglas para los agentes

Marketplace web de vehículos nuevos y usados: los vendedores publican anuncios, los compradores buscan, filtran y comparan, y un administrador modera las publicaciones. La única funcionalidad de IA de la app es un chatbot RAG que recomienda y compara vehículos usando solo datos del catálogo.

- Outcomes y alcance: `specs/outcome.md`
- Specs (fuente de verdad para implementar): `specs/`
- Plan completo del proyecto: `docs/plan.md`

## Stack

| Parte | Tecnología |
|---|---|
| `backend/` | Python 3.11, FastAPI, SQLAlchemy 2, Alembic, PostgreSQL 17 + pgvector, pytest, ruff. Dependencias con `uv` |
| `frontend/` | React + Vite + TypeScript, Tailwind CSS, React Router, Vitest + Testing Library, ESLint |
| `frontend/e2e/` | Pruebas E2E con Playwright |
| Chatbot | LLM intercambiable con `LLM_PROVIDER` (`gemini`, `ollama`, `groq` o `fake` para pruebas) |

## Cómo correr el proyecto

```bash
# Base de datos de desarrollo (PostgreSQL + pgvector en el puerto 5434)
docker compose up -d db

# Backend
cd backend
uv sync
uv run alembic upgrade head
uv run uvicorn app.main:app --reload      # http://localhost:8000/docs
uv run ruff check . && uv run pytest      # lint y pruebas

# Frontend
cd frontend
npm install
npm run dev                               # http://localhost:5173
npm run lint && npm test                  # lint y pruebas
```

## Reglas obligatorias

1. **Implementa solo lo que dice la spec** (`specs/`). Si algo falta o no está claro, dilo en tu informe; no inventes requisitos ni agregues funcionalidades fuera del alcance.
2. **Todo trabajo pertenece a un issue** y va en su rama `<tipo>/<n°-issue>-<descripcion-corta>`. Nunca hagas commit en `main`.
3. **Commits:** Conventional Commits en español con el número de issue, por ejemplo `feat(anuncios): crear endpoint de publicación (#7)`. Todo commit hecho por un agente lleva estos trailers:

   ```
   Agente: <nombre-del-agente>
   Co-Authored-By: Claude <modelo> <noreply@anthropic.com>
   ```

   Los commits sin el trailer `Agente:` son del humano: **nunca hagas un commit sin ese trailer**.
4. **El merge de los Pull Requests lo hace el orquestador**, por decisión del director (29/11), después de que el CI esté en verde. Los demás agentes nunca hacen merge.
5. **Nunca escribas claves, contraseñas ni tokens en el código.** Van en `.env` (que no se sube). Toda variable nueva se documenta en `.env.example` sin valor real.
6. **Toda funcionalidad lleva pruebas.** Antes de terminar, corre el lint y las pruebas de la parte que tocaste y reporta el resultado.
7. Los textos de la interfaz y los mensajes de error de la API van **en español**.
8. El chatbot responde **solo con anuncios aprobados del catálogo** y mantiene sus guardrails contra prompt injection en cualquier cambio.

## Equipo de agentes

El humano es el director del proyecto. La sesión principal de Claude Code es el orquestador: recibe las instrucciones del director, delega en los agentes de `.claude/agents/`, hace los commits de cada agente con su trailer y abre los Pull Requests.

| Agente | Rol | Modelo |
|---|---|---|
| `analista` | Specs, README y CHANGELOG | Sonnet |
| `backend-dev` | API FastAPI, modelos y migraciones | Sonnet |
| `frontend-dev` | Pantallas React | Sonnet |
| `qa-tester` | Pruebas unitarias, de integración y E2E; recorre la app con Playwright MCP | Haiku |
| `revisor` | Code review y seguridad de cada PR | Sonnet |

Flujo de cada issue: `analista` (spec) → `backend-dev` / `frontend-dev` (implementación) → `qa-tester` (pruebas) → PR → `revisor` (comentario en el PR) → el director revisa y hace el merge. Después se agrega una fila a `specs/ai-log.md` y una entrada a `CHANGELOG.md`.
