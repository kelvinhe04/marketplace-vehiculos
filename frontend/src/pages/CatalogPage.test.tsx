/** Pruebas del catálogo (`/`) — criterios CA-8.16 a CA-8.25. */
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { AnuncioResumen, Pagina } from '../api/types'
import {
  fetchMock,
  instalarApiSimulada,
  json,
  llamadasA,
  renderAt,
  simularApi,
} from '../test/apiSimulada'

instalarApiSimulada()

const tucson: AnuncioResumen = {
  id: 12,
  marca: 'Hyundai',
  modelo: 'Tucson',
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

const OPCIONES = {
  marcas: ['Hyundai', 'Toyota'],
  tipos_carroceria: ['suv'],
  transmisiones: ['automatica', 'manual'],
  combustibles: ['gasolina'],
  condiciones: ['nuevo', 'usado'],
  ordenes: ['recientes'],
}

function pagina(cambios: Partial<Pagina<AnuncioResumen>> = {}): Pagina<AnuncioResumen> {
  return { items: [tucson], total: 1, page: 1, page_size: 12, pages: 1, ...cambios }
}

/** Parámetros de la última petición a `GET /api/anuncios`. */
function ultimaConsulta() {
  const llamadas = llamadasA('GET', '/anuncios')
  return new URL(String(llamadas[llamadas.length - 1][0])).searchParams
}

function conCatalogo(respuesta: () => Response) {
  simularApi({ 'GET /anuncios': respuesta, 'GET /anuncios/opciones': () => json(OPCIONES) })
}

describe('catálogo', () => {
  it('CA-8.16 muestra una tarjeta por anuncio con sus datos y el total', async () => {
    conCatalogo(() => json(pagina()))
    renderAt('/')

    const tarjeta = await screen.findByRole('link', { name: /Hyundai Tucson 2019/ })
    expect(tarjeta).toHaveAttribute('href', '/anuncios/12')
    expect(tarjeta).toHaveTextContent('$16,900')
    expect(tarjeta).toHaveTextContent('72,000 km · Automática · Gasolina')
    expect(tarjeta).toHaveTextContent('Panamá, Bella Vista')
    expect(tarjeta).toHaveTextContent('Usado')
    expect(screen.getByText('vehículo encontrado')).toBeInTheDocument()
  })

  it('CA-8.17 y CA-8.18 aplicar filtros llama a la API con page=1 y actualiza la URL', async () => {
    conCatalogo(() => json(pagina()))
    const router = renderAt('/')
    const user = userEvent.setup()
    await screen.findByRole('link', { name: /Hyundai Tucson 2019/ })
    await screen.findByRole('option', { name: 'Toyota' })

    await user.selectOptions(screen.getByLabelText('Tipo de carrocería'), 'suv')
    await user.type(screen.getByLabelText('Precio máximo'), '18000')
    await user.click(screen.getByRole('button', { name: 'Aplicar filtros' }))

    await waitFor(() => expect(router.state.location.search).toContain('tipo_carroceria=suv'))
    expect(router.state.location.search).toContain('precio_max=18000')
    await waitFor(() => expect(ultimaConsulta().get('precio_max')).toBe('18000'))
    expect(ultimaConsulta().get('tipo_carroceria')).toBe('suv')
    expect(ultimaConsulta().get('page')).toBe('1')
  })

  it('CA-8.19 la URL con filtros y página se refleja en el panel y en la petición', async () => {
    conCatalogo(() => json(pagina({ page: 2, pages: 3 })))
    renderAt('/?tipo_carroceria=suv&page=2')

    await screen.findByRole('link', { name: /Hyundai Tucson 2019/ })
    expect(screen.getByLabelText('Tipo de carrocería')).toHaveValue('suv')
    expect(ultimaConsulta().get('tipo_carroceria')).toBe('suv')
    expect(ultimaConsulta().get('page')).toBe('2')
  })

  it('CA-8.20 limpiar filtros vacía los campos y deja la URL en /', async () => {
    conCatalogo(() => json(pagina()))
    const router = renderAt('/?marca=Toyota')
    const user = userEvent.setup()
    await screen.findByRole('link', { name: /Hyundai Tucson 2019/ })

    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }))

    await waitFor(() => expect(router.state.location.search).toBe(''))
    expect(screen.getByLabelText('Marca')).toHaveValue('')
    await waitFor(() => expect(ultimaConsulta().has('marca')).toBe(false))
  })

  it('CA-8.21 cambiar el orden llama a la API con ese orden y page=1', async () => {
    conCatalogo(() => json(pagina({ page: 2, pages: 3 })))
    renderAt('/?page=2')
    const user = userEvent.setup()
    await screen.findByRole('link', { name: /Hyundai Tucson 2019/ })

    await user.selectOptions(screen.getByLabelText('Ordenar por'), 'precio_asc')

    await waitFor(() => expect(ultimaConsulta().get('orden')).toBe('precio_asc'))
    expect(ultimaConsulta().get('page')).toBe('1')
  })

  it('CA-8.22 pagina con Anterior y Siguiente', async () => {
    conCatalogo(() => json(pagina({ total: 30, pages: 3 })))
    renderAt('/')
    const user = userEvent.setup()

    await screen.findByText('Página 1 de 3')
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    await waitFor(() => expect(ultimaConsulta().get('page')).toBe('2'))
  })

  it('CA-8.23 sin resultados ofrece limpiar los filtros', async () => {
    conCatalogo(() => json(pagina({ items: [], total: 0, pages: 0 })))
    renderAt('/?marca=Toyota')

    expect(await screen.findByText('No encontramos vehículos con esos filtros.')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Limpiar filtros' })).toHaveLength(2)
  })

  it('CA-8.24 muestra «Cargando…» y el mensaje de error si la API falla', async () => {
    conCatalogo(() => json({ detail: 'Error interno.' }, 500))
    renderAt('/')

    expect(screen.getByText('Cargando…')).toBeInTheDocument()
    expect(
      await screen.findByText('No se pudo cargar el catálogo. Intenta de nuevo.'),
    ).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalled()
  })
})
