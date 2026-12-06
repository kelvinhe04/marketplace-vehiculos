/** Pruebas de `/anuncios/:id/editar` — criterios CA-7.34 a CA-7.36 y las acciones del anuncio. */
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AnuncioDetalle } from '../api/types'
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

const AVISO_REVISION =
  'Al guardar, el anuncio vuelve a revisión y no se mostrará hasta que el administrador lo apruebe.'

/** Abre la edición del anuncio 7 como su dueño. */
async function abrirEdicion(anuncio: AnuncioDetalle, extra: Record<string, () => Response> = {}) {
  localStorage.setItem(TOKEN, 'tok-7')
  simularApi({
    'GET /auth/me': () => json(usuario('vendedor')),
    'GET /anuncios/7': () => json(anuncio),
    ...extra,
  })
  const router = renderAt('/anuncios/7/editar')
  await screen.findByRole('button', { name: 'Guardar cambios' })
  return router
}

describe('editar anuncio', () => {
  it('CA-7.34 y CA-7.35 viene lleno, avisa que vuelve a revisión y guarda con PUT', async () => {
    await abrirEdicion(anuncioDetalle({ estado: 'aprobado' }), {
      'PUT /anuncios/7': () => json(anuncioDetalle({ estado: 'pendiente', color: 'Rojo' })),
    })
    const user = userEvent.setup()

    expect(screen.getByLabelText('Marca')).toHaveValue('Hyundai')
    expect(screen.getByText(AVISO_REVISION)).toBeInTheDocument()

    await user.clear(screen.getByLabelText('Color'))
    await user.type(screen.getByLabelText('Color'), 'Rojo')
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByText('Cambios guardados.')).toBeInTheDocument()
    expect(JSON.parse(String(llamadasA('PUT', '/anuncios/7')[0][1]?.body))).toMatchObject({
      color: 'Rojo',
    })
    // Ya quedó pendiente: el aviso deja de mostrarse.
    expect(screen.queryByText(AVISO_REVISION)).not.toBeInTheDocument()
  })

  it('CA-7.36 quita una foto solo si se confirma y actualiza la lista', async () => {
    await abrirEdicion(anuncioDetalle(), {
      'DELETE /anuncios/7/fotos/31': () =>
        json([{ id: 32, url: '/uploads/anuncios/7/b.jpg', orden: 0 }]),
    })
    const user = userEvent.setup()
    expect(screen.getAllByRole('img')).toHaveLength(2)

    await user.click(screen.getAllByRole('button', { name: 'Quitar' })[0])
    let dialogo = await screen.findByRole('dialog', { name: '¿Quitar esta foto?' })
    await user.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(llamadasA('DELETE', '/anuncios/7/fotos/31')).toHaveLength(0)

    await user.click(screen.getAllByRole('button', { name: 'Quitar' })[0])
    dialogo = await screen.findByRole('dialog', { name: '¿Quitar esta foto?' })
    await user.click(within(dialogo).getByRole('button', { name: 'Sí, quitar' }))
    await waitFor(() => expect(screen.getAllByRole('img')).toHaveLength(1))
    expect(llamadasA('DELETE', '/anuncios/7/fotos/31')).toHaveLength(1)
  })

  it('pausa el anuncio, lo puede reanudar y solo lo elimina si se confirma', async () => {
    const router = await abrirEdicion(anuncioDetalle({ estado: 'aprobado' }), {
      'POST /anuncios/7/pausar': () => json(anuncioDetalle({ estado: 'pausado' })),
      'DELETE /anuncios/7': () => new Response(null, { status: 204 }),
    })
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Pausar' }))
    await user.click(
      within(await screen.findByRole('dialog', { name: '¿Pausar este anuncio?' })).getByRole('button', {
        name: 'Sí, pausar',
      }),
    )
    expect(await screen.findByRole('button', { name: 'Reanudar' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pausar' })).not.toBeInTheDocument()
    expect(screen.getByText('Pausado')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Eliminar' }))
    await user.click(
      within(await screen.findByRole('dialog', { name: '¿Eliminar este anuncio?' })).getByRole('button', {
        name: 'Cancelar',
      }),
    )
    expect(llamadasA('DELETE', '/anuncios/7')).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'Eliminar' }))
    await user.click(
      within(await screen.findByRole('dialog', { name: '¿Eliminar este anuncio?' })).getByRole('button', {
        name: 'Sí, eliminar',
      }),
    )
    await waitFor(() => expect(router.state.location.pathname).toBe('/mis-anuncios'))
    expect(llamadasA('DELETE', '/anuncios/7')).toHaveLength(1)
  })
})
