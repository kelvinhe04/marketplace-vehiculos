/** Pruebas del comparador — criterios CA-10.7 a CA-10.13. */
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { AnuncioComparado, AnuncioResumen } from '../api/types'
import { CLAVE_COMPARADOR } from '../lib/comparador'
import { anuncioDetalle } from '../test/anuncioSimulado'
import { instalarApiSimulada, json, llamadasA, renderAt, simularApi } from '../test/apiSimulada'

instalarApiSimulada()

function resumen(id: number, modelo: string, precio: number): AnuncioResumen {
  return {
    id,
    marca: 'Hyundai',
    modelo,
    anio: 2019,
    precio,
    kilometraje: 72000,
    condicion: 'usado',
    tipo_carroceria: 'suv',
    transmision: 'automatica',
    combustible: 'gasolina',
    ubicacion: 'Panamá, Bella Vista',
    foto_portada: null,
  }
}

function comparado(id: number, modelo: string, precio: number): AnuncioComparado {
  return { ...resumen(id, modelo, precio), color: 'Gris', caracteristicas: ['Bluetooth'] }
}

const CATALOGO = [resumen(12, 'Tucson', 16900), resumen(7, 'Elantra', 12000), resumen(5, 'Kona', 9000), resumen(3, 'Santa Fe', 20000)]

const seleccion = () => JSON.parse(localStorage.getItem(CLAVE_COMPARADOR) ?? '[]') as number[]

function conCatalogo() {
  simularApi({
    'GET /anuncios': () =>
      json({ items: CATALOGO, total: 4, page: 1, page_size: 12, pages: 1 }),
    'GET /anuncios/opciones': () =>
      json({ marcas: [], tipos_carroceria: [], transmisiones: [], combustibles: [], condiciones: [], ordenes: [] }),
  })
}

