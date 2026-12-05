/** Pruebas de favoritos del comprador — criterios CA-97.11 a CA-97.19. */
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { AnuncioResumen, Rol } from '../api/types'
import { anuncioDetalle } from '../test/anuncioSimulado'
import {
  TOKEN,
  instalarApiSimulada,
  json,
  llamadasA,
  menuPrincipal,
  renderAt,
  simularApi,
  usuario,
} from '../test/apiSimulada'

instalarApiSimulada()

function resumen(id: number, modelo: string): AnuncioResumen {
  return {
    id,
    marca: 'Hyundai',
    modelo,
    anio: 2019,
    precio: 16900,
    kilometraje: 72000,
    condicion: 'usado',
    tipo_carroceria: 'suv',
    transmision: 'automatica',
    combustible: 'gasolina',
    ubicacion: 'Panamá, Bella Vista',
    foto_portada: null,
  }
}

const TUCSON = resumen(12, 'Tucson')
const ELANTRA = resumen(7, 'Elantra')
const OPCIONES = { marcas: [], tipos_carroceria: [], transmisiones: [], combustibles: [], condiciones: [], ordenes: [] }

/** Catálogo con 2 anuncios y una API de favoritos que guarda lo que se le pide. */
function simular(rol: Rol | null, guardados: AnuncioResumen[] = []) {
  const favoritos = [...guardados]
  if (rol) localStorage.setItem(TOKEN, 'tok-1')
  simularApi({
    ...(rol ? { 'GET /auth/me': () => json(usuario(rol)) } : {}),
    'GET /anuncios': () => json({ items: [TUCSON, ELANTRA], total: 2, page: 1, page_size: 12, pages: 1 }),
    'GET /anuncios/opciones': () => json(OPCIONES),
    'GET /anuncios/12': () => json(anuncioDetalle({ id: 12 })),
    'GET /me/favoritos': () => json(favoritos),
    'PUT /me/favoritos/12': () => {
      favoritos.unshift(TUCSON)
      return new Response(null, { status: 204 })
    },
    'DELETE /me/favoritos/12': () => {
      favoritos.splice(0, favoritos.length, ...favoritos.filter((a) => a.id !== 12))
      return new Response(null, { status: 204 })
    },
  })
}

const tarjeta = (titulo: string) => within(screen.getByRole('link', { name: new RegExp(titulo) }).closest('li')!)

describe('favoritos', () => {
  it('CA-97.11 y CA-97.12 el comprador guarda y quita un favorito desde la tarjeta', async () => {
    simular('comprador')
    renderAt('/')
    const user = userEvent.setup()
    await screen.findByRole('link', { name: /Hyundai Tucson 2019/ })

    const corazon = await tarjeta('Hyundai Tucson').findByRole('button', { name: 'Guardar en favoritos' })
    expect(corazon).toHaveAttribute('aria-pressed', 'false')

    await user.click(corazon)
    await waitFor(() => expect(llamadasA('PUT', '/me/favoritos/12')).toHaveLength(1))
    const lleno = await tarjeta('Hyundai Tucson').findByRole('button', { name: 'Quitar de favoritos' })
    expect(lleno).toHaveAttribute('aria-pressed', 'true')

    await user.click(lleno)
    await waitFor(() => expect(llamadasA('DELETE', '/me/favoritos/12')).toHaveLength(1))
    expect(await tarjeta('Hyundai Tucson').findByRole('button', { name: 'Guardar en favoritos' })).toBeInTheDocument()
  })

  it('CA-97.11 el detalle también tiene el corazón', async () => {
    simular('comprador', [TUCSON])
    renderAt('/anuncios/12')

    expect(await screen.findByRole('button', { name: 'Quitar de favoritos' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('CA-97.13 el comprador ve el enlace Favoritos en el menú y los demás no', async () => {
    simular('comprador')
    renderAt('/')
    expect(await within(menuPrincipal()).findByRole('link', { name: 'Favoritos' })).toHaveAttribute('href', '/favoritos')
  })

  it('CA-97.14 /favoritos muestra los favoritos y al quitar uno desaparece de la lista', async () => {
    simular('comprador', [TUCSON, ELANTRA])
    renderAt('/favoritos')
    const user = userEvent.setup()

    await screen.findByRole('heading', { level: 1, name: 'Mis favoritos' })
    expect(await screen.findByRole('link', { name: /Hyundai Tucson 2019/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Hyundai Elantra 2019/ })).toBeInTheDocument()

    const quitar = await tarjeta('Hyundai Tucson').findByRole('button', { name: 'Quitar de favoritos' })
    await user.click(quitar)

    await waitFor(() => expect(screen.queryByRole('link', { name: /Hyundai Tucson 2019/ })).not.toBeInTheDocument())
    expect(screen.getByRole('link', { name: /Hyundai Elantra 2019/ })).toBeInTheDocument()
  })

  it('CA-97.15 sin favoritos muestra el mensaje y el botón Ver catálogo', async () => {
    simular('comprador')
    renderAt('/favoritos')

    expect(await screen.findByText('Aún no tienes favoritos.')).toBeInTheDocument()
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Ver catálogo' })).toHaveAttribute('href', '/')
  })

  it('CA-97.16 un visitante que pulsa el corazón va a /login y vuelve después', async () => {
    simular(null)
    const router = renderAt('/')
    const user = userEvent.setup()
    await screen.findByRole('link', { name: /Hyundai Tucson 2019/ })

    await user.click(await tarjeta('Hyundai Tucson').findByRole('link', { name: 'Guardar en favoritos' }))

    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.state).toEqual({ from: '/' })
  })

  it.each<Rol>(['vendedor', 'admin'])('CA-97.17 el %s no ve el corazón ni el enlace Favoritos', async (rol) => {
    simular(rol)
    renderAt('/')
    await screen.findByRole('link', { name: /Hyundai Tucson 2019/ })
    await waitFor(() => expect(llamadasA('GET', '/auth/me').length).toBeGreaterThan(0))

    expect(screen.queryByRole('button', { name: /favoritos/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /favoritos/i })).not.toBeInTheDocument()
    expect(llamadasA('GET', '/me/favoritos')).toHaveLength(0)
  })

  it('CA-97.17 un vendedor que abre /favoritos no tiene permiso', async () => {
    simular('vendedor')
    renderAt('/favoritos')

    expect(await screen.findByText('No tienes permiso para ver esta página.')).toBeInTheDocument()
  })

  it('CA-97.18 un visitante que abre /favoritos va a /login', async () => {
    simular(null)
    const router = renderAt('/favoritos')

    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
    expect(router.state.location.state).toEqual({ from: '/favoritos' })
  })

  it('CA-97.19 si la API falla, el corazón vuelve a su estado y se muestra el detail', async () => {
    simular('comprador')
    simularApi({
      'GET /auth/me': () => json(usuario('comprador')),
      'GET /anuncios': () => json({ items: [TUCSON], total: 1, page: 1, page_size: 12, pages: 1 }),
      'GET /anuncios/opciones': () => json(OPCIONES),
      'GET /me/favoritos': () => json([]),
      'PUT /me/favoritos/12': () => json({ detail: 'Anuncio no encontrado.' }, 404),
    })
    renderAt('/')
    const user = userEvent.setup()
    await screen.findByRole('link', { name: /Hyundai Tucson 2019/ })

    await user.click(await tarjeta('Hyundai Tucson').findByRole('button', { name: 'Guardar en favoritos' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Anuncio no encontrado.')
    expect(tarjeta('Hyundai Tucson').getByRole('button', { name: 'Guardar en favoritos' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })
})
