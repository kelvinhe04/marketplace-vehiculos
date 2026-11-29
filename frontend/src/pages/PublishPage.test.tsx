/** Pruebas de `/publicar` — criterios CA-7.29, CA-7.31 y CA-7.32. */
import { fireEvent, screen } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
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

const foto = (nombre: string) => new File(['contenido'], nombre, { type: 'image/jpeg' })

/** Rellena todos los campos con datos válidos; `cambios` pisa condición y kilometraje. */
async function llenarFormulario(
  user: UserEvent,
  cambios: { condicion?: string; kilometraje?: string } = {},
) {
  await user.type(screen.getByLabelText('Marca'), 'Hyundai')
  await user.type(screen.getByLabelText('Modelo'), 'Tucson')
  await user.type(screen.getByLabelText('Año'), '2019')
  await user.type(screen.getByLabelText('Color'), 'Gris')
  await user.selectOptions(screen.getByLabelText('Tipo de carrocería'), 'suv')
  await user.selectOptions(screen.getByLabelText('Transmisión'), 'automatica')
  await user.selectOptions(screen.getByLabelText('Combustible'), 'gasolina')
  await user.type(screen.getByLabelText('Ubicación'), 'Ciudad de Panamá')
  await user.type(screen.getByLabelText('Precio (USD)'), '16900')
  await user.type(screen.getByLabelText('Kilometraje (km)'), cambios.kilometraje ?? '72000')
  await user.selectOptions(screen.getByLabelText('Condición'), cambios.condicion ?? 'usado')
  await user.type(screen.getByLabelText('Descripción'), 'Un solo dueño, mantenimientos al día.')
}

function conVendedor(extra: Record<string, () => Response> = {}) {
  localStorage.setItem(TOKEN, 'tok-7')
  simularApi({ 'GET /auth/me': () => json(usuario('vendedor')), ...extra })
}

describe('publicar anuncio', () => {
  it('CA-7.29 muestra el error junto al campo y no llama a la API si el formulario no es válido', async () => {
    conVendedor()
    renderAt('/publicar')
    const user = userEvent.setup()
    await screen.findByRole('button', { name: 'Publicar anuncio' })

    await llenarFormulario(user, { condicion: 'nuevo', kilometraje: '501' })
    await user.click(screen.getByRole('button', { name: 'Publicar anuncio' }))

    expect(screen.getByLabelText('Kilometraje (km)')).toHaveAccessibleDescription(
      'Un vehículo nuevo debe tener como máximo 500 km.',
    )
    expect(llamadasA('POST', '/anuncios')).toHaveLength(0)
  })

  it('CA-7.31 y CA-7.32 acepta fotos elegidas o arrastradas, marca la portada y publica en dos pasos', async () => {
    conVendedor({
      'POST /anuncios': () => json(anuncioDetalle({ id: 5, estado: 'pendiente', fotos: [] }), 201),
      'POST /anuncios/5/fotos': () =>
        json([{ id: 1, url: 'https://cdn.example/1.jpg', orden: 0 }], 201),
    })
    const router = renderAt('/publicar')
    const user = userEvent.setup()
    await screen.findByRole('button', { name: 'Publicar anuncio' })

    await llenarFormulario(user)
    await user.upload(screen.getByLabelText('Fotos'), foto('primera.jpg'))
    fireEvent.drop(screen.getByRole('group', { name: 'Zona para arrastrar fotos' }), {
      dataTransfer: { files: [foto('segunda.jpg')] },
    })

    expect(await screen.findAllByRole('img')).toHaveLength(2)
    expect(screen.getAllByText('Portada')).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Publicar anuncio' }))

    expect(await screen.findByText('Tu anuncio quedó pendiente de revisión.')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/mis-anuncios')
    const entrada = JSON.parse(String(llamadasA('POST', '/anuncios')[0][1]?.body)) as unknown
    expect(entrada).toMatchObject({
      marca: 'Hyundai',
      anio: 2019,
      precio: 16900,
      condicion: 'usado',
    })
    const enviadas = (llamadasA('POST', '/anuncios/5/fotos')[0][1]?.body as FormData).getAll(
      'archivos',
    ) as File[]
    expect(enviadas.map((archivo) => archivo.name)).toEqual(['primera.jpg', 'segunda.jpg'])
  })
})
