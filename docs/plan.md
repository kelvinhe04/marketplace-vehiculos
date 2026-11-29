# Plan del Proyecto Final — Marketplace de Vehículos con IA

> **Estado:** v2 (28 nov 2026), ajustado al PDF del profesor (`DSaIA-ProyectoFinal-1GS242.pdf`).
>
> **Tema aprobado:** plataforma web de marketplace de vehículos nuevos y usados, donde los vendedores publican y administran anuncios y los compradores buscan, filtran y comparan modelos por marca, año, precio, kilometraje y características. Incluye perfiles de vendedores y un panel administrativo para gestionar las publicaciones.
>
> **Única funcionalidad nueva con IA en la app:** un chatbot asistente (RAG) que recomienda y compara vehículos usando solo los datos reales del catálogo.
>
> **Multiagentes:** el PDF pide construir el proyecto con un equipo de agentes de IA, cada uno con un rol, y yo como director (sección 5). Los agentes trabajan en el **proceso de desarrollo**, no dentro de la app, así que la arquitectura de la app no cambia. Lo mismo con **MCP**: lo usa el agente `qa-tester` (Playwright MCP) para probar la app en el navegador (sección 5.4).

---

## 1. Fechas, calificación y entregables

### 1.1 Fechas clave

| Fecha | Hito |
|---|---|
| **Mié 2 dic 2026** | Entrega Fase 2 por chat de Teams: texto del Outcome (`specs/outcome.md`) e imagen del diagrama de arquitectura |
| 3 dic – 13 dic 2026 | Fase 3: desarrollo del proyecto con el equipo de agentes (asesoría por chat de Teams) |
| **Lun 14 dic 2026, 5:30 p. m.** | Entrega en la asignación "Proyecto Final" de MS Teams (ver nota) |
| **Lun 14 dic 2026, 6:30 p. m.** | Presentación final — salón 3-418, puntual (se toma asistencia) |

> **Nota sobre la entrega:** el PDF dice "máximo el 16 de diciembre a las 5:30 p. m.", pero la asignación de Teams vence el **14 dic a las 5:30 p. m.** y **se cierra a las 8:30 p. m.** de ese mismo día. Se toma el 14 dic como fecha límite. La asignación permite varias entregas: se puede subir antes y volver a subir. Confirmar con el profesor.

### 1.2 Calificación

`Calificación final = 40 % (Repo / Issues / Commits + Specs + Aplicación + Temas aplicados) + 60 % (Presentación + Respuestas a dudas)`

La presentación y las respuestas pesan más que el código. Hay que poder explicar cada decisión, sobre todo cómo se usaron los agentes: responder mal resta puntos.

### 1.3 Entregables (sección "Entregar" del PDF)

| Entregable | Dónde queda | Issue |
|---|---|---|
| Repositorio Git con ramas | GitHub, una rama por issue | #1 |
| Issues | GitHub Issues, con outcome y criterios de aceptación | todos |
| Commits identificables (humano / agente) | Los commits de agentes llevan los trailers `Agente:` y `Co-Authored-By:` (sección 4.2) | todos |
| PRs (humano y/o agente) | Un PR por issue: lo abre el orquestador con la sección "Uso de IA", el `revisor` comenta sus hallazgos y yo reviso y hago el merge | todos |
| Pruebas automatizadas | GitHub Actions en cada PR + E2E con Playwright | #4, #19 |
| Pruebas unitarias | pytest (backend) y Vitest (frontend) | cada feature |
| Historial de cambios | `CHANGELOG.md`, actualizado en cada PR | todos |
| Modelo de datos | `specs/data-model.md`, con diagrama entidad-relación | #5 |
| Diagrama de arquitectura (final) | `specs/architecture.md`, con la v1 y la v2 | #21 |
| README | `README.md` | #1, #21 |
| AI Development Log | `specs/ai-log.md` | todos |
| Specs | Carpeta `specs/` (sección 2.2) | #1, #5 y cada feature |

---

## 2. Metodología: ODD → SDD → Desarrollo con agentes

El proyecto se trabaja como en un equipo real. Cada funcionalidad sigue el mismo ciclo:

