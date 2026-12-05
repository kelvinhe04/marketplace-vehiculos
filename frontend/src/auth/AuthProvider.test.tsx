/** Pruebas de la sesión (token vencido y recarga de la página) — criterios CA-6.25 y CA-6.26. */
import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { get } from '../api/client'
import { CLAVE_COMPARADOR } from '../lib/comparador'
import {
  TOKEN,
  conSesion,
  enviarLogin,
  fetchMock,
  instalarApiSimulada,
  json,
  llamadasA,
  menuPrincipal,
  renderAt,
  simularApi,
  usuario,
} from '../test/apiSimulada'

instalarApiSimulada()

const SESION_EXPIRO = 'Tu sesión expiró. Inicia sesión de nuevo.'

describe('CA-6.25 token expirado durante el uso', () => {
  it('CA-6.25 una petición con token que recibe 401 cierra la sesión y lleva a /login con el aviso', async () => {
    localStorage.setItem(TOKEN, 'tok-5')
    simularApi({
      'GET /auth/me': () => json(usuario('vendedor')),
      'GET /me/anuncios': () => json({ detail: 'Sesión inválida o expirada.' }, 401),
    })
    const router = renderAt('/mis-anuncios')
    await within(menuPrincipal()).findByText('Ana Castillo')

    await act(async () => {
      await get('/me/anuncios').catch(() => undefined)
    })

    expect(await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument()
    expect(screen.getByText(SESION_EXPIRO)).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
    expect(localStorage.getItem(TOKEN)).toBeNull()
    expect(within(menuPrincipal()).getByRole('link', { name: 'Iniciar sesión' })).toBeInTheDocument()
    expect(within(menuPrincipal()).queryByText('Ana Castillo')).not.toBeInTheDocument()
  })

  it('CA-6.25 desde una página pública también cierra la sesión y lleva a /login', async () => {
    localStorage.setItem(TOKEN, 'tok-5')
    simularApi({
      'GET /auth/me': () => json(usuario('comprador')),
      'GET /anuncios': () => json({ detail: 'Sesión inválida o expirada.' }, 401),
    })
    localStorage.setItem(CLAVE_COMPARADOR, JSON.stringify([7, 12]))
    const router = renderAt('/')
    await within(menuPrincipal()).findByText('Ana Castillo')

    await act(async () => {
      await get('/anuncios').catch(() => undefined)
    })

    expect(await screen.findByText(SESION_EXPIRO)).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
    expect(localStorage.getItem(TOKEN)).toBeNull()
    // La selección para comparar tampoco pasa a la siguiente cuenta (RN-46).
    expect(JSON.parse(localStorage.getItem(CLAVE_COMPARADOR) ?? '[]')).toEqual([])
  })

  it('CA-6.25 después del aviso se puede iniciar sesión de nuevo y volver a la página donde estaba', async () => {
    localStorage.setItem(TOKEN, 'tok-5')
    // «Mis anuncios» también llama a /me/anuncios: responde 401 hasta que se inicia sesión de nuevo.
    let expirada = true
    const login = conSesion('vendedor', 'tok-nuevo')
    simularApi({
      'GET /auth/me': () => json(usuario('vendedor')),
      'GET /me/anuncios': () =>
        expirada ? json({ detail: 'Sesión inválida o expirada.' }, 401) : json([]),
      'POST /auth/login': () => {
        expirada = false
        return login()
      },
    })
    const router = renderAt('/mis-anuncios')
    await within(menuPrincipal()).findByText('Ana Castillo')
    await act(async () => {
      await get('/me/anuncios').catch(() => undefined)
    })
    await screen.findByText(SESION_EXPIRO)

    await enviarLogin(userEvent.setup())

    expect(await screen.findByRole('heading', { level: 1, name: 'Mis anuncios' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/mis-anuncios')
    expect(localStorage.getItem(TOKEN)).toBe('tok-nuevo')
    expect(screen.queryByText(SESION_EXPIRO)).not.toBeInTheDocument()
  })

  it('CA-6.25 un 401 del login (sin token) no es una sesión expirada', async () => {
    simularApi({
      'POST /auth/login': () => json({ detail: 'Email o contraseña incorrectos.' }, 401),
    })
    renderAt('/login')

    await enviarLogin(userEvent.setup(), 'ana@example.com', 'mala-clave')

    expect(await screen.findByRole('alert')).toHaveTextContent('Email o contraseña incorrectos.')
    expect(screen.queryByText(SESION_EXPIRO)).not.toBeInTheDocument()
  })

  it('CA-6.25 un 403 con token no cierra la sesión', async () => {
    localStorage.setItem(TOKEN, 'tok-5')
    simularApi({
      'GET /auth/me': () => json(usuario('comprador')),
      'GET /admin/resumen': () => json({ detail: 'No tienes permiso para realizar esta acción.' }, 403),
    })
    const router = renderAt('/')
    await within(menuPrincipal()).findByText('Ana Castillo')

    await act(async () => {
      await get('/admin/resumen').catch(() => undefined)
    })

    expect(localStorage.getItem(TOKEN)).toBe('tok-5')
    expect(router.state.location.pathname).toBe('/')
    expect(within(menuPrincipal()).getByText('Ana Castillo')).toBeInTheDocument()
  })

  it('CA-6.25 un 401 tardío de la sesión anterior no cierra la sesión nueva', async () => {
    localStorage.setItem(TOKEN, 'tok-viejo')
    let resolverViejo: (respuesta: Response) => void = () => undefined
    simularApi({ 'GET /auth/me': () => json(usuario('comprador')) })
    renderAt('/')
    await within(menuPrincipal()).findByText('Ana Castillo')

    // Una petición con el token viejo queda en vuelo...
    fetchMock.mockImplementationOnce(
      () => new Promise<Response>((resolver) => (resolverViejo = resolver)),
    )
    const enVuelo = get('/algo').catch(() => undefined)
    // ...mientras se guarda un token nuevo (otra sesión).
    localStorage.setItem(TOKEN, 'tok-nuevo')
    resolverViejo(json({ detail: 'Sesión inválida o expirada.' }, 401))
    await act(async () => {
      await enVuelo
    })

    expect(localStorage.getItem(TOKEN)).toBe('tok-nuevo')
    expect(screen.queryByText(SESION_EXPIRO)).not.toBeInTheDocument()
    expect(within(menuPrincipal()).getByText('Ana Castillo')).toBeInTheDocument()
  })
})

describe('CA-6.26 sesión guardada al recargar la página', () => {
  it('CA-6.26 con un token guardado llama a GET /auth/me con el token y la sesión sigue iniciada', async () => {
    localStorage.setItem(TOKEN, 'tok-4')
    simularApi({ 'GET /auth/me': () => json(usuario('vendedor', 'Luis Pérez')) })

    renderAt('/')

    expect(await within(menuPrincipal()).findByText('Luis Pérez')).toBeInTheDocument()
    const llamadas = llamadasA('GET', '/auth/me')
    expect(llamadas).toHaveLength(1)
    expect(llamadas[0][1]?.headers).toMatchObject({ Authorization: 'Bearer tok-4' })
    expect(within(menuPrincipal()).getByRole('link', { name: 'Mis anuncios' })).toBeInTheDocument()
    expect(localStorage.getItem(TOKEN)).toBe('tok-4')
  })

  it('CA-6.26 recargar después de iniciar sesión mantiene la sesión', async () => {
    simularApi({
      'POST /auth/login': conSesion('vendedor', 'tok-9'),
      'GET /auth/me': () => json(usuario('vendedor')),
    })
    const primera = renderAt('/login')
    await enviarLogin(userEvent.setup())
    await within(menuPrincipal()).findByText('Ana Castillo')
    expect(llamadasA('GET', '/auth/me')).toHaveLength(0)
    primera.desmontar()

    // "Recarga": la app arranca de cero y solo conserva lo que hay en localStorage.
    const recargada = renderAt('/mis-anuncios')

    expect(await screen.findByRole('heading', { level: 1, name: 'Mis anuncios' })).toBeInTheDocument()
    expect(recargada.state.location.pathname).toBe('/mis-anuncios')
    expect(within(menuPrincipal()).getByText('Ana Castillo')).toBeInTheDocument()
    expect(llamadasA('GET', '/auth/me')).toHaveLength(1)
    expect(llamadasA('GET', '/auth/me')[0][1]?.headers).toMatchObject({ Authorization: 'Bearer tok-9' })
  })

  it('CA-6.26 si /auth/me responde 401, borra el token y queda sin sesión', async () => {
    localStorage.setItem(TOKEN, 'tok-vencido')
    simularApi({ 'GET /auth/me': () => json({ detail: 'Sesión inválida o expirada.' }, 401) })

    renderAt('/')

    expect(await within(menuPrincipal()).findByRole('link', { name: 'Iniciar sesión' })).toBeInTheDocument()
    expect(localStorage.getItem(TOKEN)).toBeNull()
    expect(within(menuPrincipal()).queryByRole('button', { name: 'Cerrar sesión' })).not.toBeInTheDocument()
    expect(llamadasA('GET', '/auth/me')).toHaveLength(1)
  })

  it('CA-6.26 si /auth/me responde 401 en una página protegida, no se ve su contenido y se pide iniciar sesión', async () => {
    localStorage.setItem(TOKEN, 'tok-vencido')
    simularApi({ 'GET /auth/me': () => json({ detail: 'Sesión inválida o expirada.' }, 401) })

    const router = renderAt('/mis-anuncios')

    expect(await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
    expect(screen.queryByRole('heading', { level: 1, name: 'Mis anuncios' })).not.toBeInTheDocument()
    expect(localStorage.getItem(TOKEN)).toBeNull()
  })

  it('CA-6.26 sin token guardado no llama a /auth/me', () => {
    renderAt('/')

    expect(llamadasA('GET', '/auth/me')).toHaveLength(0)
    expect(within(menuPrincipal()).getByRole('link', { name: 'Iniciar sesión' })).toBeInTheDocument()
  })
})
