/** Pruebas de `/mis-anuncios` — criterios CA-11.6 a CA-11.12. */
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AnuncioGestion, EstadoAnuncio } from '../api/types'
import { anuncioDetalle } from '../test/anuncioSimulado'
import {
  TOKEN,
  instalarApiSimulada,
  json,
  llamadasA,
  renderAt,
  simularApi,
  usuario,
} from '../test/apiSimulada'

instalarApiSimulada()
afterEach(() => vi.restoreAllMocks())

function gestion(id: number, estado: EstadoAnuncio, cambios: Partial<AnuncioGestion> = {}): AnuncioGestion {
  return {
    id,
    marca: 'Kia',
    modelo: 'Rio',
    anio: 2020,
    precio: 11500,
    kilometraje: 54000,
    condicion: 'usado',
    tipo_carroceria: 'sedan',
    transmision: 'automatica',
    combustible: 'gasolina',
    ubicacion: 'San Miguelito',
    foto_portada: null,
    estado,
    motivo_rechazo: null,
    creado_en: '2026-12-05T09:00:00Z',
    actualizado_en: '2026-12-05T12:30:00Z',
    aprobado_en: null,
    ...cambios,
  }
}

async function abrir(lista: AnuncioGestion[], extra: Record<string, () => Response> = {}, state?: unknown) {
  localStorage.setItem(TOKEN, 'tok-1')
  simularApi({
    'GET /auth/me': () => json(usuario('vendedor')),
    'GET /me/anuncios': () => json(lista),
    ...extra,
  })
  const router = renderAt('/mis-anuncios', state)
  await screen.findByRole('heading', { level: 1, name: 'Mis anuncios' })
  await waitFor(() => expect(screen.queryByText('Cargando…')).not.toBeInTheDocument())
  return router
}

const filaDe = (titulo: string) => within(screen.getByRole('heading', { name: titulo }).closest('li')!)

describe('mis anuncios', () => {
  it('CA-11.6 muestra título, precio y estado, el motivo de rechazo y el botón Publicar anuncio', async () => {
    await abrir([
      gestion(1, 'aprobado', { marca: 'Toyota', modelo: 'Yaris' }),
      gestion(2, 'rechazado', { motivo_rechazo: 'Las fotos no corresponden.' }),
    ])

    const aprobado = filaDe('Toyota Yaris 2020')
    expect(await aprobado.findByText('$11,500')).toBeInTheDocument()
    expect(aprobado.getByText('Aprobado')).toBeInTheDocument()
    const rechazado = filaDe('Kia Rio 2020')
    expect(rechazado.getByText('Rechazado')).toBeInTheDocument()
    expect(rechazado.getByText('Motivo del rechazo: Las fotos no corresponden.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Publicar anuncio' })).toHaveAttribute('href', '/publicar')
  })

  it.each([
    ['pendiente', ['Ver', 'Editar', 'Eliminar']],
    ['aprobado', ['Ver', 'Editar', 'Pausar', 'Eliminar']],
    ['pausado', ['Ver', 'Editar', 'Reanudar', 'Eliminar']],
    ['rechazado', ['Ver', 'Editar', 'Eliminar']],
    ['retirado', ['Ver', 'Eliminar']],
  ] as const)('CA-11.7 un anuncio %s muestra solo sus acciones', async (estado, esperadas) => {
    await abrir([gestion(5, estado)])

    const fila = filaDe('Kia Rio 2020')
    const acciones = [...fila.queryAllByRole('link'), ...fila.queryAllByRole('button')].map(
      (el) => el.textContent,
    )
    expect(acciones.sort()).toEqual([...esperadas].sort())
    expect(fila.getByRole('link', { name: 'Ver' })).toHaveAttribute('href', '/anuncios/5')
    if (estado !== 'retirado') {
      expect(fila.getByRole('link', { name: 'Editar' })).toHaveAttribute('href', '/anuncios/5/editar')
    }
  })

  it('CA-11.8 pausa y reanuda sin recargar y cambia la etiqueta', async () => {
    await abrir([gestion(5, 'aprobado')], {
      'POST /anuncios/5/pausar': () => json(anuncioDetalle({ id: 5, estado: 'pausado' })),
      'POST /anuncios/5/reanudar': () => json(anuncioDetalle({ id: 5, estado: 'aprobado' })),
    })
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Pausar' }))
    expect(await screen.findByText('Pausado')).toBeInTheDocument()
    expect(llamadasA('POST', '/anuncios/5/pausar')).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Reanudar' }))
    expect(await screen.findByText('Aprobado')).toBeInTheDocument()
    expect(llamadasA('POST', '/anuncios/5/reanudar')).toHaveLength(1)
    expect(llamadasA('GET', '/me/anuncios')).toHaveLength(1)
  })

  it('CA-11.9 elimina solo si se confirma', async () => {
    await abrir([gestion(5, 'pendiente'), gestion(6, 'pendiente', { marca: 'Ford', modelo: 'Ka' })], {
      'DELETE /anuncios/5': () => new Response(null, { status: 204 }),
    })
    const user = userEvent.setup()
    const boton = () => filaDe('Kia Rio 2020').getByRole('button', { name: 'Eliminar' })

    await user.click(boton())
    let dialogo = await screen.findByRole('dialog', { name: '¿Eliminar este anuncio?' })
    expect(within(dialogo).getByText('Esta acción no se puede deshacer.')).toBeInTheDocument()
    await user.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(llamadasA('DELETE', '/anuncios/5')).toHaveLength(0)

    await user.click(boton())
    dialogo = await screen.findByRole('dialog', { name: '¿Eliminar este anuncio?' })
    await user.click(within(dialogo).getByRole('button', { name: 'Sí, eliminar' }))
    await vi.waitFor(() => expect(screen.queryByText('Kia Rio 2020')).not.toBeInTheDocument())
    expect(llamadasA('DELETE', '/anuncios/5')).toHaveLength(1)
    expect(screen.getByText('Ford Ka 2020')).toBeInTheDocument()
  })

  it('CA-11.10 sin anuncios muestra el mensaje y el botón Publicar anuncio', async () => {
    await abrir([])

    expect(await screen.findByText('Aún no tienes anuncios.')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Publicar anuncio' }).length).toBeGreaterThan(0)
  })

  it('CA-11.11 si la acción falla muestra el detail y conserva el estado', async () => {
    await abrir([gestion(5, 'aprobado')], {
      'POST /anuncios/5/pausar': () => json({ detail: 'Solo se pueden pausar anuncios aprobados.' }, 409),
    })
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Pausar' }))

    expect(await screen.findByText('Solo se pueden pausar anuncios aprobados.')).toBeInTheDocument()
    expect(filaDe('Kia Rio 2020').getByText('Aprobado')).toBeInTheDocument()
  })

  it('CA-11.12 muestra el aviso al llegar después de publicar', async () => {
    await abrir([], {}, { aviso: 'Tu anuncio quedó pendiente de revisión.' })

    expect(screen.getByText('Tu anuncio quedó pendiente de revisión.')).toBeInTheDocument()
  })
})
