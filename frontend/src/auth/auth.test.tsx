import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TOKEN_KEY, get } from '../api/client'
import type { Rol, Usuario } from '../api/types'
import { routes } from '../routes'
import { AVISO_SESION_EXPIRADA } from './AuthProvider'

const fetchMock = vi.fn<typeof fetch>()

function usuario(rol: Rol, nombre = 'Ana Castillo'): Usuario {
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

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/** Simula la API: responde según el método y la ruta (sin `/api`). */
function simularApi(respuestas: Record<string, () => Response>) {
  fetchMock.mockImplementation((url, init) => {
    const ruta = new URL(String(url)).pathname.replace(/^\/api/, '')
    const respuesta = respuestas[`${init?.method ?? 'GET'} ${ruta}`]
    return Promise.resolve(respuesta ? respuesta() : json({ detail: 'Recurso no encontrado.' }, 404))
  })
}

function llamadasA(metodo: string, ruta: string) {
  return fetchMock.mock.calls.filter(
    ([url, init]) =>
      init?.method === metodo && new URL(String(url)).pathname.replace(/^\/api/, '') === ruta,
  )
}

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  return router
}

function nav() {
  return screen.getByRole('navigation', { name: 'Principal' })
}

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('registro', () => {
  it('crea la cuenta de un vendedor, guarda el token y va a /mis-anuncios', async () => {
    simularApi({
      'POST /auth/registro': () =>
        json({ access_token: 'tok-1', token_type: 'bearer', usuario: usuario('vendedor') }, 201),
    })
    const router = renderAt('/registro')
    const user = userEvent.setup()

    await user.type(screen.getByLabelText('Nombre'), 'Ana Castillo')
    await user.type(screen.getByLabelText('Email'), 'ana@example.com')
    await user.type(screen.getByLabelText('Contraseña'), 'una-clave-segura')
    await user.click(screen.getByRole('radio', { name: 'Vendedor' }))
    await user.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Mis anuncios' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/mis-anuncios')
    expect(localStorage.getItem(TOKEN_KEY)).toBe('tok-1')
    expect(within(nav()).getByText('Ana Castillo')).toBeInTheDocument()

    const [, init] = llamadasA('POST', '/auth/registro')[0]
    expect(JSON.parse(String(init?.body))).toEqual({
      nombre: 'Ana Castillo',
      email: 'ana@example.com',
      password: 'una-clave-segura',
      telefono: null,
      rol: 'vendedor',
    })
  })

  it('un comprador va a / después de registrarse', async () => {
    simularApi({
      'POST /auth/registro': () =>
        json({ access_token: 'tok-1', token_type: 'bearer', usuario: usuario('comprador') }, 201),
    })
    const router = renderAt('/registro')
    const user = userEvent.setup()

    await user.type(screen.getByLabelText('Nombre'), 'Ana Castillo')
    await user.type(screen.getByLabelText('Email'), 'ana@example.com')
    await user.type(screen.getByLabelText('Contraseña'), 'una-clave-segura')
    await user.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Catálogo' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
  })

  it('valida los campos antes de llamar a la API', async () => {
    renderAt('/registro')
    const user = userEvent.setup()

    await user.type(screen.getByLabelText('Contraseña'), '1234567')
    await user.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    expect(screen.getByText('La contraseña debe tener al menos 8 caracteres.')).toBeInTheDocument()
    expect(screen.getAllByText('Este campo es obligatorio.')).toHaveLength(2)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('muestra el error 409 y conserva los datos escritos', async () => {
    simularApi({
      'POST /auth/registro': () => json({ detail: 'Ya existe una cuenta con ese email.' }, 409),
    })
    renderAt('/registro')
    const user = userEvent.setup()

    await user.type(screen.getByLabelText('Nombre'), 'Ana Castillo')
    await user.type(screen.getByLabelText('Email'), 'ana@example.com')
    await user.type(screen.getByLabelText('Contraseña'), 'una-clave-segura')
    await user.type(screen.getByLabelText('Teléfono (opcional)'), '+507 6000-1111')
    await user.click(screen.getByRole('radio', { name: 'Vendedor' }))
    await user.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    expect(await screen.findByText('Ya existe una cuenta con ese email.')).toBeInTheDocument()
    expect(screen.getByLabelText('Nombre')).toHaveValue('Ana Castillo')
    expect(screen.getByLabelText('Email')).toHaveValue('ana@example.com')
    expect(screen.getByLabelText('Contraseña')).toHaveValue('una-clave-segura')
    expect(screen.getByLabelText('Teléfono (opcional)')).toHaveValue('+507 6000-1111')
    expect(screen.getByRole('radio', { name: 'Vendedor' })).toBeChecked()
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
  })
})

describe('login', () => {
  async function iniciarSesion(rol: Rol) {
    simularApi({
      'POST /auth/login': () =>
        json({ access_token: 'tok-2', token_type: 'bearer', usuario: usuario(rol) }),
    })
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Email'), 'ana@example.com')
    await user.type(screen.getByLabelText('Contraseña'), 'una-clave-segura')
    await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
  }

  it.each([
    ['admin', '/admin'],
    ['vendedor', '/mis-anuncios'],
    ['comprador', '/'],
  ] as const)('un %s sin página pedida va a %s', async (rol, destino) => {
    const router = renderAt('/login')

    await iniciarSesion(rol)

    await waitFor(() => expect(router.state.location.pathname).toBe(destino))
    expect(localStorage.getItem(TOKEN_KEY)).toBe('tok-2')
  })

  it('vuelve a la página protegida que se pidió sin sesión', async () => {
    const router = renderAt('/anuncios/5/editar')
    expect(await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument()

    await iniciarSesion('vendedor')

    expect(await screen.findByRole('heading', { level: 1, name: 'Editar anuncio' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/anuncios/5/editar')
  })

  it('muestra el detail de la API cuando responde 401 o 403', async () => {
    renderAt('/login')
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Email'), 'ana@example.com')
    await user.type(screen.getByLabelText('Contraseña'), 'mala-clave')

    simularApi({
      'POST /auth/login': () => json({ detail: 'Email o contraseña incorrectos.' }, 401),
    })
    await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Email o contraseña incorrectos.')

    simularApi({
      'POST /auth/login': () =>
        json({ detail: 'Tu cuenta está desactivada. Contacta al administrador.' }, 403),
    })
    await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
    expect(await screen.findByText('Tu cuenta está desactivada. Contacta al administrador.')).toBeInTheDocument()
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
  })
})

describe('encabezado y roles', () => {
  async function conSesion(rol: Rol, path = '/') {
    localStorage.setItem(TOKEN_KEY, 'tok-3')
    simularApi({ 'GET /auth/me': () => json(usuario(rol)) })
    const router = renderAt(path)
    await within(nav()).findByText('Ana Castillo')
    return router
  }

  it.each([
    ['comprador', [], ['Mis anuncios', 'Publicar', 'Panel admin']],
    ['vendedor', ['Mis anuncios', 'Publicar'], ['Panel admin']],
    ['admin', ['Panel admin'], ['Mis anuncios', 'Publicar']],
  ] as const)('un %s ve los enlaces de su rol', async (rol, visibles, ocultos) => {
    await conSesion(rol)

    const menu = nav()
    for (const name of ['Catálogo', 'Comparar', ...visibles]) {
      expect(within(menu).getByRole('link', { name })).toBeInTheDocument()
    }
    for (const name of ocultos) {
      expect(within(menu).queryByRole('link', { name })).not.toBeInTheDocument()
    }
    expect(within(menu).getByRole('button', { name: 'Cerrar sesión' })).toBeInTheDocument()
    expect(within(menu).queryByRole('link', { name: 'Iniciar sesión' })).not.toBeInTheDocument()
    expect(within(menu).queryByRole('link', { name: 'Registrarse' })).not.toBeInTheDocument()
  })

  it.each([
    ['comprador', '/publicar'],
    ['comprador', '/mis-anuncios'],
    ['comprador', '/admin'],
    ['vendedor', '/admin'],
    ['admin', '/publicar'],
  ] as const)('un %s en %s ve el aviso de falta de permiso', async (rol, path) => {
    await conSesion(rol, path)

    expect(screen.getByText('No tienes permiso para ver esta página.')).toBeInTheDocument()
    expect(screen.queryByText('Próximamente')).not.toBeInTheDocument()
  })

  it.each([
    ['vendedor', '/publicar', 'Publicar anuncio'],
    ['vendedor', '/mis-anuncios', 'Mis anuncios'],
    ['vendedor', '/anuncios/5/editar', 'Editar anuncio'],
    ['admin', '/admin', 'Panel de administración'],
  ] as const)('un %s puede abrir %s', async (rol, path, titulo) => {
    await conSesion(rol, path)

    expect(screen.getByRole('heading', { level: 1, name: titulo })).toBeInTheDocument()
    expect(screen.getByText('Próximamente')).toBeInTheDocument()
  })

  it('cerrar sesión borra el token y vuelve a / aunque se esté en una página protegida', async () => {
    const router = await conSesion('vendedor', '/mis-anuncios')
    const user = userEvent.setup()

    await user.click(within(nav()).getByRole('button', { name: 'Cerrar sesión' }))

    expect(await within(nav()).findByRole('link', { name: 'Iniciar sesión' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
    expect(within(nav()).queryByText('Ana Castillo')).not.toBeInTheDocument()
  })
})

describe('sesión guardada', () => {
  it('al cargar con token llama a /auth/me con el token y mantiene la sesión', async () => {
    localStorage.setItem(TOKEN_KEY, 'tok-4')
    simularApi({ 'GET /auth/me': () => json(usuario('comprador')) })

    renderAt('/')

    expect(await within(nav()).findByText('Ana Castillo')).toBeInTheDocument()
    const llamadas = llamadasA('GET', '/auth/me')
    expect(llamadas).toHaveLength(1)
    expect(llamadas[0][1]?.headers).toMatchObject({ Authorization: 'Bearer tok-4' })
  })

  it('no muestra el login ni redirige mientras comprueba el token de una página protegida', async () => {
    localStorage.setItem(TOKEN_KEY, 'tok-4')
    simularApi({ 'GET /auth/me': () => json(usuario('vendedor')) })

    const router = renderAt('/mis-anuncios')

    expect(screen.getByRole('status')).toHaveTextContent('Cargando…')
    expect(await screen.findByRole('heading', { level: 1, name: 'Mis anuncios' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/mis-anuncios')
  })

  it('si /auth/me responde 401, borra el token y avisa que la sesión expiró', async () => {
    localStorage.setItem(TOKEN_KEY, 'tok-vencido')
    simularApi({
      'GET /auth/me': () => json({ detail: 'Sesión inválida o expirada.' }, 401),
    })

    const router = renderAt('/mis-anuncios')

    expect(await screen.findByText(AVISO_SESION_EXPIRADA)).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
    expect(within(nav()).getByRole('link', { name: 'Iniciar sesión' })).toBeInTheDocument()
  })

  it('una petición con token que recibe 401 cierra la sesión y lleva a /login', async () => {
    localStorage.setItem(TOKEN_KEY, 'tok-5')
    simularApi({
      'GET /auth/me': () => json(usuario('vendedor')),
      'GET /me/anuncios': () => json({ detail: 'Sesión inválida o expirada.' }, 401),
    })
    const router = renderAt('/mis-anuncios')
    await within(nav()).findByText('Ana Castillo')

    await act(async () => {
      await get('/me/anuncios').catch(() => undefined)
    })

    expect(await screen.findByText(AVISO_SESION_EXPIRADA)).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
    expect(within(nav()).getByRole('link', { name: 'Iniciar sesión' })).toBeInTheDocument()
    expect(within(nav()).queryByText('Ana Castillo')).not.toBeInTheDocument()
  })

  it('un 401 de una sesión anterior no cierra la sesión nueva', async () => {
    localStorage.setItem(TOKEN_KEY, 'tok-viejo')
    let resolverViejo: (respuesta: Response) => void = () => undefined
    simularApi({ 'GET /auth/me': () => json(usuario('comprador')) })
    renderAt('/')
    await within(nav()).findByText('Ana Castillo')

    // Una petición con el token viejo queda en vuelo...
    fetchMock.mockImplementationOnce(
      () => new Promise<Response>((resolver) => (resolverViejo = resolver)),
    )
    const enVuelo = get('/algo').catch(() => undefined)
    // ...mientras se guarda un token nuevo (otra sesión).
    localStorage.setItem(TOKEN_KEY, 'tok-nuevo')
    resolverViejo(json({ detail: 'Sesión inválida o expirada.' }, 401))
    await act(async () => {
      await enVuelo
    })

    expect(localStorage.getItem(TOKEN_KEY)).toBe('tok-nuevo')
    expect(screen.queryByText(AVISO_SESION_EXPIRADA)).not.toBeInTheDocument()
    expect(within(nav()).getByText('Ana Castillo')).toBeInTheDocument()
  })
})
