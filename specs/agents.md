# Spec — Equipo de agentes

El proyecto se construye con un equipo de agentes de IA (multiagente) dirigido por el humano.

## Modalidad

**Jerárquica con flujo secuencial por issue.** El director (humano) da las instrucciones; el orquestador (sesión principal de Claude Code) reparte el trabajo entre agentes especialistas. Solo `backend-dev` y `frontend-dev` pueden trabajar en paralelo, porque tocan carpetas distintas.

```
Director (humano)
 └── Orquestador: Claude Code                         [Opus 5.5]
      ├── analista      → specs, README, CHANGELOG     [Sonnet 5.5]
      ├── backend-dev   → API FastAPI                  [Sonnet 5.5]
      ├── frontend-dev  → pantallas React              [Sonnet 5.5]
      ├── qa-tester     → pruebas (Playwright MCP)     [Haiku 5.5]
      └── revisor       → code review y seguridad      [Sonnet 5.5]
```

## Roles

| Agente | Archivo | Fases | Herramientas | Modelo |
|---|---|---|---|---|
| `analista` | `.claude/agents/analista.md` | Requerimientos, backlog, arquitectura, documentación | Leer y escribir archivos, sin terminal | Sonnet 5.5 |
| `backend-dev` | `.claude/agents/backend-dev.md` | Desarrollo (backend) | Todas | Sonnet 5.5 |
| `frontend-dev` | `.claude/agents/frontend-dev.md` | UX/UI, desarrollo (frontend) | Todas | Sonnet 5.5 |
| `qa-tester` | `.claude/agents/qa-tester.md` | Testing | Todas + Playwright MCP | Haiku 5.5 |
| `revisor` | `.claude/agents/revisor.md` | Code review y seguridad | Leer archivos y terminal, sin editar | Sonnet 5.5 |

**Por qué esos modelos:** al inicio `analista` y `revisor` usaban Opus. El 29/11 el director los bajó a Sonnet y al `qa-tester` a Haiku para reducir el gasto de tokens: Sonnet cuesta la mitad por token que Opus y Haiku es el más barato, suficiente para escribir y correr pruebas.

## Cómo se comunican

- El orquestador le da a cada agente una tarea con instrucciones. El agente trabaja con su propio contexto y, al terminar, devuelve un informe al orquestador.
- Los agentes no hablan entre ellos: todo pasa por el orquestador.
- Comparten los archivos del repositorio: las specs de `specs/` son el contrato común entre agentes.

## Flujo de un issue

1. `analista` escribe o actualiza la spec del issue.
2. `backend-dev` y `frontend-dev` implementan según la spec.
3. `qa-tester` escribe y corre las pruebas de los criterios de aceptación.
4. El orquestador hace un commit por agente (trailer `Agente:`) y abre el Pull Request.
5. `revisor` revisa el diff y publica sus hallazgos como comentario en el PR.
6. El orquestador hace el merge cuando el CI está en verde (decisión del director del 29/11). Los demás agentes no hacen merge.

## MCP

El agente `qa-tester` usa **Playwright MCP** (`.mcp.json`) para controlar un navegador real: recorre los criterios de aceptación sobre la app corriendo en local, guarda capturas en `docs/evidencias/img/` y, a partir del recorrido, escribe las pruebas E2E que corren en el CI.

## Identificar el trabajo de cada uno

```bash
# Commits con el agente que los hizo (los que no tienen agente son del director)
git log --format="%h %s | %(trailers:key=Agente,valueonly,separator=%x2C)"
```
