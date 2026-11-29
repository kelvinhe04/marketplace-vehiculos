/** Pruebas de las rutas protegidas por rol — criterios CA-6.23 y CA-6.24. */
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Rol } from '../api/types'
import {
  TOKEN,
  conSesion,
  enviarLogin,
  instalarApiSimulada,
  json,
  llamadasA,
  menuPrincipal,
  renderAt,
  simularApi,
  usuario,
} from '../test/apiSimulada'

instalarApiSimulada()

const SIN_PERMISO = 'No tienes permiso para ver esta página.'

async function abrirConSesion(rol: Rol, path: string) {
  localStorage.setItem(TOKEN, 'tok-3')
  simularApi({ 'GET /auth/me': () => json(usuario(rol)) })
  const router = renderAt(path)
  await within(menuPrincipal()).findByText('Ana Castillo')
  return router
}

describe('CA-6.23 visitante en una página protegida', () => {
  it.each([
    ['/publicar', 'vendedor', 'Publicar anuncio'],
    ['/mis-anuncios', 'vendedor', 'Mis anuncios'],
    ['/anuncios/5/editar', 'vendedor', 'Editar anuncio'],
    ['/admin', 'admin', 'Panel de administración'],
  ] as const)(
    'CA-6.23 sin sesión, %s lleva a /login y después de iniciar sesión vuelve a esa página',
    async (pagina, rol, titulo) => {
      simularApi({ 'POST /auth/login': conSesion(rol, 'tok-2') })
      const router = renderAt(pagina)

      expect(await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument()
      expect(router.state.location.pathname).toBe('/login')
      expect(screen.queryByText(SIN_PERMISO)).not.toBeInTheDocument()
      expect(screen.queryByRole('heading', { level: 1, name: titulo })).not.toBeInTheDocument()

      await enviarLogin(userEvent.setup())

      expect(await screen.findByRole('heading', { level: 1, name: titulo })).toBeInTheDocument()
      expect(router.state.location.pathname).toBe(pagina)
    },
  )

  it('CA-6.23 un visitante sin token es redirigido sin llamar a /auth/me', async () => {
    renderAt('/mis-anuncios')

    await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' })

    expect(llamadasA('GET', '/auth/me')).toHaveLength(0)
  })

  it('CA-6.23 el detalle de un anuncio no pide iniciar sesión', async () => {
    simularApi({ 'GET /anuncios/7': () => json({ detail: 'Anuncio no encontrado.' }, 404) })
    const router = renderAt('/anuncios/7')

    expect(await screen.findByText('Anuncio no encontrado')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/anuncios/7')
  })

  it('CA-6.23 las páginas públicas no piden iniciar sesión', () => {
    for (const [pagina, titulo] of [
      ['/', 'Encuentra tu próximo vehículo'],
      ['/comparar', 'Comparar vehículos'],
      ['/vendedores/3', 'Perfil del vendedor'],
    ] as const) {
      const router = renderAt(pagina)

      expect(screen.getByRole('heading', { level: 1, name: titulo })).toBeInTheDocument()
      expect(router.state.location.pathname).toBe(pagina)
      router.desmontar()
    }
  })

  it('CA-6.23 con un token guardado espera a comprobarlo antes de decidir (no manda a /login)', async () => {
    localStorage.setItem(TOKEN, 'tok-4')
    simularApi({ 'GET /auth/me': () => json(usuario('vendedor')) })

    const router = renderAt('/mis-anuncios')

    expect(screen.getByRole('status')).toHaveTextContent('Cargando…')
    expect(await screen.findByRole('heading', { level: 1, name: 'Mis anuncios' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/mis-anuncios')
  })
})

describe('CA-6.24 usuario sin el rol de la página', () => {
  it.each([
    ['comprador', '/publicar'],
    ['comprador', '/mis-anuncios'],
    ['comprador', '/admin'],
    ['vendedor', '/admin'],
  ] as const)('CA-6.24 un %s que abre %s ve el aviso de falta de permiso', async (rol, pagina) => {
    const router = await abrirConSesion(rol, pagina)

    expect(screen.getByText(SIN_PERMISO)).toBeInTheDocument()
    // No lo manda a /login (tiene sesión) y no muestra el contenido de la página.
    expect(router.state.location.pathname).toBe(pagina)
    expect(screen.queryByText('Próximamente')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1, name: 'Iniciar sesión' })).not.toBeInTheDocument()
    expect(within(menuPrincipal()).getByRole('button', { name: 'Cerrar sesión' })).toBeInTheDocument()
  })

  it.each([
    ['comprador', '/anuncios/5/editar'],
    ['admin', '/publicar'],
    ['admin', '/mis-anuncios'],
    ['admin', '/anuncios/5/editar'],
  ] as const)(
    'CA-6.24 (RN-10) un %s tampoco puede abrir %s, que es solo de vendedores',
    async (rol, pagina) => {
      await abrirConSesion(rol, pagina)

      expect(screen.getByText(SIN_PERMISO)).toBeInTheDocument()
      expect(screen.queryByText('Próximamente')).not.toBeInTheDocument()
    },
  )

  it.each([
    ['vendedor', '/publicar', 'Publicar anuncio'],
    ['vendedor', '/mis-anuncios', 'Mis anuncios'],
    ['vendedor', '/anuncios/5/editar', 'Editar anuncio'],
    ['admin', '/admin', 'Panel de administración'],
  ] as const)('CA-6.24 un %s con el rol correcto sí abre %s', async (rol, pagina, titulo) => {
    await abrirConSesion(rol, pagina)

    expect(screen.getByRole('heading', { level: 1, name: titulo })).toBeInTheDocument()
    expect(screen.queryByText(SIN_PERMISO)).not.toBeInTheDocument()
  })

  it('CA-6.24 el aviso de falta de permiso no cierra la sesión', async () => {
    await abrirConSesion('comprador', '/admin')

    expect(screen.getByText(SIN_PERMISO)).toBeInTheDocument()
    expect(localStorage.getItem(TOKEN)).toBe('tok-3')
  })
})
