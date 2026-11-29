# Historial de cambios

Todos los cambios importantes del proyecto se registran aquí, con el issue que los originó. El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/).

## [Sin publicar]

### Agregado

- Registro, login y `/me` con JWT, roles comprador / vendedor / admin, rutas protegidas por rol en el frontend y mensajes de validación en español (#6).
- Specs del sistema: modelo de datos, reglas de negocio, contrato de API y criterios de aceptación (#5).
- CI con GitHub Actions: lint, migraciones y pruebas del backend con PostgreSQL + pgvector; lint, pruebas y build del frontend (#4).
- Estructura del frontend: React + Vite + TypeScript, Tailwind, React Router, layout, componentes base y cliente HTTP (#3).
- Estructura del backend: FastAPI, SQLAlchemy, Alembic, pgvector y pruebas con base de datos aparte (#2).
- Configuración del repositorio: `CLAUDE.md`, equipo de 5 agentes en `.claude/agents/`, bloqueo del merge para los agentes, Playwright MCP, plantillas de issue y PR, base de datos de desarrollo con Docker y specs base (`outcome`, `architecture`, `agents`, `ai-log`) (#1).

### Cambiado

- El bloqueo del merge para los agentes cubre Bash, PowerShell, `gh api` y el `push` a `main`; la protección de `main` también aplica al administrador (#1).