```
ODD: Outcome  →  SDD: Spec  →  Issue  →  Rama  →  Implementación (agentes)  →  Pruebas  →  Pull Request  →  Revisión  →  Merge  →  AI Log
```

### 2.1 ODD — Outcome-Driven Development

Primero se define **qué resultado debe obtener el usuario** y **cómo se mide**. Ninguna funcionalidad se programa si no aporta a un outcome.

| ID | Usuario | Outcome | Indicador de éxito |
|---|---|---|---|
| O1 | Comprador | Encuentra un vehículo que le sirve en minutos | Búsqueda con filtros responde en < 2 s |
| O2 | Comprador | Compara modelos antes de decidir | Comparación lado a lado de hasta 3 vehículos |
| O3 | Comprador | Recibe recomendaciones en lenguaje natural | El chatbot solo responde con vehículos que existen en el catálogo (0 inventados en las pruebas) |
| O4 | Vendedor | Publica un anuncio completo rápidamente | Publicación con fotos en < 5 min |
| O5 | Vendedor | Administra sus publicaciones en un solo lugar | Puede crear, editar, pausar y eliminar desde su perfil |
| O6 | Administrador | Mantiene el marketplace confiable | Puede aprobar, rechazar o retirar anuncios desde el panel |
| O7 | Todos | La IA es segura de usar | Intentos de prompt injection bloqueados en las pruebas |

### 2.2 SDD — Spec-Driven Development

Antes de implementar se escribe la **especificación** en `specs/`: la redacta el agente `analista` y la reviso yo. Los agentes implementan **a partir de la spec**, no de una idea suelta. Si algo cambia durante el desarrollo, primero se actualiza la spec.

Las specs usan los nombres que pide el PDF:

| Archivo | Contenido |
|---|---|
| `specs/outcome.md` | Problema, outcomes O1–O7 e indicadores |
| `specs/architecture.md` | Diagrama original (v1) y final (v2), tecnologías y decisiones |
| `specs/data-model.md` | Tablas, relaciones y diagrama entidad-relación |
| `specs/business-rules.md` | Reglas del negocio (por ejemplo: quién puede editar un anuncio, estados de un anuncio, máximo 3 vehículos en el comparador, el chatbot solo usa anuncios del catálogo) |
| `specs/api.md` | Contrato de cada endpoint: método, ruta, request, response y errores |
| `specs/acceptance-criteria.md` | Historia de usuario y criterios de aceptación de cada issue |
| `specs/ai-log.md` | AI Development Log (sección 6) |
| `specs/agents.md` | Equipo de agentes: roles, herramientas y flujo (sección 5) |

Cada issue agrega o actualiza su parte **antes** de programar: sus criterios en `acceptance-criteria.md`, sus endpoints en `api.md` y sus reglas en `business-rules.md`.

**Formato de cada issue en `acceptance-criteria.md`:**

```markdown
## #8 — Catálogo con filtros

- Outcome: O1
- Historia: Como comprador, quiero filtrar por marca, año, precio y kilometraje, para encontrar rápido un vehículo que me sirva.

### Criterios de aceptación
- [ ] Dado <contexto>, cuando <acción>, entonces <resultado>.
- [ ] ...

### Fuera de alcance
- ...
```

---

## 3. Arquitectura y tecnologías

Diagrama: `docs/arquitectura/diagrama-v1.png` (v1, la que se entrega en la Fase 2). Si algo cambia durante el desarrollo, se hará una **v2** para el documento final, como permitió el profesor. La presentación debe mostrar las dos.

| Capa | Tecnología | Notas |
|---|---|---|
| Frontend | React + Vite (+ Tailwind CSS) | Catálogo, filtros, comparador, publicar, perfil de vendedor, panel admin y chat |
| Backend | FastAPI (Python) | API REST, auth JWT con roles comprador / vendedor / admin |
| Base de datos | PostgreSQL + pgvector | Neon o Supabase (plan gratis). Los embeddings del catálogo se guardan en pgvector |
| Imágenes | Cloudinary (plan gratis) | Fotos de los anuncios |
| LLM del chatbot | **Intercambiable** con `LLM_PROVIDER` | Gemini API (principal), Ollama (local, para desarrollo) y Groq (respaldo) |
| Embeddings | Gemini Embedding | Siempre el mismo modelo, para indexar y para consultar |
| Despliegue | Vercel (frontend) + Render (backend) | El backend gratis de Render se duerme tras 15 min sin tráfico |
| CI | GitHub Actions | Lint + pruebas (pytest y Vitest) en cada Pull Request |

