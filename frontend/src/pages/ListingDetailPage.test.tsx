/** Pruebas del detalle del anuncio (`/anuncios/:id`) — criterios CA-9.7 a CA-9.11. */
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { anuncioDetalle } from '../test/anuncioSimulado'
import { instalarApiSimulada, json, renderAt, simularApi } from '../test/apiSimulada'

instalarApiSimulada()

describe('detalle del anuncio', () => {
  it('CA-9.7 muestra el título, el precio, la ficha, las características y la descripción', async () => {
    simularApi({
      'GET /anuncios/7': () => json(anuncioDetalle({ caracteristicas: ['Cámara de reversa'] })),
    })
    renderAt('/anuncios/7')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Hyundai Tucson 2019' }),
    ).toBeInTheDocument()
    expect(screen.getByText('$16,900')).toBeInTheDocument()
    const ficha = within(screen.getByRole('region', { name: 'Ficha técnica' }))
    for (const [nombre, valor] of [
      ['Año', '2019'],
      ['Kilometraje', '72,000 km'],
      ['Condición', 'Usado'],
      ['Tipo de carrocería', 'SUV'],
      ['Transmisión', 'Automática'],
      ['Combustible', 'Gasolina'],
      ['Color', 'Gris'],
      ['Ubicación', 'Ciudad de Panamá'],
    ]) {
      expect(ficha.getByText(nombre)).toBeInTheDocument()
      expect(ficha.getByText(valor)).toBeInTheDocument()
    }
    expect(screen.getByText('Cámara de reversa')).toBeInTheDocument()
    expect(screen.getByText('Un solo dueño, mantenimientos al día.')).toBeInTheDocument()
  })

  it('CA-9.8 la galería muestra la portada y cambia de foto al pulsar una miniatura', async () => {
    simularApi({ 'GET /anuncios/7': () => json(anuncioDetalle()) })
    renderAt('/anuncios/7')
    const user = userEvent.setup()

    const grande = await screen.findByRole('img', { name: /foto 1 de 2/ })
    expect(grande).toHaveAttribute('src', expect.stringContaining('/uploads/anuncios/7/a.jpg'))

    await user.click(screen.getByRole('button', { name: 'Ver foto 2' }))

    expect(screen.getByRole('img', { name: /foto 2 de 2/ })).toHaveAttribute(
      'src',
      expect.stringContaining('/uploads/anuncios/7/b.jpg'),
    )
  })

  it('CA-9.8 la galería cambia de foto al pasar el mouse por una miniatura', async () => {
    simularApi({ 'GET /anuncios/7': () => json(anuncioDetalle()) })
    renderAt('/anuncios/7')
    const user = userEvent.setup()
    await screen.findByRole('img', { name: /foto 1 de 2/ })

    await user.hover(screen.getByRole('button', { name: 'Ver foto 2' }))

    expect(screen.getByRole('img', { name: /foto 2 de 2/ })).toHaveAttribute(
      'src',
      expect.stringContaining('/uploads/anuncios/7/b.jpg'),
    )
  })

  it('CA-9.9 el recuadro de contacto enlaza al vendedor, su teléfono y su email', async () => {
    simularApi({ 'GET /anuncios/7': () => json(anuncioDetalle()) })
    renderAt('/anuncios/7')

    const contacto = within(await screen.findByRole('region', { name: 'Contactar al vendedor' }))
    expect(contacto.getByRole('link', { name: 'Ana Castillo' })).toHaveAttribute('href', '/vendedores/1')
    expect(contacto.getByRole('link', { name: '+507 6000-0000' })).toHaveAttribute(
      'href',
      'tel:+507 6000-0000',
    )
    expect(contacto.getByRole('link', { name: 'ana@example.com' })).toHaveAttribute(
      'href',
      'mailto:ana@example.com',
    )
  })

  it('CA-9.10 avisa cuando el anuncio no es público y muestra el motivo del rechazo', async () => {
    simularApi({
      'GET /anuncios/7': () =>
        json(anuncioDetalle({ estado: 'rechazado', motivo_rechazo: 'Fotos poco claras.' })),
    })
    renderAt('/anuncios/7')

    expect(
      await screen.findByText('Este anuncio no es público. Estado: Rechazado'),
    ).toBeInTheDocument()
    expect(screen.getByText('Motivo del rechazo: Fotos poco claras.')).toBeInTheDocument()
  })

  it('CA-9.11 si la API responde 404 ofrece volver al catálogo', async () => {
    simularApi({ 'GET /anuncios/7': () => json({ detail: 'Anuncio no encontrado.' }, 404) })
    renderAt('/anuncios/7')

    expect(await screen.findByText('Anuncio no encontrado')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Volver al catálogo' })).toHaveAttribute('href', '/')
  })
})
