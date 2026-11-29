/** Pruebas de la página `/login` — criterios CA-6.19 y CA-6.20 (el aviso de CA-6.25 está en AuthProvider). */
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Rol } from '../api/types'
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
} from '../test/apiSimulada'

instalarApiSimulada()

describe('CA-6.19 destino después de iniciar sesión', () => {
  it.each([
    ['admin', '/admin'],
    ['vendedor', '/mis-anuncios'],
    ['comprador', '/'],
  ] as const)(
    'CA-6.19 un %s que entra directo a /login va a %s',
    async (rol: Rol, destino: string) => {
      simularApi({ 'POST /auth/login': conSesion(rol, 'tok-2') })
      const router = renderAt('/login')

      await enviarLogin(userEvent.setup())

      await waitFor(() => expect(router.state.location.pathname).toBe(destino))
      expect(localStorage.getItem(TOKEN)).toBe('tok-2')
      expect(within(menuPrincipal()).getByText('Ana Castillo')).toBeInTheDocument()
    },
  )

  it.each([
    ['vendedor', '/anuncios/5/editar', 'Editar anuncio'],
    ['vendedor', '/publicar', 'Publicar anuncio'],
    ['admin', '/admin', 'Panel de administración'],
  ] as const)(
    'CA-6.19 un %s que pidió %s sin sesión vuelve a esa página después de iniciar sesión',
    async (rol, pagina, titulo) => {
      simularApi({ 'POST /auth/login': conSesion(rol, 'tok-2') })
      const router = renderAt(pagina)
      expect(await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument()

      await enviarLogin(userEvent.setup())

      expect(await screen.findByRole('heading', { level: 1, name: titulo })).toBeInTheDocument()
      expect(router.state.location.pathname).toBe(pagina)
    },
  )

  it('CA-6.19 la página pedida conserva su query string', async () => {
    simularApi({ 'POST /auth/login': conSesion('vendedor') })
    const router = renderAt('/publicar?origen=menu')
    await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' })

    await enviarLogin(userEvent.setup())

    await waitFor(() => expect(router.state.location.pathname).toBe('/publicar'))
    expect(router.state.location.search).toBe('?origen=menu')
  })

  it('CA-6.19 si la página pedida no es de su rol, vuelve a ella y ve el aviso de falta de permiso', async () => {
    simularApi({ 'POST /auth/login': conSesion('comprador') })
    const router = renderAt('/admin')
    await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' })

    await enviarLogin(userEvent.setup())

    expect(await screen.findByText('No tienes permiso para ver esta página.')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/admin')
  })

  it('CA-6.19 envía el email y la contraseña sin token y deja el email sin espacios', async () => {
    simularApi({ 'POST /auth/login': conSesion('comprador') })
    renderAt('/login')

    await enviarLogin(userEvent.setup(), '  ana@example.com ', 'una-clave-segura')

    await waitFor(() => expect(llamadasA('POST', '/auth/login')).toHaveLength(1))
    const [, init] = llamadasA('POST', '/auth/login')[0]
    expect(JSON.parse(String(init?.body))).toEqual({
      email: 'ana@example.com',
      password: 'una-clave-segura',
    })
    expect((init?.headers as Record<string, string>).Authorization).toBeUndefined()
  })
})

describe('CA-6.20 errores de la API al iniciar sesión', () => {
  it.each([
    [401, 'Email o contraseña incorrectos.'],
    [403, 'Tu cuenta está desactivada. Contacta al administrador.'],
  ])('CA-6.20 cuando la API responde %i muestra el detail «%s»', async (status, detail) => {
    simularApi({ 'POST /auth/login': () => json({ detail }, status) })
    const router = renderAt('/login')
    const user = userEvent.setup()

    await enviarLogin(user, 'ana@example.com', 'mala-clave')

    expect(await screen.findByRole('alert')).toHaveTextContent(detail)
    // Sin sesión: sigue en /login, sin token y con el encabezado de visitante.
    expect(router.state.location.pathname).toBe('/login')
    expect(localStorage.getItem(TOKEN)).toBeNull()
    expect(within(menuPrincipal()).getByRole('link', { name: 'Iniciar sesión' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Iniciar sesión' })).toBeEnabled()
    expect(screen.getByLabelText('Email')).toHaveValue('ana@example.com')
  })

  it('CA-6.20 un login fallido no muestra el aviso de sesión expirada', async () => {
    simularApi({
      'POST /auth/login': () => json({ detail: 'Email o contraseña incorrectos.' }, 401),
    })
    renderAt('/login')

    await enviarLogin(userEvent.setup(), 'ana@example.com', 'mala-clave')

    expect(await screen.findByRole('alert')).toHaveTextContent('Email o contraseña incorrectos.')
    expect(screen.queryByText('Tu sesión expiró. Inicia sesión de nuevo.')).not.toBeInTheDocument()
  })

  it('CA-6.20 después de un error se puede reintentar con la contraseña correcta', async () => {
    let intento = 0
    simularApi({
      'POST /auth/login': () =>
        ++intento === 1
          ? json({ detail: 'Email o contraseña incorrectos.' }, 401)
          : conSesion('comprador', 'tok-ok')(),
    })
    const router = renderAt('/login')
    const user = userEvent.setup()
    await enviarLogin(user, 'ana@example.com', 'mala-clave')
    expect(await screen.findByRole('alert')).toBeInTheDocument()

    await user.clear(screen.getByLabelText('Contraseña'))
    await user.type(screen.getByLabelText('Contraseña'), 'una-clave-segura')
    await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }))

    await waitFor(() => expect(localStorage.getItem(TOKEN)).toBe('tok-ok'))
    expect(router.state.location.pathname).toBe('/')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('Convenciones: si no hay conexión con el servidor muestra un aviso en español', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    renderAt('/login')

    await enviarLogin(userEvent.setup())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo conectar con el servidor. Intenta de nuevo.',
    )
    expect(localStorage.getItem(TOKEN)).toBeNull()
  })
})