### 3.1 Límites del plan gratis de Gemini (vistos en AI Studio, 26 nov 2026)

- Modelos de chat Flash (`gemini-2.5-flash`, `gemini-2.5-flash-lite`, `gemini-3.8-flash`): **20 peticiones por día** cada uno.
- `Gemini Embedding 1` y `2`: 100 por minuto y **1,000 por día**.

**Regla:** durante el desarrollo se usa **Ollama** (`LLM_PROVIDER=ollama`) para no gastar el cupo de Gemini. Gemini se reserva para las pruebas finales y la presentación.

### 3.2 Variables de entorno (`.env`, nunca se sube al repo)

```env
DATABASE_URL=
JWT_SECRET=
LLM_PROVIDER=ollama        # ollama | gemini | groq
GEMINI_API_KEY=
GEMINI_CHAT_MODEL=gemini-2.5-flash
GEMINI_EMBEDDING_MODEL=
GROQ_API_KEY=
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_CHAT_MODEL=
CLOUDINARY_URL=
FRONTEND_URL=http://localhost:5173
```

El repo tendrá un `.env.example` con los nombres de las variables, pero sin valores.

---

## 4. Flujo de trabajo con Git y GitHub (issues y ramas por issue)

### 4.1 Reglas

1. **Todo trabajo nace de un issue.** Cada issue tiene outcome relacionado, historia de usuario y criterios de aceptación.
2. **Una rama por issue**, creada desde `main` actualizado.
3. **No se hace commit directo a `main`.** Todo entra por Pull Request.
4. Cada PR cierra su issue (`Closes #N`) y debe tener **CI en verde** y **mi revisión** antes del merge.
5. Merge con **merge commit** (no squash), para que el historial conserve cada commit del humano y de los agentes y se vean las ramas. Después se borra la rama.
6. **El merge lo hago yo, nunca un agente.** Los agentes abren el PR, pero no pueden hacer merge: `.claude/settings.json` les bloquea `gh pr merge`, el merge por `gh api` y el `push` a `main`, tanto en Bash como en PowerShell. Antes del merge dejo un comentario en el PR con lo que revisé y corregí.
7. **Protección de `main` en GitHub:** exigir PR y CI en verde, también para el administrador (`enforce_admins`), porque los agentes usan mi cuenta. Sin aprobaciones obligatorias: los PR se abren con mi cuenta y GitHub no deja aprobar un PR propio.

`.claude/settings.json` del repo:

```json
{
  "permissions": {
    "deny": [
      "Bash(gh pr merge*)", "Bash(gh *pr merge*)", "Bash(gh api *merge*)", "Bash(git *push*main)",
      "PowerShell(gh pr merge*)", "PowerShell(gh *pr merge*)", "PowerShell(gh api *merge*)", "PowerShell(git *push*main)"
    ]
  }
}
```

Es una barrera contra errores, no contra mala intención: la protección de `main` en GitHub es la que de verdad impide un `push` directo.

### 4.2 Convenciones

| Elemento | Formato | Ejemplo |
|---|---|---|
| Rama | `<tipo>/<n°-issue>-<descripcion-corta>` | `feat/8-catalogo-filtros` |
| Tipos de rama | `feat`, `fix`, `docs`, `test`, `chore`, `refactor` | `fix/15-error-subida-fotos` |
| Commit | Conventional Commits + n° de issue | `feat(anuncios): crear endpoint de publicación (#7)` |
| Commit hecho por un agente | Trailers `Agente: <nombre>` y `Co-Authored-By:` | Ver abajo |
| Commit hecho por mí | Sin trailers | `fix(catalogo): corregir filtro de precio generado por IA (#8)` |
| PR | Título igual al issue + `Closes #N` | `feat: catálogo con filtros — Closes #8` |

