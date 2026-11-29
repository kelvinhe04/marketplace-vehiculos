# Marketplace de Vehículos con IA

[![CI](https://github.com/kelvinhe04/marketplace-vehiculos/actions/workflows/ci.yml/badge.svg)](https://github.com/kelvinhe04/marketplace-vehiculos/actions/workflows/ci.yml)

Plataforma web de marketplace de vehículos nuevos y usados. Los vendedores publican y administran sus anuncios; los compradores buscan, filtran y comparan modelos por marca, año, precio, kilometraje y características; un administrador modera las publicaciones. Incluye un **chatbot asistente (RAG)** que recomienda y compara vehículos usando solo los datos reales del catálogo, con protección contra prompt injection.

Proyecto final de **Tópicos Especiales II** (UTP, FISC, grupo 1GS-242, II semestre 2026): *¿Cómo podemos utilizar IA con multiagentes para acelerar el ciclo completo de desarrollo de software sin sacrificar calidad?*

> Estado: en desarrollo. Ver el avance en [Issues](../../issues) y [Pull Requests](../../pulls).

## Stack

| Parte | Tecnología |
|---|---|
| Frontend | React + Vite + TypeScript, Tailwind CSS |
| Backend | FastAPI (Python 3.11), SQLAlchemy, Alembic |
| Base de datos | PostgreSQL + pgvector |
| Imágenes | Cloudinary |
| LLM del chatbot | Intercambiable: Gemini API, Ollama (local) o Groq |
| CI | GitHub Actions |

## Cómo se desarrolla

El proyecto sigue **ODD → SDD → desarrollo con un equipo de agentes de IA**:

1. **ODD (Outcome-Driven Development):** cada funcionalidad aporta a un outcome medible (`specs/outcome.md`).
2. **SDD (Spec-Driven Development):** antes de programar se escribe la spec en `specs/`.
3. **Multiagente:** el director (humano) dirige; el orquestador (Claude Code) reparte el trabajo entre 5 agentes con roles: `analista`, `backend-dev`, `frontend-dev`, `qa-tester` y `revisor` (`specs/agents.md`).
4. **Git:** un issue por tarea, una rama por issue, Pull Request con CI y revisión. Los commits de los agentes llevan el trailer `Agente:`; el merge lo hace siempre el director.

## Documentación

| Documento | Contenido |
|---|---|
| [`specs/outcome.md`](specs/outcome.md) | Problema, outcomes, alcance y criterios de éxito |
| [`specs/architecture.md`](specs/architecture.md) | Diagrama y decisiones de arquitectura |
| [`specs/agents.md`](specs/agents.md) | Equipo de agentes, roles y flujo |
| [`specs/ai-log.md`](specs/ai-log.md) | AI Development Log |
| [`CHANGELOG.md`](CHANGELOG.md) | Historial de cambios |
| [`docs/plan.md`](docs/plan.md) | Plan completo del proyecto |

## Cómo correrlo en local

Requisitos: Docker, Python 3.11 con [uv](https://docs.astral.sh/uv/) y Node.js 20 o superior.

```bash
cp .env.example .env          # y llenar los valores
docker compose up -d db       # PostgreSQL + pgvector en el puerto 5434
```

Las instrucciones del backend y del frontend se agregan con los issues #2 y #3.
