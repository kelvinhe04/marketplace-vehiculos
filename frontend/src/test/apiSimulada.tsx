/**
 * Utilidades de las pruebas de interfaz: simulan la API (`fetch`) y montan la app con sus rutas.
 * Cada archivo de pruebas llama a `instalarApiSimulada()` en su nivel superior.
 */
import { render, screen } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, vi } from 'vitest'
import type { Rol, Usuario } from '../api/types'
import { routes } from '../routes'

/** Clave de `localStorage` del token, tal como la fija la spec (convenciones de interfaz). */
export const TOKEN = 'marketplace.token'

export const fetchMock = vi.fn<typeof fetch>()

/** Reemplaza `fetch` por un simulacro y vacía `localStorage` antes de cada prueba. */
export function instalarApiSimulada() {
  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
    localStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })
}

export function usuario(rol: Rol, nombre = 'Ana Castillo'): Usuario {
  return {
    id: 1,
    nombre,
    email: 'ana@example.com',
    telefono: null,
    rol,
    activo: true,
    creado_en: '2026-12-03T15:20:00Z',
  }
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/** Respuesta de login o registro exitoso. */
export function conSesion(rol: Rol, token = 'tok-1', nombre = 'Ana Castillo', status = 200) {
  return () =>
    json({ access_token: token, token_type: 'bearer', usuario: usuario(rol, nombre) }, status)
}

/** Simula la API: responde según el método y la ruta (sin `/api`), por ejemplo `POST /auth/login`. */
export function simularApi(respuestas: Record<string, () => Response>) {
  fetchMock.mockImplementation((url, init) => {
    const ruta = new URL(String(url)).pathname.replace(/^\/api/, '')
    const respuesta = respuestas[`${init?.method ?? 'GET'} ${ruta}`]
    return Promise.resolve(
      respuesta ? respuesta() : json({ detail: 'Recurso no encontrado.' }, 404),
    )
  })
}

/** Llamadas hechas a una ruta de la API (sin `/api`), por ejemplo `llamadasA('GET', '/auth/me')`. */
export function llamadasA(metodo: string, ruta: string) {
  return fetchMock.mock.calls.filter(
    ([url, init]) =>
      init?.method === metodo && new URL(String(url)).pathname.replace(/^\/api/, '') === ruta,
  )
}

/**
 * Monta la app en la ruta indicada y devuelve el router para leer la ubicación.
 * Con `state`, la entrada inicial lleva ese estado de navegación (como si otra página
 * hubiera navegado ahí con `navigate(path, { state })`); en ese caso `path` no lleva query.
 */
export function renderAt(path: string, state?: unknown) {
  const entrada = state === undefined ? path : { pathname: path, state }
  const router = createMemoryRouter(routes, { initialEntries: [entrada] })
  const vista = render(<RouterProvider router={router} />)
  return Object.assign(router, { desmontar: vista.unmount })
}

/** Encabezado principal de la app. */
export function menuPrincipal() {
  return screen.getByRole('navigation', { name: 'Principal' })
}

/** Rellena y envía el formulario de `/login`. */
export async function enviarLogin(user: UserEvent, email = 'ana@example.com', password = 'una-clave-segura') {
  await user.type(screen.getByLabelText('Email'), email)
  await user.type(screen.getByLabelText('Contraseña'), password)
  await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
}
