# Frontend — Marketplace de Vehículos

React + Vite + TypeScript, Tailwind CSS v4 y React Router 7. Pruebas con Vitest y Testing Library.

## Instalar y correr

Requiere Node 20.19 o superior (probado con Node 24 y npm 11).

```bash
cd frontend
npm install
cp .env.example .env     # opcional: solo si la API no está en http://localhost:8000/api
npm run dev              # http://localhost:5173
```

El backend debe estar corriendo para que las pantallas que piden datos funcionen (ver el `README.md` de la raíz).

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo con recarga en caliente |
| `npm run build` | Revisa los tipos con `tsc` y genera `dist/` |
| `npm run preview` | Sirve `dist/` para probar el build |
| `npm run lint` | ESLint (configuración plana en `eslint.config.js`) |
| `npm test` | Corre las pruebas una vez (`vitest run`) |
| `npm run test:watch` | Pruebas en modo vigilancia |

## Variables de entorno

Las variables de Vite deben empezar con `VITE_`. Se definen en `frontend/.env` (no se sube al repositorio); `.env.example` es la plantilla.

| Variable | Por defecto | Descripción |
|---|---|---|
| `VITE_API_URL` | `http://localhost:8000/api` | URL base de la API del backend |

## Estructura

```
frontend/
├── index.html
├── vite.config.ts            # Vite + Tailwind + configuración de Vitest
├── src/
│   ├── main.tsx              # Punto de entrada: crea el router y lo monta
│   ├── routes.tsx            # Todas las rutas (se prueban con createMemoryRouter)
│   ├── index.css             # Tailwind y estilos base
│   ├── api/
│   │   ├── client.ts         # Cliente HTTP: get, post, put, patch, del, upload, ApiError, onUnauthorized
│   │   └── types.ts          # Tipos de las respuestas de la API (Usuario, AuthRespuesta…)
│   ├── auth/                 # Sesión: AuthProvider, useAuth y ProtectedRoute (rutas por rol)
│   ├── components/
│   │   ├── Layout.tsx        # Encabezado, navegación, pie de página
│   │   ├── PlaceholderPage.tsx
│   │   └── ui/               # Button, Card, Spinner, EmptyState, ErrorMessage, TextField
│   ├── pages/                # Una pantalla por archivo
│   ├── lib/                  # Utilidades pequeñas (cx)
│   └── test/setup.ts         # Configuración de las pruebas (jest-dom)
└── public/                   # Archivos estáticos (favicon)
```

Las pruebas viven junto al código que prueban (`*.test.ts` y `*.test.tsx`).

## Rutas

| Ruta | Pantalla |
|---|---|
| `/` | Catálogo |
| `/anuncios/:id` | Detalle del anuncio |
| `/anuncios/:id/editar` | Editar anuncio |
| `/comparar` | Comparador |
| `/login` | Iniciar sesión |
| `/registro` | Crear cuenta |
| `/vendedores/:id` | Perfil del vendedor |
| `/mis-anuncios` | Mis anuncios |
| `/publicar` | Publicar anuncio |
| `/admin` | Panel de administración |
| cualquier otra | Página 404 |

`/publicar`, `/anuncios/:id/editar` y `/mis-anuncios` son solo para vendedores y `/admin` para administradores (`<ProtectedRoute rol="…">` en `src/routes.tsx`): sin sesión llevan a `/login` y, tras iniciar sesión, vuelven a la página pedida; con otro rol muestran «No tienes permiso para ver esta página.».

`/login` y `/registro` ya están construidas. Las demás pantallas son marcadores que dicen «Próximamente»; cada issue de pantalla reemplaza su archivo en `src/pages/`.

## Cliente HTTP

Todas las llamadas al backend pasan por `src/api/client.ts`; no se usa `fetch` suelto en los componentes.

```ts
import { get, post, upload, ApiError } from '../api/client'

const anuncios = await get<Anuncio[]>('/anuncios', { params: { marca: 'Toyota' } })
await post('/auth/login', { email, password })
await upload('/anuncios/1/fotos', formData)   // FormData: no fija Content-Type
```

- Agrega `Authorization: Bearer <token>` si hay un token en `localStorage` (clave `marketplace.token`; `{ anonymous: true }` lo omite).
- `onUnauthorized(oyente)` avisa cuando una petición **con token** recibe 401; `AuthProvider` lo usa para cerrar la sesión e ir a `/login`.
- Las respuestas 204 devuelven `undefined`.
- Si la respuesta no es OK lanza `ApiError` con `status` y `detail` (texto en español del backend; en errores de validación de FastAPI se usa el `msg` del primer error). Si no hay conexión, `status` es `0`.

## Diseño

Encabezado oscuro (`slate-900`), fondo claro (`slate-50`), tarjetas blancas con borde redondeado y sombra suave, y un solo color de acento, naranja, para las acciones principales. Usa los componentes de `src/components/ui/` en las pantallas nuevas.

## Sesión

`AuthProvider` (en la ruta raíz de `src/routes.tsx`) guarda el usuario actual; las pantallas lo leen con `useAuth()`:

```ts
const { usuario, cargando, login, registro, logout } = useAuth()
```

- Al cargar la página, si hay token llama a `GET /auth/me` (`cargando` es `true` mientras tanto).
- Si una petición con token recibe 401, borra el token y navega a `/login` con el aviso «Tu sesión expiró. Inicia sesión de nuevo.».
- `logout()` borra el token y navega a `/`.