Commit de un agente:

```bash
git commit -m "feat(catalogo): filtros por marca, año, precio y km (#8)" \
  --trailer "Agente: backend-dev" \
  --trailer "Co-Authored-By: Claude <noreply@anthropic.com>"
```

Para ver quién hizo cada commit (sirve como evidencia en la presentación; los commits sin agente son míos):

```bash
git log --format="%h %s | %(trailers:key=Agente,valueonly,separator=%x2C)"
```

### 4.3 Ciclo de cada issue (paso a paso)

```bash
# 1. Actualizar main y crear la rama del issue
git checkout main && git pull
git checkout -b feat/8-catalogo-filtros

# 2. analista: escribe la parte del issue en specs/ (criterios, API, reglas) → yo la reviso
# 3. backend-dev / frontend-dev: implementan según la spec → yo reviso y corrijo
# 4. qa-tester: escribe las pruebas de los criterios de aceptación y las corre
# 5. Commits pequeños; los de agentes llevan sus trailers (4.2)

# 6. El orquestador sube la rama y abre el Pull Request con la plantilla llena
git push -u origin feat/8-catalogo-filtros
gh pr create --title "feat: catálogo con filtros" --body "Closes #8 ..."

# 7. revisor: revisa el diff y publica sus hallazgos como comentario en el PR
#    → yo decido qué hallazgos se corrigen
# 8. Yo: reviso el PR, comento lo que revisé y corregí, y con el CI en verde hago el merge
#    (botón "Merge pull request" en GitHub, o desde mi terminal):
gh pr merge --merge --delete-branch
# 9. Agregar la fila al AI Development Log (specs/ai-log.md) y la entrada al CHANGELOG.md
```

### 4.4 Organización en GitHub

- **Labels:** `feature`, `bug`, `docs`, `test`, `ia`, `backend`, `frontend`, `infra`.
- **Milestones:** M0 Configuración · M1 Núcleo del marketplace · M2 Chatbot IA · M3 Calidad, despliegue y entrega.
- **GitHub Projects (tablero Kanban):** columnas `Backlog → En progreso → En revisión → Hecho`.
- **Plantillas** en `.github/`: issue de funcionalidad, issue de bug y Pull Request (con la sección "Uso de IA").

---

## 5. Equipo multiagente

### 5.1 Cómo funciona

- **Modalidad:** jerárquica (un orquestador que delega en agentes especialistas), con un flujo secuencial por issue: spec → implementación → pruebas → revisión. Solo `backend-dev` y `frontend-dev` pueden trabajar en paralelo.
- **Yo soy el director del proyecto:** decido qué se hace, asigno cada tarea, reviso el trabajo de cada agente, corrijo y apruebo cada PR.
- **Orquestador:** la sesión principal de Claude Code. Recibe mis instrucciones y delega en el agente que corresponde.
- **Agentes:** subagentes de Claude Code definidos en `.claude/agents/`, un archivo Markdown por rol. Cada uno tiene su propio prompt de sistema, sus herramientas permitidas y su propio contexto, separado del resto.

```
Yo (director del proyecto)
 └── Claude Code (orquestador)                         [Opus 5.5]
      ├── analista      → specs, README, CHANGELOG     [Opus 5.5]
      ├── backend-dev   → API FastAPI                  [Sonnet 5.5]
      ├── frontend-dev  → pantallas React              [Sonnet 5.5]
      ├── qa-tester     → pruebas (Playwright MCP)     [Sonnet 5.5]
      └── revisor       → code review y seguridad      [Opus 5.5]
```

**Cómo se comunican:**

- El orquestador le da a cada agente una tarea con instrucciones. El agente no ve mi conversación con el orquestador: solo la tarea que recibe y los archivos del repo. Al terminar, le devuelve un informe al orquestador.
- Los agentes no hablan entre ellos: todo pasa por el orquestador, y yo veo cada resultado antes del siguiente paso.
- Lo que sí comparten son los archivos del repo: el `analista` deja la spec en `specs/` y los demás la leen. Por eso las specs son el contrato común entre agentes.

