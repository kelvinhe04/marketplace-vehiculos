import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { routes } from './routes'

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  return router
}

describe('layout', () => {
  it('muestra el nombre del sitio, la navegación y el pie de página', () => {
    renderAt('/')

    expect(screen.getByRole('link', { name: /AutoMercado PA/ })).toBeInTheDocument()

    const nav = screen.getByRole('navigation', { name: 'Principal' })
    for (const name of ['Catálogo', 'Comparar', 'Iniciar sesión', 'Registrarse']) {
      expect(within(nav).getByRole('link', { name })).toBeInTheDocument()
    }
    // Sin sesión no se ven los enlaces de vendedor ni de admin.
    for (const name of ['Publicar', 'Mis anuncios', 'Panel admin']) {
      expect(within(nav).queryByRole('link', { name })).not.toBeInTheDocument()
    }

    expect(screen.getByRole('contentinfo')).toHaveTextContent(
      'Proyecto final — Tópicos Especiales II, UTP',
    )
  })

  it('navega a otra pantalla desde el menú', async () => {
    renderAt('/')

    await userEvent.click(screen.getByRole('link', { name: 'Comparar' }))

    expect(screen.getByRole('heading', { level: 1, name: 'Comparar vehículos' })).toBeInTheDocument()
  })

  it('abre y cierra el menú en celular', async () => {
    renderAt('/')
    const toggle = screen.getByRole('button', { name: 'Abrir menú' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')

    await userEvent.click(toggle)
    expect(screen.getByRole('button', { name: 'Cerrar menú' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )

    await userEvent.click(screen.getByRole('link', { name: 'Comparar' }))
    expect(screen.getByRole('button', { name: 'Abrir menú' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })
})

describe('rutas', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('la ruta / muestra el catálogo', async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(
        new Response(JSON.stringify({ items: [], total: 0, page: 1, page_size: 12, pages: 0 }), {
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )
    renderAt('/')

    expect(
      screen.getByRole('heading', { level: 1, name: 'Encuentra tu próximo vehículo' }),
    ).toBeInTheDocument()
    await screen.findByText('No encontramos vehículos con esos filtros.')
  })

  it.each([
    ['/anuncios/7', 'Detalle del anuncio'],
    ['/comparar', 'Comparar vehículos'],
    ['/login', 'Iniciar sesión'],
    ['/registro', 'Crear cuenta'],
    ['/vendedores/3', 'Perfil del vendedor'],
  ])('la ruta %s muestra «%s»', (path, title) => {
    renderAt(path)

    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument()
  })

  it.each(['/anuncios/7/editar', '/mis-anuncios', '/publicar', '/admin'])(
    'la ruta protegida %s lleva a /login si no hay sesión',
    async (path) => {
      const router = renderAt(path)

      expect(await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument()
      expect(router.state.location.pathname).toBe('/login')
    },
  )

  it('una ruta inexistente muestra la página 404', () => {
    renderAt('/esto-no-existe')

    expect(
      screen.getByRole('heading', { level: 1, name: 'Página no encontrada' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Volver al catálogo' })).toHaveAttribute('href', '/')
  })

  it('la 404 también aplica a rutas anidadas desconocidas', () => {
    renderAt('/anuncios/7/borrar')

    expect(
      screen.getByRole('heading', { level: 1, name: 'Página no encontrada' }),
    ).toBeInTheDocument()
  })
})
