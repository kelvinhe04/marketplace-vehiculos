/** Pruebas del encabezado con y sin sesión — criterios CA-6.21 y CA-6.22. */
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { get } from '../api/client'
import type { Rol } from '../api/types'
import { CLAVE_COMPARADOR } from '../lib/comparador'
import {
  TOKEN,
  conSesion,
  enviarLogin,
  instalarApiSimulada,
  json,
  llamadasA,
  menuPrincipal,
  renderAt,
  simularApi,
  usuario,
} from '../test/apiSimulada'

instalarApiSimulada()

/** Abre la app con un token guardado y espera a que el encabezado muestre al usuario. */
async function conSesionIniciada(rol: Rol, path = '/', nombre = 'Ana Castillo') {
  localStorage.setItem(TOKEN, 'tok-3')
  simularApi({ 'GET /auth/me': () => json(usuario(rol, nombre)) })
  const router = renderAt(path)
  await within(menuPrincipal()).findByText(nombre)
  return router
}

describe('CA-6.21 enlaces del encabezado según la sesión', () => {
  it('CA-6.21 sin sesión muestra "Iniciar sesión" y "Registrarse", y no el nombre ni "Cerrar sesión"', () => {
    renderAt('/')

    const menu = menuPrincipal()
    expect(within(menu).getByRole('link', { name: 'Iniciar sesión' })).toHaveAttribute('href', '/login')
    expect(within(menu).getByRole('link', { name: 'Registrarse' })).toHaveAttribute('href', '/registro')
    expect(within(menu).queryByRole('button', { name: 'Cerrar sesión' })).not.toBeInTheDocument()
    for (const nombre of ['Mis anuncios', 'Publicar', 'Panel admin']) {
      expect(within(menu).queryByRole('link', { name: nombre })).not.toBeInTheDocument()
    }
    expect(llamadasA('GET', '/auth/me')).toHaveLength(0)
  })

  it.each([
    ['comprador', [], ['Mis anuncios', 'Publicar', 'Panel admin']],
    ['vendedor', ['Mis anuncios', 'Publicar'], ['Panel admin']],
    ['admin', ['Panel admin'], ['Mis anuncios', 'Publicar']],
  ] as const)(
    'CA-6.21 un %s con sesión ve su nombre, "Cerrar sesión" y los enlaces de su rol',
    async (rol, visibles, ocultos) => {
      await conSesionIniciada(rol, '/', 'Luis Pérez')

      const menu = menuPrincipal()
      expect(within(menu).getByText('Luis Pérez')).toBeInTheDocument()
      expect(within(menu).getByRole('button', { name: 'Cerrar sesión' })).toBeInTheDocument()
      expect(within(menu).queryByRole('link', { name: 'Iniciar sesión' })).not.toBeInTheDocument()
      expect(within(menu).queryByRole('link', { name: 'Registrarse' })).not.toBeInTheDocument()
      for (const nombre of visibles) {
        expect(within(menu).getByRole('link', { name: nombre })).toBeInTheDocument()
      }
      for (const nombre of ocultos) {
        expect(within(menu).queryByRole('link', { name: nombre })).not.toBeInTheDocument()
      }
    },
  )

  it('CA-6.21 los enlaces del vendedor llevan a /mis-anuncios y /publicar', async () => {
    await conSesionIniciada('vendedor')

    expect(within(menuPrincipal()).getByRole('link', { name: 'Mis anuncios' })).toHaveAttribute(
      'href',
      '/mis-anuncios',
    )
    expect(within(menuPrincipal()).getByRole('link', { name: 'Publicar' })).toHaveAttribute(
      'href',
      '/publicar',
    )
  })

  it('CA-6.21 el enlace "Panel admin" del administrador lleva a /admin', async () => {
    await conSesionIniciada('admin')

    expect(within(menuPrincipal()).getByRole('link', { name: 'Panel admin' })).toHaveAttribute(
      'href',
      '/admin',
    )
  })

  it('CA-6.21 el encabezado cambia al iniciar sesión sin recargar la página', async () => {
    simularApi({ 'POST /auth/login': conSesion('vendedor', 'tok-9', 'Ana Castillo') })
    renderAt('/login')
    expect(within(menuPrincipal()).getByRole('link', { name: 'Registrarse' })).toBeInTheDocument()

    await enviarLogin(userEvent.setup())

    await waitFor(() =>
      expect(within(menuPrincipal()).getByText('Ana Castillo')).toBeInTheDocument(),
    )
    expect(within(menuPrincipal()).getByRole('link', { name: 'Mis anuncios' })).toBeInTheDocument()
    expect(within(menuPrincipal()).queryByRole('link', { name: 'Registrarse' })).not.toBeInTheDocument()
  })
})

