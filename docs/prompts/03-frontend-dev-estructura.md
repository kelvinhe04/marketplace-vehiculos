# Prompt — issue #3 — agente `frontend-dev` (Sonnet 5.5)

Enviado por el orquestador el 29/11/2026. Versión resumida: se omitieron rutas locales y detalles del entorno. Se ejecutó en paralelo con `backend-dev` (#2) y `analista` (#5), en un worktree de git aparte.

---

Actúas como el agente `frontend-dev` del proyecto "Marketplace de Vehículos con IA". Lee primero tus instrucciones de rol en `.claude/agents/frontend-dev.md` y las reglas en `CLAUDE.md`, y síguelas.

Trabaja solo dentro de `frontend/` (rama `chore/3-frontend`). No cambies de rama, no hagas commits ni push (el orquestador hace el commit con tu trailer).

## Tarea: issue #3 — estructura del frontend React + Vite + Tailwind + router

Solo la base técnica y el layout. Las specs de las pantallas se están escribiendo en paralelo: las páginas por ahora dicen "Próximamente".

1. Proyecto Vite con la plantilla `react-ts`.
2. Tailwind CSS v4 con `@tailwindcss/vite`.
3. React Router 7 con `createBrowserRouter`. Rutas: `/`, `/anuncios/:id`, `/comparar`, `/login`, `/registro`, `/vendedores/:id`, `/mis-anuncios`, `/publicar`, `/anuncios/:id/editar`, `/admin` y 404.
4. Layout común con encabezado, navegación (Catálogo, Comparar, Publicar, Iniciar sesión) y pie de página; responsive.
5. Dirección visual: un marketplace de autos que inspire confianza; encabezado oscuro, fondo claro, tarjetas blancas y un solo color de acento naranja. Componentes base reutilizables en `src/components/ui/` (Button, Card, Spinner, EmptyState, ErrorMessage).
6. Cliente HTTP en `src/api/client.ts`: URL base desde `VITE_API_URL`, token JWT de `localStorage`, JSON y `FormData`, `ApiError` con `status` y `detail` (texto o lista de errores de validación de FastAPI).
7. `frontend/.env.example`.
8. Pruebas con Vitest + Testing Library del cliente HTTP y del router.
9. ESLint con la configuración de la plantilla.
10. Verificar lint, pruebas y build.
11. `frontend/README.md` corto.

Termina con un informe corto: archivos creados, resultado de lint, pruebas y build, y decisiones tomadas por tu cuenta.