**Secuencial o en paralelo:** casi todo es secuencial, porque cada paso necesita el anterior (no se puede probar código que todavía no existe). Lo único que puede ir en paralelo es `backend-dev` y `frontend-dev` en el mismo issue, cuando el contrato de la API ya está en `specs/api.md`, porque trabajan en carpetas distintas (`backend/` y `frontend/`).

Ejemplo con el issue #8:

```
Yo: "Implementa el issue #8"
 └─► Orquestador
      1. analista        → escribe los criterios y la API del #8 en specs/
                         ← "Listo: 5 criterios y 1 endpoint"         (yo reviso la spec)
      2. backend-dev   ┐ → implementan en paralelo, cada uno en su carpeta
         frontend-dev  ┘ ← "Listo: GET /vehiculos con filtros" / "Listo: pantalla del catálogo"
      3. qa-tester       → pruebas + recorrido en el navegador con Playwright MCP
                         ← "12 pruebas, 1 falla: filtro de precio"
      4. backend-dev     → corrige la falla
      5. revisor         → revisa el diff del PR
                         ← "2 hallazgos"                              (yo decido cuáles se corrigen)
Yo: apruebo el PR y hago el merge
```

### 5.2 Roles

| Agente | Fases del ciclo | Qué hace | Herramientas | Modelo | Qué reviso yo |
|---|---|---|---|---|---|
| `analista` | Requerimientos, backlog, arquitectura | Redacta specs, historias, criterios de aceptación, reglas de negocio, contrato de API y modelo de datos; mantiene README y CHANGELOG | Leer y escribir archivos, sin terminal | Opus 5.5 (`opus`) | Que la spec cumpla el outcome y el alcance |
| `backend-dev` | Desarrollo | Implementa endpoints FastAPI, modelos y migraciones | Todas | Sonnet 5.5 (`sonnet`) | Lógica, seguridad y que cumpla la spec |
| `frontend-dev` | UX/UI, desarrollo | Implementa las pantallas React | Todas | Sonnet 5.5 (`sonnet`) | Usabilidad y que coincida con la spec |
| `qa-tester` | Testing | Escribe pruebas unitarias, de integración y E2E a partir de los criterios de aceptación, y las corre. Recorre los flujos en el navegador con Playwright MCP | Todas + Playwright MCP | Sonnet 5.5 (`sonnet`) | Que las pruebas validen los criterios |
| `revisor` | Code review | Revisa el diff de cada PR: bugs, incumplimientos de la spec, vulnerabilidades, claves expuestas y prompt injection. Solo reporta, no edita | Leer archivos y terminal, sin editar | Opus 5.5 (`opus`) | Decido qué hallazgos se corrigen |

**Por qué esos modelos.** El modelo va en el campo `model` de cada agente; si no se pone, el agente usa el mismo modelo que la sesión principal.

- **Opus 5.5** para `analista` y `revisor`: son las tareas que más razonamiento piden (decidir qué construir y encontrar errores) y escriben poco texto.
- **Sonnet 5.5** para `backend-dev`, `frontend-dev` y `qa-tester`: son los que más código escriben. Sonnet es el modelo de Anthropic para programar en el día a día: es más rápido y cuesta la mitad por token que Opus, así que el límite de uso rinde más.
- El `revisor` (Opus) revisa código escrito por otro modelo (Sonnet), así que da una segunda opinión independiente.
- No se usan Haiku 5.5 (el más barato, para tareas simples) ni Fable 5.2 (el más potente, el doble de caro que Opus): ninguno hace falta para este proyecto.

**No confundir con el LLM del chatbot:** los agentes (Claude, en la nube) construyen el proyecto; el chatbot dentro de la app usa Gemini (nube), Ollama (local) o Groq (sección 3). Así el proyecto combina IA en la nube y local, como permite el PDF.

### 5.3 Ejemplo de archivo de agente (`.claude/agents/revisor.md`)