describe('CA-6.22 cerrar sesión', () => {
  it('CA-6.22 borra el token, el encabezado vuelve a "Iniciar sesión" y navega a /', async () => {
    const router = await conSesionIniciada('comprador', '/comparar')
    expect(localStorage.getItem(TOKEN)).toBe('tok-3')
    const user = userEvent.setup()

    await user.click(within(menuPrincipal()).getByRole('button', { name: 'Cerrar sesión' }))
    await user.click(within(await screen.findByRole('dialog', { name: '¿Cerrar sesión?' })).getByRole('button', { name: 'Salir' }))

    expect(await within(menuPrincipal()).findByRole('link', { name: 'Iniciar sesión' })).toBeInTheDocument()
    expect(localStorage.getItem(TOKEN)).toBeNull()
    expect(router.state.location.pathname).toBe('/')
    expect(screen.getByRole('heading', { level: 1, name: 'Encuentra tu próximo vehículo' })).toBeInTheDocument()
    expect(within(menuPrincipal()).queryByText('Ana Castillo')).not.toBeInTheDocument()
    expect(within(menuPrincipal()).getByRole('link', { name: 'Registrarse' })).toBeInTheDocument()
  })

  it('CA-6.22 vacía la selección para comparar y la barra desaparece', async () => {
    localStorage.setItem(CLAVE_COMPARADOR, JSON.stringify([7, 12]))
    await conSesionIniciada('comprador', '/comparar')
    const user = userEvent.setup()
    expect(screen.getByRole('region', { name: 'Selección para comparar' })).toBeInTheDocument()

    await user.click(within(menuPrincipal()).getByRole('button', { name: 'Cerrar sesión' }))
    // Mientras el modal está abierto la sesión y la selección siguen intactas.
    expect(JSON.parse(localStorage.getItem(CLAVE_COMPARADOR) ?? '[]')).toEqual([7, 12])
    await user.click(within(await screen.findByRole('dialog', { name: '¿Cerrar sesión?' })).getByRole('button', { name: 'Salir' }))

    await within(menuPrincipal()).findByRole('link', { name: 'Iniciar sesión' })
    expect(JSON.parse(localStorage.getItem(CLAVE_COMPARADOR) ?? '[]')).toEqual([])
    expect(screen.queryByRole('region', { name: 'Selección para comparar' })).not.toBeInTheDocument()
  })

  it.each([
    ['vendedor', '/mis-anuncios'],
    ['vendedor', '/publicar'],
    ['admin', '/admin'],
  ] as const)(
    'CA-6.22 un %s que cierra sesión en %s va a / y no es enviado a /login',
    async (rol, pagina) => {
      const router = await conSesionIniciada(rol, pagina)
      const user = userEvent.setup()

      await user.click(within(menuPrincipal()).getByRole('button', { name: 'Cerrar sesión' }))
    await user.click(within(await screen.findByRole('dialog', { name: '¿Cerrar sesión?' })).getByRole('button', { name: 'Salir' }))

      expect(await within(menuPrincipal()).findByRole('link', { name: 'Iniciar sesión' })).toBeInTheDocument()
      expect(router.state.location.pathname).toBe('/')
      expect(localStorage.getItem(TOKEN)).toBeNull()
      expect(screen.queryByText('Tu sesión expiró. Inicia sesión de nuevo.')).not.toBeInTheDocument()
    },
  )

  it('CA-6.22 después de cerrar sesión, una página protegida lleva a /login', async () => {
    const router = await conSesionIniciada('vendedor')
    const user = userEvent.setup()
    await user.click(within(menuPrincipal()).getByRole('button', { name: 'Cerrar sesión' }))
    await user.click(within(await screen.findByRole('dialog', { name: '¿Cerrar sesión?' })).getByRole('button', { name: 'Salir' }))
    await within(menuPrincipal()).findByRole('link', { name: 'Iniciar sesión' })

    await user.click(within(menuPrincipal()).getByRole('link', { name: 'Iniciar sesión' }))
    expect(router.state.location.pathname).toBe('/login')
    await act(async () => {
      await router.navigate('/mis-anuncios')
    })

    expect(await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
  })
})

describe('CA-6.29 modal de confirmación al cerrar sesión', () => {
  it('CA-6.29 muestra el modal con su texto y la sesión sigue iniciada hasta pulsar Salir', async () => {
    await conSesionIniciada('comprador')
    const user = userEvent.setup()

    await user.click(within(menuPrincipal()).getByRole('button', { name: 'Cerrar sesión' }))

    const dialogo = await screen.findByRole('dialog', { name: '¿Cerrar sesión?' })
    expect(
      within(dialogo).getByText('Tendrás que iniciar sesión de nuevo para publicar anuncios o guardar favoritos.'),
    ).toBeInTheDocument()
    expect(within(dialogo).getByRole('button', { name: 'Cancelar' })).toBeInTheDocument()
    expect(within(dialogo).getByRole('button', { name: 'Salir' })).toHaveFocus()
    expect(localStorage.getItem(TOKEN)).toBe('tok-3')
  })

  it('CA-6.29 Cancelar, Escape y un clic fuera cierran el modal sin cerrar la sesión', async () => {
    await conSesionIniciada('comprador')
    const user = userEvent.setup()
    const abrir = () => user.click(within(menuPrincipal()).getByRole('button', { name: 'Cerrar sesión' }))
    const cerrado = () => expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await abrir()
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancelar' }))
    cerrado()

    await abrir()
    await screen.findByRole('dialog')
    await user.keyboard('{Escape}')
    cerrado()

    await abrir()
    await user.click((await screen.findByRole('dialog')).parentElement!)
    cerrado()

    expect(localStorage.getItem(TOKEN)).toBe('tok-3')
    expect(within(menuPrincipal()).getByText('Ana Castillo')).toBeInTheDocument()
  })

  it('CA-6.31 el foco da la vuelta dentro del modal y vuelve al botón al cerrarlo', async () => {
    await conSesionIniciada('comprador')
    const user = userEvent.setup()
    const boton = within(menuPrincipal()).getByRole('button', { name: 'Cerrar sesión' })

    await user.click(boton)
    const dialogo = await screen.findByRole('dialog')
    expect(within(dialogo).getByRole('button', { name: 'Salir' })).toHaveFocus()
    await user.tab()
    expect(within(dialogo).getByRole('button', { name: 'Cancelar' })).toHaveFocus()
    await user.tab()
    expect(within(dialogo).getByRole('button', { name: 'Salir' })).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(boton).toHaveFocus()
  })
})

describe('CA-6.32 modal de sesión cerrada', () => {
  async function salir() {
    await conSesionIniciada('comprador')
    const user = userEvent.setup()
    await user.click(within(menuPrincipal()).getByRole('button', { name: 'Cerrar sesión' }))
    await user.click(within(await screen.findByRole('dialog', { name: '¿Cerrar sesión?' })).getByRole('button', { name: 'Salir' }))
    return user
  }

  it('CA-6.32 después de pulsar Salir se muestra el modal de éxito y la sesión ya está cerrada', async () => {
    await salir()

    const dialogo = await screen.findByRole('dialog', { name: 'Sesión cerrada' })
    expect(within(dialogo).getByText('Cerraste sesión correctamente. ¡Hasta pronto!')).toBeInTheDocument()
    expect(within(dialogo).getByRole('button', { name: 'Aceptar' })).toHaveFocus()
    expect(localStorage.getItem(TOKEN)).toBeNull()
    expect(screen.queryByRole('dialog', { name: '¿Cerrar sesión?' })).not.toBeInTheDocument()
  })

  it.each(['Aceptar', 'Escape', 'fuera'])('CA-6.32 se cierra con %s', async (como) => {
    const user = await salir()
    const dialogo = await screen.findByRole('dialog', { name: 'Sesión cerrada' })

    if (como === 'Aceptar') await user.click(within(dialogo).getByRole('button', { name: 'Aceptar' }))
    else if (como === 'Escape') await user.keyboard('{Escape}')
    else await user.click(dialogo.parentElement!)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('CA-6.32 no aparece cuando la sesión se cierra porque el token venció', async () => {
    localStorage.setItem(TOKEN, 'tok-3')
    simularApi({
      'GET /auth/me': () => json(usuario('comprador')),
      'GET /anuncios': () => json({ detail: 'Sesión inválida o expirada.' }, 401),
    })
    renderAt('/')
    await within(menuPrincipal()).findByText('Ana Castillo')

    await act(async () => {
      await get('/anuncios').catch(() => undefined)
    })

    await screen.findByText('Tu sesión expiró. Inicia sesión de nuevo.')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
