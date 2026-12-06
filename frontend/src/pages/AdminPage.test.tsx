/** Pruebas del panel `/admin` — criterios CA-12.16 a CA-12.22. */
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AnuncioAdmin, ResumenAdmin } from '../api/admin'
import type { Pagina, Usuario } from '../api/types'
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

function anuncioAdmin(cambios: Partial<AnuncioAdmin> = {}): AnuncioAdmin {
  return {
    id: 7,
    marca: 'Hyundai',
    modelo: 'Tucson',
    anio: 2019,
    precio: 16900,
    kilometraje: 72000,
    condicion: 'usado',
    tipo_carroceria: 'suv',
    transmision: 'automatica',
    combustible: 'gasolina',
    ubicacion: 'Panamá',
    foto_portada: null,
    estado: 'pendiente',
    motivo_rechazo: null,
    creado_en: '2026-12-01T10:00:00Z',
    actualizado_en: '2026-12-01T10:00:00Z',
    aprobado_en: null,
    vendedor: { id: 2, nombre: 'María González', email: 'maria@example.com', activo: true },
    ...cambios,
  }
}

function pagina<T>(items: T[]): Pagina<T> {
  return { items, total: items.length, page: 1, page_size: 12, pages: 1 }
}

async function abrirPanel(extra: Record<string, () => Response> = {}) {
  localStorage.setItem(TOKEN, 'tok-admin')
  simularApi({
    'GET /auth/me': () => json(usuario('admin')),
    'GET /admin/anuncios': () => json(pagina([anuncioAdmin()])),
    ...extra,
  })
  renderAt('/admin')
  await screen.findByRole('heading', { name: 'Panel de administración' })
}

