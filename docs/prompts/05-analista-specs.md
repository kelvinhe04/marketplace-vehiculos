# Prompt — issue #5 — agente `analista` (Opus 5.5)

Enviado por el orquestador el 29/11/2026. Versión resumida: se omitieron rutas locales. Se ejecutó en paralelo con `backend-dev` (#2) y `frontend-dev` (#3), en un worktree de git aparte.

---

Actúas como el agente `analista`. Lee tus instrucciones de rol (`.claude/agents/analista.md`), `CLAUDE.md`, `specs/outcome.md`, `specs/architecture.md` y `docs/plan.md`.

## Tarea: issue #5 — modelo de datos, reglas de negocio, contrato de API y criterios de aceptación

Escribe en `specs/`:

1. `data-model.md`: tablas, columnas, relaciones, índices y diagrama entidad-relación en Mermaid.
2. `business-rules.md`: reglas numeradas `RN-n`, con la máquina de estados del anuncio.
3. `api.md`: convenciones y cada endpoint (método, ruta, quién lo llama, request, response y errores), agrupados por issue.
4. `acceptance-criteria.md`: una sección por issue #6 a #19 con outcome, historia y criterios `CA-<issue>.<n>` en formato Dado / Cuando / Entonces, comprobables con pruebas, incluidos errores y permisos.

## Decisiones del orquestador que la spec debe respetar

- **Convenciones de API:** prefijo `/api`; JSON en español y snake_case; errores `{"detail": "..."}` con 400, 401, 403, 404, 409, 422 y 429; JWT Bearer; paginación `{items, total, page, page_size, pages}`; precios en dólares enteros.
- **Modelo de datos:** `usuarios`, `anuncios`, `fotos` y `anuncio_embeddings` (vector de 768 dimensiones).
- **Estados del anuncio:** pendiente, aprobado, rechazado, pausado y retirado. Solo lo aprobado de vendedores activos es público.
- **Roles:** comprador, vendedor y admin. Solo el dueño edita su anuncio y el admin modera.
- **Validaciones** de año, precio, kilometraje, descripción, características y fotos.
- **Endpoints** de auth, anuncios, catálogo, detalle, comparador, vendedor, admin y chat.
- **Chat RAG:**
  1. Validar el mensaje.
  2. Aplicar el guardrail de entrada.
  3. Extraer filtros con reglas deterministas.
  4. Recuperar hasta 5 anuncios aprobados por filtros y similitud.
  5. Sin resultados, responder sin llamar al LLM.
  6. Una sola llamada al LLM con datos delimitados.
  7. Aplicar el guardrail de salida, que solo deja citar los anuncios recuperados.
- **Guardrails:** detección de inyección en español e inglés, límite de 10 mensajes por minuto, prompt de sistema fijo, validación de la salida y respaldo armado sin LLM.
- **Capa de LLM:** proveedores `gemini`, `ollama`, `groq` y `fake`, elegidos con `LLM_PROVIDER`.
- **Datos semilla:** 1 admin, 3 vendedores, 1 comprador y unos 30 anuncios con ilustraciones propias.
- **E2E:** buscar, publicar y aprobar, comparar, chatear y bloquear un prompt injection.

Al terminar, verifica que los 4 archivos sean consistentes entre sí y entrega un informe con los archivos escritos, las decisiones propias y las preguntas para el director.