describe('selección para comparar', () => {
  it('CA-10.7 agrega y quita desde la tarjeta, y se mantiene al recargar', async () => {
    conCatalogo()
    const vista = renderAt('/')
    const user = userEvent.setup()
    await screen.findByRole('link', { name: /Hyundai Tucson 2019/ })

    await user.click(screen.getAllByRole('button', { name: 'Comparar' })[0])

    expect(seleccion()).toEqual([12])
    expect(screen.getByRole('button', { name: 'Quitar de comparar' })).toBeInTheDocument()

    vista.desmontar()
    renderAt('/')
    await screen.findByRole('link', { name: /Hyundai Tucson 2019/ })
    await user.click(screen.getByRole('button', { name: 'Quitar de comparar' }))

    expect(seleccion()).toEqual([])
    expect(screen.queryByRole('button', { name: 'Quitar de comparar' })).not.toBeInTheDocument()
  })

  it('CA-10.7 el detalle también tiene el botón', async () => {
    simularApi({ 'GET /anuncios/7': () => json(anuncioDetalle()) })
    renderAt('/anuncios/7')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Comparar' }))

    expect(seleccion()).toEqual([7])
    expect(screen.getByRole('button', { name: 'Quitar de comparar' })).toBeInTheDocument()
  })

  it('CA-10.8 no deja agregar un cuarto vehículo', async () => {
    localStorage.setItem(CLAVE_COMPARADOR, JSON.stringify([7, 5, 3]))
    conCatalogo()
    renderAt('/')
    const user = userEvent.setup()
    await screen.findByRole('link', { name: /Hyundai Tucson 2019/ })

    await user.click(screen.getAllByRole('button', { name: 'Comparar' })[0])

    expect(screen.getByText('Solo puedes comparar hasta 3 vehículos.')).toBeInTheDocument()
    expect(seleccion()).toEqual([7, 5, 3])
  })

  it('CA-10.9 la barra permite quitar toda la selección', async () => {
    localStorage.setItem(CLAVE_COMPARADOR, JSON.stringify([7, 5]))
    conCatalogo()
    renderAt('/')
    const user = userEvent.setup()
    await screen.findByRole('link', { name: /Hyundai Tucson 2019/ })

    await user.click(screen.getByRole('button', { name: 'Quitar selección' }))

    expect(seleccion()).toEqual([])
    expect(screen.queryByRole('region', { name: 'Selección para comparar' })).not.toBeInTheDocument()
  })

  it('CA-10.9 la barra aparece con 1 anuncio, con el botón desactivado hasta tener 2', async () => {
    conCatalogo()
    const vista = renderAt('/')
    const user = userEvent.setup()
    await screen.findByRole('link', { name: /Hyundai Tucson 2019/ })
    expect(screen.queryByRole('button', { name: /Comparar \(/ })).not.toBeInTheDocument()

    await user.click(screen.getAllByRole('button', { name: 'Comparar' })[0])
    expect(screen.getByRole('button', { name: 'Comparar (1)' })).toBeDisabled()

    await user.click(screen.getAllByRole('button', { name: 'Comparar' })[0])
    simularApi({ 'GET /anuncios/comparar': () => json([comparado(12, 'Tucson', 16900), comparado(7, 'Elantra', 12000)]) })
    await user.click(screen.getByRole('button', { name: 'Comparar (2)' }))

    expect(vista.state.location.pathname).toBe('/comparar')
    expect(vista.state.location.search).toBe('?ids=12,7')
  })
})

describe('página /comparar', () => {
  it('CA-10.10 muestra una columna por vehículo y las filas de la ficha', async () => {
    simularApi({
      'GET /anuncios/comparar': () =>
        json([comparado(12, 'Tucson', 16900), comparado(7, 'Elantra', 12000)]),
    })
    renderAt('/comparar?ids=12,7')

    const tabla = within(await screen.findByRole('table'))
    expect(tabla.getByRole('link', { name: 'Hyundai Tucson 2019' })).toHaveAttribute('href', '/anuncios/12')
    expect(tabla.getByRole('link', { name: 'Hyundai Elantra 2019' })).toHaveAttribute('href', '/anuncios/7')
    for (const fila of ['Precio', 'Año', 'Kilometraje', 'Condición', 'Tipo de carrocería', 'Transmisión', 'Combustible', 'Color', 'Ubicación', 'Características']) {
      expect(tabla.getByRole('rowheader', { name: fila })).toBeInTheDocument()
    }
    expect(tabla.getByText('$16,900')).toBeInTheDocument()
    expect(tabla.getByText('$12,000')).toBeInTheDocument()
    expect(llamadasA('GET', '/anuncios/comparar')).toHaveLength(1)
    expect(String(llamadasA('GET', '/anuncios/comparar')[0][0])).toContain('ids=12%2C7')
  })

  it('CA-10.11 "Quitar" saca el vehículo de la selección y de la URL; con menos de 2 avisa', async () => {
    localStorage.setItem(CLAVE_COMPARADOR, JSON.stringify([12, 7]))
    simularApi({
      'GET /anuncios/comparar': () =>
        json([comparado(12, 'Tucson', 16900), comparado(7, 'Elantra', 12000)]),
    })
    const router = renderAt('/comparar?ids=12,7')
    const user = userEvent.setup()
    await screen.findByRole('table')

    await user.click(screen.getByRole('button', { name: /Quitar Hyundai Tucson/ }))

    expect(seleccion()).toEqual([7])
    await waitFor(() => expect(router.state.location.search).toBe('?ids=7'))
    expect(screen.getByText('Elige al menos 2 vehículos para comparar.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir al catálogo' })).toHaveAttribute('href', '/')
  })

  it('CA-10.12 sin ids usa la selección guardada; con menos de 2 no llama a la API', async () => {
    localStorage.setItem(CLAVE_COMPARADOR, JSON.stringify([12]))
    simularApi({})
    renderAt('/comparar')

    expect(screen.getByText('Elige al menos 2 vehículos para comparar.')).toBeInTheDocument()
    expect(llamadasA('GET', '/anuncios/comparar')).toHaveLength(0)
  })

  it('CA-10.12 sin ids y con 2 guardados, compara esos', async () => {
    localStorage.setItem(CLAVE_COMPARADOR, JSON.stringify([12, 7]))
    simularApi({
      'GET /anuncios/comparar': () =>
        json([comparado(12, 'Tucson', 16900), comparado(7, 'Elantra', 12000)]),
    })
    renderAt('/comparar')

    expect(await screen.findByRole('table')).toBeInTheDocument()
    expect(String(llamadasA('GET', '/anuncios/comparar')[0][0])).toContain('ids=12%2C7')
  })

  it('CA-10.13 ante un 404 avisa y "Vaciar selección" borra la selección', async () => {
    localStorage.setItem(CLAVE_COMPARADOR, JSON.stringify([12, 7]))
    simularApi({
      'GET /anuncios/comparar': () =>
        json({ detail: 'Uno o más anuncios no están disponibles para comparar.' }, 404),
    })
    renderAt('/comparar?ids=12,7')
    const user = userEvent.setup()

    expect(
      await screen.findByText('Alguno de los vehículos seleccionados ya no está disponible.'),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Vaciar selección' }))

    expect(seleccion()).toEqual([])
    expect(await screen.findByText('Elige al menos 2 vehículos para comparar.')).toBeInTheDocument()
  })
})