describe('panel de administración', () => {
  it('CA-12.16 muestra las cuatro pestañas y abre "Pendientes"', async () => {
    await abrirPanel()

    const pestanas = screen.getAllByRole('tab').map((p) => p.textContent)
    expect(pestanas).toEqual(['Pendientes', 'Anuncios', 'Usuarios', 'Resumen'])
    expect(screen.getByRole('tab', { name: 'Pendientes' })).toHaveAttribute('aria-selected', 'true')
    expect(await screen.findByText('Hyundai Tucson 2019')).toBeInTheDocument()
  })

  it('CA-12.17 pendiente con sus datos y botones; aprobar lo saca de la lista', async () => {
    await abrirPanel({
      'POST /admin/anuncios/7/aprobar': () => json(anuncioDetalle({ estado: 'aprobado' })),
    })
    const user = userEvent.setup()

    expect(await screen.findByText('$16,900')).toBeInTheDocument()
    expect(screen.getByText(/María González/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver' })).toHaveAttribute('href', '/anuncios/7')

    await user.click(screen.getByRole('button', { name: 'Aprobar' }))
    await user.click(within(await screen.findByRole('dialog', { name: '¿Aprobar este anuncio?' })).getByRole('button', { name: 'Sí, aprobar' }))

    expect(await screen.findByText('Anuncio aprobado.')).toBeInTheDocument()
    expect(screen.queryByText('Hyundai Tucson 2019')).not.toBeInTheDocument()
    expect(screen.getByText('No hay anuncios pendientes de revisión.')).toBeInTheDocument()
  })

  it('CA-12.24 aprobar pide confirmación: muestra el texto y no llama a la API hasta confirmar', async () => {
    await abrirPanel({
      'POST /admin/anuncios/7/aprobar': () => json(anuncioDetalle({ estado: 'aprobado' })),
    })
    const user = userEvent.setup()
    await screen.findByText('$16,900')

    await user.click(screen.getByRole('button', { name: 'Aprobar' }))

    const dialogo = await screen.findByRole('dialog', { name: '¿Aprobar este anuncio?' })
    expect(
      within(dialogo).getByText('"Hyundai Tucson 2019" se publicará en el catálogo y el asistente podrá recomendarlo.'),
    ).toBeInTheDocument()
    expect(within(dialogo).getByRole('button', { name: 'Cancelar' })).toBeInTheDocument()
    expect(within(dialogo).getByRole('button', { name: 'Sí, aprobar' })).toHaveFocus()
    expect(llamadasA('POST', '/admin/anuncios/7/aprobar')).toHaveLength(0)
  })

  it.each(['Cancelar', 'Escape', 'fuera'])('CA-12.24 %s cierra el modal sin aprobar', async (como) => {
    await abrirPanel({
      'POST /admin/anuncios/7/aprobar': () => json(anuncioDetalle({ estado: 'aprobado' })),
    })
    const user = userEvent.setup()
    await screen.findByText('$16,900')
    await user.click(screen.getByRole('button', { name: 'Aprobar' }))
    const dialogo = await screen.findByRole('dialog', { name: '¿Aprobar este anuncio?' })

    if (como === 'Cancelar') await user.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))
    else if (como === 'Escape') await user.keyboard('{Escape}')
    else await user.click(dialogo.parentElement!)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(llamadasA('POST', '/admin/anuncios/7/aprobar')).toHaveLength(0)
    expect(screen.getByText('Hyundai Tucson 2019')).toBeInTheDocument()
  })

  it('CA-12.24 en la pestaña Anuncios también pide confirmación antes de aprobar', async () => {
    await abrirPanel({
      'POST /admin/anuncios/7/aprobar': () => json(anuncioDetalle({ estado: 'aprobado' })),
    })
    const user = userEvent.setup()
    await user.click(screen.getByRole('tab', { name: 'Anuncios' }))

    await user.click(await screen.findByRole('button', { name: 'Aprobar' }))
    expect(llamadasA('POST', '/admin/anuncios/7/aprobar')).toHaveLength(0)
    await user.click(within(await screen.findByRole('dialog', { name: '¿Aprobar este anuncio?' })).getByRole('button', { name: 'Sí, aprobar' }))

    await waitFor(() => expect(llamadasA('POST', '/admin/anuncios/7/aprobar')).toHaveLength(1))
    const fila = screen.getByRole('link', { name: 'Hyundai Tucson 2019' }).closest('tr')!
    await waitFor(() => expect(within(fila).getByText('Aprobado')).toBeInTheDocument())
  })

  it('CA-12.17 sin pendientes muestra el mensaje vacío', async () => {
    await abrirPanel({ 'GET /admin/anuncios': () => json(pagina([])) })
    expect(await screen.findByText('No hay anuncios pendientes de revisión.')).toBeInTheDocument()
  })

  it('CA-12.18 rechazar pide un motivo de al menos 5 caracteres y lo envía', async () => {
    await abrirPanel({
      'POST /admin/anuncios/7/rechazar': () =>
        json(anuncioDetalle({ estado: 'rechazado', motivo_rechazo: 'Fotos borrosas.' })),
    })
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Rechazar' }))
    const dialogo = within(screen.getByRole('dialog'))
    const confirmar = dialogo.getByRole('button', { name: 'Confirmar rechazo' })
    expect(confirmar).toBeDisabled()

    await user.type(dialogo.getByLabelText('Motivo del rechazo'), 'abcd')
    expect(confirmar).toBeDisabled()
    await user.type(dialogo.getByLabelText('Motivo del rechazo'), 'e')
    expect(confirmar).toBeEnabled()
    await user.click(confirmar)

    expect(await screen.findByText('Anuncio rechazado.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByText('Hyundai Tucson 2019')).not.toBeInTheDocument()
    const [, init] = llamadasA('POST', '/admin/anuncios/7/rechazar')[0]
    expect(JSON.parse(String(init?.body))).toEqual({ motivo: 'abcde' })
  })

  it('CA-12.18 si la API rechaza el envío, muestra su error en el diálogo', async () => {
    await abrirPanel({
      'POST /admin/anuncios/7/rechazar': () =>
        json({ detail: 'Solo se puede rechazar un anuncio pendiente.' }, 400),
    })
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Rechazar' }))
    await user.type(screen.getByLabelText('Motivo del rechazo'), 'Motivo válido')
    await user.click(screen.getByRole('button', { name: 'Confirmar rechazo' }))

    expect(
      await within(screen.getByRole('dialog')).findByText(
        'Solo se puede rechazar un anuncio pendiente.',
      ),
    ).toBeInTheDocument()
  })

  it('CA-12.19 la pestaña Anuncios filtra por estado y muestra las acciones de cada fila', async () => {
    const filas = [
      anuncioAdmin({ id: 1, modelo: 'Pendiente', estado: 'pendiente' }),
      anuncioAdmin({ id: 2, modelo: 'Aprobado', estado: 'aprobado' }),
      anuncioAdmin({ id: 3, modelo: 'Pausado', estado: 'pausado' }),
      anuncioAdmin({ id: 4, modelo: 'Rechazado', estado: 'rechazado' }),
      anuncioAdmin({ id: 5, modelo: 'Retirado', estado: 'retirado' }),
    ]
    await abrirPanel({ 'GET /admin/anuncios': () => json(pagina(filas)) })
    const user = userEvent.setup()

    await user.click(screen.getByRole('tab', { name: 'Anuncios' }))
    await screen.findByRole('link', { name: 'Hyundai Retirado 2019' })

    const opciones = within(screen.getByLabelText('Estado'))
      .getAllByRole('option')
      .map((o) => o.textContent)
    expect(opciones).toEqual(['Todos', 'Pendiente', 'Aprobado', 'Rechazado', 'Pausado', 'Retirado'])

    const acciones = (modelo: string) =>
      within(screen.getByRole('link', { name: `Hyundai ${modelo} 2019` }).closest('tr')!)
        .queryAllByRole('button')
        .map((b) => b.textContent)
    expect(acciones('Pendiente')).toEqual(['Aprobar', 'Rechazar'])
    expect(acciones('Aprobado')).toEqual(['Retirar'])
    expect(acciones('Pausado')).toEqual(['Retirar'])
    expect(acciones('Rechazado')).toEqual([])
    expect(acciones('Retirado')).toEqual([])

    await user.selectOptions(screen.getByLabelText('Estado'), 'aprobado')
    await waitFor(() =>
      expect(
        llamadasA('GET', '/admin/anuncios').some(([url]) => String(url).includes('estado=aprobado')),
      ).toBe(true),
    )
  })

  it('CA-12.20 retirar pide confirmación y deja la fila en "Retirado"', async () => {
    await abrirPanel({
      'GET /admin/anuncios': () => json(pagina([anuncioAdmin({ estado: 'aprobado' })])),
      'POST /admin/anuncios/7/retirar': () => json(anuncioDetalle({ estado: 'retirado' })),
    })
    const user = userEvent.setup()
    await user.click(screen.getByRole('tab', { name: 'Anuncios' }))

    await user.click(await screen.findByRole('button', { name: 'Retirar' }))
    let dialogo = await screen.findByRole('dialog', { name: '¿Retirar este anuncio?' })
    expect(within(dialogo).getByText('Dejará de mostrarse y no se podrá volver a publicar.')).toBeInTheDocument()
    await user.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(llamadasA('POST', '/admin/anuncios/7/retirar')).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'Retirar' }))
    dialogo = await screen.findByRole('dialog', { name: '¿Retirar este anuncio?' })
    await user.click(within(dialogo).getByRole('button', { name: 'Sí, retirar' }))
    const fila = screen.getByRole('link', { name: 'Hyundai Tucson 2019' }).closest('tr')!
    await waitFor(() => expect(within(fila).getByText('Retirado')).toBeInTheDocument())
    expect(within(fila).queryByRole('button')).not.toBeInTheDocument()
  })

  it('CA-12.21 la pestaña Usuarios activa y desactiva, y no da botón al propio admin', async () => {
    const otro: Usuario = {
      ...usuario('vendedor', 'María González'),
      id: 2,
      email: 'maria@example.com',
    }
    await abrirPanel({
      'GET /admin/usuarios': () => json(pagina([usuario('admin', 'Ana Admin'), otro])),
      'PATCH /admin/usuarios/2': () => json({ ...otro, activo: false }),
    })
    const user = userEvent.setup()
    await user.click(screen.getByRole('tab', { name: 'Usuarios' }))

    const filaAdmin = (await screen.findByText('Ana Admin')).closest('tr')!
    expect(within(filaAdmin).getByText('Activo')).toBeInTheDocument()
    expect(within(filaAdmin).queryByRole('button')).not.toBeInTheDocument()

    const filaOtro = screen.getByText('María González').closest('tr')!
    expect(within(filaOtro).getByText('Vendedor')).toBeInTheDocument()
    await user.click(within(filaOtro).getByRole('button', { name: 'Desactivar' }))

    const dialogo = await screen.findByRole('dialog', { name: '¿Desactivar a María González?' })
    expect(
      within(dialogo).getByText('No podrá iniciar sesión y sus anuncios dejarán de ser públicos.'),
    ).toBeInTheDocument()
    await user.click(within(dialogo).getByRole('button', { name: 'Sí, desactivar' }))
    await waitFor(() => expect(within(filaOtro).getByText('Inactivo')).toBeInTheDocument())
    expect(within(filaOtro).getByRole('button', { name: 'Activar' })).toBeInTheDocument()
    const [, init] = llamadasA('PATCH', '/admin/usuarios/2')[0]
    expect(JSON.parse(String(init?.body))).toEqual({ activo: false })
  })

  it('CA-12.22 la pestaña Resumen muestra los totales de la API', async () => {
    const resumen: ResumenAdmin = {
      usuarios: { total: 5, por_rol: { comprador: 1, vendedor: 3, admin: 1 } },
      anuncios: {
        total: 30,
        por_estado: { pendiente: 3, aprobado: 24, rechazado: 1, pausado: 1, retirado: 1 },
      },
    }
    await abrirPanel({ 'GET /admin/resumen': () => json(resumen) })
    const user = userEvent.setup()
    await user.click(screen.getByRole('tab', { name: 'Resumen' }))

    const usuarios = within(await screen.findByRole('region', { name: 'Usuarios' }))
    expect(usuarios.getByText('5')).toBeInTheDocument()
    expect(usuarios.getByText('Vendedores').nextSibling).toHaveTextContent('3')
    const anuncios = within(screen.getByRole('region', { name: 'Anuncios' }))
    expect(anuncios.getByText('30')).toBeInTheDocument()
    expect(anuncios.getByText('Aprobado').nextSibling).toHaveTextContent('24')
  })

  it('un comprador no entra al panel', async () => {
    localStorage.setItem(TOKEN, 'tok')
    simularApi({ 'GET /auth/me': () => json(usuario('comprador')) })
    renderAt('/admin')
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Panel de administración' })).toBeNull(),
    )
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
  })
})
