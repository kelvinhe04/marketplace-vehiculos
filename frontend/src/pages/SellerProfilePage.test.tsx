/** Pruebas de `/vendedores/:id` — criterio CA-11.5. */
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { PerfilVendedor } from '../api/types'
import { instalarApiSimulada, json, renderAt, simularApi } from '../test/apiSimulada'

instalarApiSimulada()

const perfil = (anuncios: PerfilVendedor['anuncios']): PerfilVendedor => ({
  id: 2,
  nombre: 'María González',
  telefono: '+507 6123-4567',
  email: 'vendedor1@example.com',
  creado_en: '2026-11-20T14:00:00Z',
  anuncios,
})

const tucson = {
  id: 12,
  marca: 'Hyundai',
  modelo: 'Tucson',
  anio: 2019,
  precio: 16900,
  kilometraje: 72000,
  condicion: 'usado' as const,
  tipo_carroceria: 'suv' as const,
  transmision: 'automatica' as const,
  combustible: 'gasolina' as const,
  ubicacion: 'Panamá',
  foto_portada: null,
}

describe('perfil del vendedor', () => {
  it('CA-11.5 muestra sus datos y una tarjeta por anuncio público', async () => {
    simularApi({ 'GET /vendedores/2': () => json(perfil([tucson])) })
    renderAt('/vendedores/2')

    expect(await screen.findByRole('heading', { level: 1, name: 'María González' })).toBeInTheDocument()
    expect(screen.getByText('Miembro desde noviembre 2026')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '+507 6123-4567' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'vendedor1@example.com' })).toHaveAttribute(
      'href',
      'mailto:vendedor1@example.com',
    )
    expect(screen.getByRole('link', { name: /Hyundai Tucson 2019/ })).toHaveAttribute(
      'href',
      '/anuncios/12',
    )
  })

  it('CA-11.5 sin anuncios muestra el mensaje', async () => {
    simularApi({ 'GET /vendedores/2': () => json(perfil([])) })
    renderAt('/vendedores/2')

    expect(
      await screen.findByText('Este vendedor no tiene anuncios publicados.'),
    ).toBeInTheDocument()
  })

  it('CA-11.5 si la API responde 404 muestra "Vendedor no encontrado"', async () => {
    simularApi({ 'GET /vendedores/9': () => json({ detail: 'Vendedor no encontrado.' }, 404) })
    renderAt('/vendedores/9')

    expect(await screen.findByText('Vendedor no encontrado')).toBeInTheDocument()
  })
})