```markdown
---
name: revisor
description: Revisa el diff de un PR antes del merge buscando bugs, incumplimientos de la spec, vulnerabilidades y prompt injection. Úsalo cuando las pruebas del issue estén en verde.
tools: Read, Grep, Glob, Bash
model: opus
---

Eres el revisor de código y seguridad del Marketplace de Vehículos.

1. Lee la parte del issue en specs/ y el diff con `git diff main...HEAD`.
2. Busca bugs, incumplimientos de la spec, validaciones faltantes, claves en el código,
   consultas SQL inseguras y, en el chatbot, formas de saltarse los guardrails (prompt injection).
3. No modifiques archivos. Usa la terminal solo para leer (git diff, git log), correr pruebas
   y comentar el PR.
4. Ordena los hallazgos por gravedad (archivo y línea, problema y cómo corregirlo), publícalos
   como comentario en el PR con `gh pr comment` y devuélvelos en tu informe.
```

Los otros cuatro agentes siguen el mismo formato.

### 5.4 MCP (Model Context Protocol)

El PDF pide usar MCP si se integra con tecnología relacionada con IA generativa. Se usa en el proceso de desarrollo, no dentro de la app, así que el diagrama de arquitectura no cambia.

- **Servidor:** Playwright MCP. Le permite al agente controlar un navegador real: abrir páginas, hacer clic, llenar formularios y tomar capturas.
- **Quién lo usa:** el agente `qa-tester`.
- **Para qué:**
  1. Recorre en el navegador los criterios de aceptación de cada issue, con la app corriendo en local (por ejemplo: filtrar por marca, comparar 3 vehículos, intentar un prompt injection en el chat).
  2. Guarda capturas como evidencia en `docs/evidencias/img/`.
  3. Con lo que recorrió, escribe la prueba E2E de Playwright que después corre en el CI (issue #19). El CI no usa MCP: corre esas pruebas como código.
- **Configuración** en `.mcp.json`, en la raíz del repo (se sube al repo para que quede como evidencia):

```json
{
  "mcpServers": {
    "playwright": {
      "command": "npx",
      "args": ["@playwright/mcp@latest"]
    }
  }
}
```

### 5.5 Cómo se usan

- **Explícito:** "Usa el agente `analista` para escribir los criterios de aceptación del issue #8".
- **Automático:** el orquestador elige el agente según el campo `description` de cada archivo.
- El comando `/agents` de Claude Code lista, crea y edita los agentes.

### 5.6 Archivo `CLAUDE.md` del repositorio

El repo tendrá un `CLAUDE.md` con las reglas para todos los agentes: stack, estructura de carpetas, convenciones de commits y ramas, "implementar solo lo que dice la spec", "los commits de agentes llevan el trailer `Agente:`", "no escribir claves en el código" y cómo correr las pruebas.

---

## 6. AI Development Log y evidencia de uso de IA

El PDF pide un **AI Development Log** (también como spec `ai-log`) y que los commits y PRs muestren qué hizo el humano y qué hizo cada agente. Es el mismo cuadro de los proyectos 1 y 2: "la IA hizo esto, yo corregí esto".

### 6.1 AI Development Log (`specs/ai-log.md`)

| # | Fecha | Issue / PR | Etapa | Agente | Qué le pedí (prompt resumido) | Qué generó la IA | Qué corregí yo y por qué | Resultado (commit / captura) |
|---|---|---|---|---|---|---|---|---|
| 1 | 03/12 | #5 / PR #20 | SDD | `analista` | "Escribe el modelo de datos según los outcomes O4 y O6" | Modelo con 4 tablas y criterios de aceptación | Agregué el campo `estado` al anuncio (pendiente / aprobado / retirado), que faltaba para el panel admin | `a1b2c3d` · `img/01-spec.png` |

(Fila de ejemplo. Se llena una fila por cada intervención relevante de un agente.)

### 6.2 Evidencia en el repositorio

- **Commits:** los de agentes llevan los trailers `Agente:` y `Co-Authored-By:`; mis correcciones van en commits aparte, sin trailers, con mensajes como `fix(...): corregir validación generada por IA`.
- **Pull Requests:** cada PR indica su autor (humano o agente) y tiene una sección **"Uso de IA"**.
- **Specs** en `specs/`: muestran el SDD antes de cada implementación.
- **Historial de cambios** en `CHANGELOG.md`.
- **Capturas** en `docs/evidencias/img/`: prompts, respuestas de los agentes, resultados y las capturas que toma el `qa-tester` con Playwright MCP.
- **Prompts importantes** en `docs/prompts/`.

### 6.3 Plantilla de Pull Request (`.github/pull_request_template.md`)

```markdown
## Qué hace este PR
Closes #

## Spec
specs/acceptance-criteria.md#...

## Uso de IA
- **Autor del PR:** humano / agente (`<nombre>`)
- **Agentes que participaron:**
- **Qué generó la IA:**
- **Qué corregí yo y por qué:**

## Checklist
- [ ] Cumple los criterios de aceptación de la spec
- [ ] Pruebas agregadas y en verde
- [ ] Revisado por el agente `revisor` y por mí
- [ ] Sin claves ni datos sensibles en el código
- [ ] Fila agregada en specs/ai-log.md y entrada en CHANGELOG.md
```

---

## 7. Backlog de issues

### M0 — Configuración

| # | Issue | Outcome | Tipo |
|---|---|---|---|
| 1 | Crear el repositorio: README, `CHANGELOG.md`, `.gitignore`, `.env.example`, `CLAUDE.md`, los 5 agentes en `.claude/agents/`, `.mcp.json` con Playwright MCP, `.claude/settings.json` (bloquea el merge a los agentes), esqueleto de `specs/`, plantillas de issue y PR, protección de `main` (PR y CI obligatorios) | — | chore |
| 2 | Estructura del backend FastAPI + conexión a PostgreSQL con pgvector + migraciones (Alembic) | — | chore |
| 3 | Estructura del frontend React + Vite + Tailwind + router | — | chore |
| 4 | CI con GitHub Actions (lint + pruebas de backend y frontend) | O7 | chore |

### M1 — Núcleo del marketplace

| # | Issue | Outcome | Tipo |
|---|---|---|---|
| 5 | Modelo de datos y reglas de negocio: `specs/data-model.md` (con diagrama ER) y `specs/business-rules.md` | O1–O6 | docs |
| 6 | Registro, login y roles (JWT: comprador / vendedor / admin) | O4–O6 | feature |
| 7 | Publicar, editar, pausar y eliminar anuncios + subida de fotos a Cloudinary | O4, O5 | feature |
| 8 | Catálogo con búsqueda, filtros (marca, año, precio, km, características) y paginación | O1 | feature |
| 9 | Página de detalle del anuncio | O1 | feature |
| 10 | Comparador de hasta 3 vehículos lado a lado | O2 | feature |
| 11 | Perfil de vendedor (público + "mis anuncios") | O5 | feature |
| 12 | Panel administrativo: aprobar, rechazar y retirar anuncios; gestionar usuarios | O6 | feature |
| 13 | Datos semilla (seed) de vehículos para la demo | O1 | chore |

### M2 — Chatbot IA

| # | Issue | Outcome | Tipo |
|---|---|---|---|
| 14 | Capa de LLM intercambiable (Gemini / Ollama / Groq) con `LLM_PROVIDER` | O3 | feature |
| 15 | Embeddings del catálogo en pgvector (al crear o editar un anuncio + script de reindexación) | O3 | feature |
| 16 | Endpoint `/chat` con RAG: recupera anuncios relevantes y responde solo con datos del catálogo, citando los anuncios | O3 | feature |
| 17 | Guardrails contra prompt injection + pruebas con ataques conocidos | O7 | feature |
| 18 | Interfaz del chat en el frontend | O3 | feature |

### M3 — Calidad, despliegue y entrega

| # | Issue | Outcome | Tipo |
|---|---|---|---|
| 19 | Pruebas E2E de los flujos principales (Playwright) | O1–O6 | test |
| 20 | Despliegue: frontend en Vercel, backend en Render, base de datos en Neon o Supabase | — | chore |
| 21 | Documentación final: README, diagrama v2 en `specs/architecture.md`, AI Development Log completo, CHANGELOG y presentación | — | docs |

---

## 8. Cronograma

| Fechas | Trabajo | Issues |
|---|---|---|
| 28 nov – 2 dic | Enviar la Fase 2 (Outcome + diagrama). Crear el repo, los agentes y la configuración base | #1 – #4 |
| 3 – 5 dic | Modelo de datos, auth, anuncios y catálogo | #5 – #9 |
| 6 – 8 dic | Comparador, perfil de vendedor, panel admin y datos semilla | #10 – #13 |
| 9 – 11 dic | Chatbot: capa de LLM, embeddings, RAG, guardrails y UI | #14 – #18 |
| 12 – 13 dic | Pruebas E2E, despliegue, documentación y ensayo de la presentación | #19 – #21 |
| **14 dic** | **Entrega en Teams antes de las 5:30 p. m. y presentación a las 6:30 p. m.** | — |

---

## 9. Definición de "Hecho" (Definition of Done)

Un issue está terminado cuando:

- [ ] Cumple todos los criterios de aceptación de su spec.
- [ ] Tiene pruebas automáticas y el CI está en verde.
- [ ] Pasó por revisión (agente `revisor` + yo).
- [ ] Se hizo merge a `main` por Pull Request (merge commit) y se borró la rama.
- [ ] Tiene su fila en el AI Development Log y su entrada en el CHANGELOG.

---

## 10. Presentación (máx. 4 minutos)

Máximo 5 láminas + demo en vivo (aprox. 2 min de láminas y 2 min de demo). Después, preguntas del profesor y los compañeros.

| Lámina | Contenido | Lo pide el PDF |
|---|---|---|
| 1 | Problema en una línea + arquitectura original (v1) y final (v2) | Diagramas de arquitectura |
| 2 | Equipo multiagente: roles, flujo de un issue y MCP | Tema central del proyecto (multiagentes y MCP) |
| 3 | Specs (SDD) + modelo de datos | 2 de los 4 elementos de "Entregar" |
| 4 | Commits identificables humano / agente (con issues y PRs) + pruebas automatizadas con CI en verde | 2 de los 4 elementos de "Entregar" |
| 5 | AI Development Log: qué hizo cada agente y qué corregí yo | AI Development Log |
| — | Demo: buscar con filtros, comparar y preguntarle al chatbot (incluido un intento de prompt injection bloqueado) | Demo |

---

## 11. Riesgos y cómo mitigarlos

| Riesgo | Mitigación |
|---|---|
| Se agota el cupo diario de Gemini (20 peticiones de chat) | Desarrollar con Ollama; usar Gemini solo para las pruebas finales y la demo |
| El backend de Render tarda ~1 min en despertar o la demo falla en vivo | Abrir la app unos minutos antes de presentar y tener un video corto de la demo como respaldo |
| La base de datos gratis de Render expira a los 30 días | Usar Neon o Supabase |
| El chatbot inventa vehículos (alucinaciones) | RAG estricto: responder solo con los anuncios recuperados y citarlos |
| Prompt injection en el chat | Guardrails, prompt de sistema fijo y pruebas con ataques conocidos |
| Exponer claves de API | `.env` en `.gitignore`, solo `.env.example` en el repo; rotar cualquier clave que se haya compartido |
| No saber explicar el uso de agentes en las preguntas (60 % de la nota) | Usar los agentes de verdad en cada issue y llenar el AI Log al momento, no al final |
| Poco tiempo (2 semanas) | Priorizar M1 y M2; el despliegue (#20) se puede reducir a una demo local si hace falta |

---

## 12. Pendiente

- [ ] Enviar la Fase 2 por Teams antes del **2 dic** (texto de `specs/outcome.md` + `docs/arquitectura/diagrama-v1.png`).
- [x] Leer el PDF del profesor y ajustar este plan (28 nov).
- [ ] Confirmar con el profesor la fecha de entrega (Teams: 14 dic, 5:30 p. m.; PDF: 16 dic, 5:30 p. m.).
- [ ] Crear el repositorio en GitHub, los 5 agentes y los issues del backlog.
- [ ] Rotar la API key de Gemini que se compartió en el chat y guardar la nueva solo en `.env`.
- [ ] Verificar los planes gratis de Neon/Supabase y Cloudinary antes de usarlos.
