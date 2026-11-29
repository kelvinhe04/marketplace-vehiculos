# AI Development Log

Registro de cada intervención relevante de la IA en el proyecto: qué se le pidió, qué generó y qué corrigió o decidió el director (humano). Se agrega una fila por cada issue o decisión importante, **en el momento**, no al final.

- **Agente:** quién hizo el trabajo (`orquestador`, `analista`, `backend-dev`, `frontend-dev`, `qa-tester`, `revisor`). En la fase de planificación, antes de crear los agentes, se trabajó solo con la sesión principal de Claude Code.
- **Qué corregí o decidí yo:** lo llena el director. Si dice _pendiente_, falta que el director lo complete al revisar el PR.
- Las capturas van en `docs/evidencias/img/` y los prompts importantes en `docs/prompts/`.

| # | Fecha | Issue / PR | Etapa | Agente | Qué le pedí (resumen) | Qué generó la IA | Qué corregí o decidí yo y por qué | Resultado |
|---|---|---|---|---|---|---|---|---|
| 1 | 26/11 | — | Idea y arquitectura | Claude Code | Redactar el problema / outcome del tema aprobado y el diagrama de arquitectura de alto nivel | `Outcome.md` y un diagrama que incluía n8n, un servidor MCP y una franja con el ciclo de desarrollo | Quité n8n, MCP y la franja del ciclo de desarrollo: añadían complejidad y no estaban en lo que pidió el profesor | `specs/outcome.md`, `docs/arquitectura/diagrama-v1.png` |
| 2 | 26–28/11 | — | Requerimientos | Claude Code | Qué funcionalidades de IA tendría la app | Opciones: chatbot RAG, generador de anuncios, moderación con IA y motor de precios | Dejé solo el chatbot RAG, con guardrails contra prompt injection, para que el alcance cupiera en dos semanas | `specs/outcome.md` (alcance) |
| 3 | 28/11 | — | Planificación | Claude Code | Plan del proyecto con ODD, SDD, issues y una rama por issue | `docs/plan.md` v1: outcomes O1–O7, backlog de 21 issues, flujo de Git y cuadro de evidencias | _pendiente_ | `docs/plan.md` |
| 4 | 28/11 | — | Planificación | Claude Code | Ajustar el plan al PDF del profesor; yo creía que bastaba con un solo agente | Recomendó un equipo de 5 agentes con roles, specs con los nombres del PDF, trailer `Agente:` en los commits y merge commit en vez de squash | Acepté el equipo multiagente; pedí agregar MCP (Playwright MCP para el `qa-tester`) y decidí que el merge de los PR lo hago siempre yo, nunca un agente | `docs/plan.md` v2, `specs/agents.md` |
| 5 | 28/11 | — | Planificación | Claude Code | Qué modelo usaría cada agente | Opus 5.5 para `analista` y `revisor`; Sonnet 5.5 para `backend-dev`, `frontend-dev` y `qa-tester` | Lo acepté sin cambios | `specs/agents.md` |
| 6 | 29/11 | #1 | Configuración | `orquestador` | Empezar el desarrollo; el merge lo hago yo cuando me avise | Repositorio, 21 issues con milestones y etiquetas, `CLAUDE.md`, los 5 agentes, `.claude/settings.json`, `.mcp.json`, plantillas y specs base | _pendiente_ | PR del issue #1 |
