/** Pruebas de la página `/registro` — criterios CA-6.15 a CA-6.18 y CA-6.28. */
import { screen, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import {
  TOKEN,
  conSesion,
  fetchMock,
  instalarApiSimulada,
  json,
  llamadasA,
  menuPrincipal,
  renderAt,
  simularApi,
} from '../test/apiSimulada'

instalarApiSimulada()

async function llenar(
  user: UserEvent,
  campos: { nombre?: string; email?: string; password?: string; telefono?: string },
) {
  if (campos.nombre) await user.type(screen.getByLabelText('Nombre'), campos.nombre)
  if (campos.email) await user.type(screen.getByLabelText('Email'), campos.email)
  if (campos.password) await user.type(screen.getByLabelText('Contraseña'), campos.password)
  // Su etiqueta depende del rol elegido: "Teléfono" (vendedor) o "Teléfono (opcional)" (comprador).
  if (campos.telefono) await user.type(screen.getByLabelText(/^Teléfono/), campos.telefono)
}

const crearCuenta = () => screen.getByRole('button', { name: 'Crear cuenta' })

describe('CA-6.15 formulario de registro', () => {
  it('CA-6.15 muestra los campos, la elección de rol y el botón "Crear cuenta"', () => {
    renderAt('/registro')

    expect(screen.getByRole('heading', { level: 1, name: 'Crear cuenta' })).toBeInTheDocument()
    expect(screen.getByLabelText('Nombre')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toBeInTheDocument()
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('type', 'password')
    expect(screen.getByLabelText('Teléfono (opcional)')).toBeInTheDocument()
    expect(crearCuenta()).toBeInTheDocument()
  })

  it('CA-6.15 la elección de rol tiene las opciones "Comprador" y "Vendedor" bajo "Tipo de cuenta"', async () => {
    renderAt('/registro')
    const user = userEvent.setup()

    const tipoDeCuenta = screen.getByRole('group', { name: 'Tipo de cuenta' })
    const opciones = within(tipoDeCuenta).getAllByRole('radio')
    expect(opciones.map((opcion) => opcion.getAttribute('value'))).toEqual(['comprador', 'vendedor'])
    const comprador = within(tipoDeCuenta).getByRole('radio', { name: 'Comprador' })
    const vendedor = within(tipoDeCuenta).getByRole('radio', { name: 'Vendedor' })

    // Siempre hay un rol elegido y solo uno a la vez.
    expect(opciones.filter((opcion) => (opcion as HTMLInputElement).checked)).toHaveLength(1)
    await user.click(vendedor)
    expect(vendedor).toBeChecked()
    expect(comprador).not.toBeChecked()
    await user.click(comprador)
    expect(comprador).toBeChecked()
    expect(vendedor).not.toBeChecked()
  })

  it('CA-6.15 el teléfono es opcional: sin él no se muestra ningún error', async () => {
    renderAt('/registro')
    const user = userEvent.setup()

    await llenar(user, { nombre: 'Ana Castillo', email: 'ana@example.com', password: 'una-clave-segura' })
    simularApi({ 'POST /auth/registro': conSesion('comprador', 'tok-1', 'Ana Castillo', 201) })
    await user.click(crearCuenta())

    expect(await within(menuPrincipal()).findByText('Ana Castillo')).toBeInTheDocument()
  })
})

describe('CA-6.15 etiqueta del teléfono según el rol', () => {
  it('CA-6.15 con "Comprador" elegido (el rol por defecto) la etiqueta es "Teléfono (opcional)"', () => {
    renderAt('/registro')

    expect(screen.getByRole('radio', { name: 'Comprador' })).toBeChecked()
    expect(screen.getByLabelText('Teléfono (opcional)')).toBeInTheDocument()
    expect(screen.queryByLabelText('Teléfono')).not.toBeInTheDocument()
  })

  it('CA-6.15 con "Vendedor" elegido la etiqueta es "Teléfono"', async () => {
    renderAt('/registro')
    const user = userEvent.setup()

    await user.click(screen.getByRole('radio', { name: 'Vendedor' }))

    expect(screen.getByLabelText('Teléfono')).toBeInTheDocument()
    expect(screen.queryByLabelText('Teléfono (opcional)')).not.toBeInTheDocument()
    expect(screen.queryByText('Teléfono (opcional)')).not.toBeInTheDocument()
  })

  it('CA-6.15 la etiqueta sigue al rol cada vez que se cambia y conserva lo escrito', async () => {
    renderAt('/registro')
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Teléfono (opcional)'), '+507 6000-1111')

    await user.click(screen.getByRole('radio', { name: 'Vendedor' }))
    expect(screen.getByLabelText('Teléfono')).toHaveValue('+507 6000-1111')

    await user.click(screen.getByRole('radio', { name: 'Comprador' }))
    expect(screen.getByLabelText('Teléfono (opcional)')).toHaveValue('+507 6000-1111')
    expect(screen.queryByLabelText('Teléfono')).not.toBeInTheDocument()
  })
})

describe('CA-6.28 el teléfono es obligatorio para el vendedor', () => {
  const datosValidos = {
    nombre: 'Ana Castillo',
    email: 'ana@example.com',
    password: 'una-clave-segura',
  }

  it('CA-6.28 con "Vendedor" y el teléfono vacío muestra "Este campo es obligatorio." junto al teléfono y no llama a la API', async () => {
    renderAt('/registro')
    const user = userEvent.setup()

    await user.click(screen.getByRole('radio', { name: 'Vendedor' }))
    await llenar(user, datosValidos)
    await user.click(crearCuenta())

    expect(screen.getAllByText('Este campo es obligatorio.')).toHaveLength(1)
    // El mensaje queda junto al campo del teléfono y solo en él.
    expect(screen.getByLabelText('Teléfono')).toHaveAccessibleDescription('Este campo es obligatorio.')
    expect(screen.getByLabelText('Teléfono')).toBeInvalid()
    for (const campo of ['Nombre', 'Email', 'Contraseña']) {
      expect(screen.getByLabelText(campo)).toBeValid()
    }
    expect(fetchMock).not.toHaveBeenCalled()
    expect(localStorage.getItem(TOKEN)).toBeNull()
  })

  it('CA-6.28 con "Vendedor" y el teléfono con solo espacios también lo marca y no llama a la API', async () => {
    renderAt('/registro')
    const user = userEvent.setup()

    await user.click(screen.getByRole('radio', { name: 'Vendedor' }))
    await llenar(user, { ...datosValidos, telefono: '   ' })
    await user.click(crearCuenta())

    expect(screen.getByLabelText('Teléfono')).toHaveAccessibleDescription('Este campo es obligatorio.')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('CA-6.28 con "Vendedor" y todo vacío marca los cuatro campos y no llama a la API', async () => {
    renderAt('/registro')
    const user = userEvent.setup()

    await user.click(screen.getByRole('radio', { name: 'Vendedor' }))
    await user.click(crearCuenta())

    expect(screen.getAllByText('Este campo es obligatorio.')).toHaveLength(4)
    for (const campo of ['Nombre', 'Email', 'Contraseña', 'Teléfono']) {
      expect(screen.getByLabelText(campo)).toBeInvalid()
    }
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('CA-6.28 con "Vendedor" y una contraseña corta, el error de la contraseña convive con el del teléfono', async () => {
    renderAt('/registro')
    const user = userEvent.setup()

    await user.click(screen.getByRole('radio', { name: 'Vendedor' }))
    await llenar(user, { ...datosValidos, password: '1234567' })
    await user.click(crearCuenta())

    expect(screen.getByLabelText('Contraseña')).toHaveAccessibleDescription(
      'La contraseña debe tener al menos 8 caracteres.',
    )
    expect(screen.getByLabelText('Teléfono')).toHaveAccessibleDescription('Este campo es obligatorio.')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('CA-6.28 con "Vendedor" y un teléfono escrito llama a la API con el rol y el teléfono', async () => {
    simularApi({ 'POST /auth/registro': conSesion('vendedor', 'tok-vendedor', 'Ana Castillo', 201) })
    renderAt('/registro')
    const user = userEvent.setup()

    await user.click(screen.getByRole('radio', { name: 'Vendedor' }))
    await llenar(user, { ...datosValidos, telefono: '+507 6000-1111' })
    await user.click(crearCuenta())

    await user.click(await screen.findByRole('button', { name: 'Continuar' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Mis anuncios' })).toBeInTheDocument()
    expect(llamadasA('POST', '/auth/registro')).toHaveLength(1)
    const [, init] = llamadasA('POST', '/auth/registro')[0]
    expect(JSON.parse(String(init?.body))).toMatchObject({
      rol: 'vendedor',
      telefono: '+507 6000-1111',
    })
    expect(screen.queryByText('Este campo es obligatorio.')).not.toBeInTheDocument()
  })

  it('CA-6.28 con "Comprador" y el teléfono vacío sí llama a POST /auth/registro', async () => {
    simularApi({ 'POST /auth/registro': conSesion('comprador', 'tok-comprador', 'Ana Castillo', 201) })
    const router = renderAt('/registro')
    const user = userEvent.setup()

    await user.click(screen.getByRole('radio', { name: 'Comprador' }))
    await llenar(user, datosValidos)
    await user.click(crearCuenta())

    expect(await within(menuPrincipal()).findByText('Ana Castillo')).toBeInTheDocument()
    expect(llamadasA('POST', '/auth/registro')).toHaveLength(1)
    const [, init] = llamadasA('POST', '/auth/registro')[0]
    expect(JSON.parse(String(init?.body))).toMatchObject({ rol: 'comprador', telefono: null })
    await user.click(await screen.findByRole('button', { name: 'Continuar' }))
    expect(router.state.location.pathname).toBe('/')
    expect(screen.queryByText('Este campo es obligatorio.')).not.toBeInTheDocument()
  })

  it('CA-6.28 con "Comprador" y el teléfono con solo espacios también llama a la API', async () => {
    simularApi({ 'POST /auth/registro': conSesion('comprador', 'tok-comprador', 'Ana Castillo', 201) })
    renderAt('/registro')
    const user = userEvent.setup()

    await llenar(user, { ...datosValidos, telefono: '   ' })
    await user.click(crearCuenta())

    expect(await within(menuPrincipal()).findByText('Ana Castillo')).toBeInTheDocument()
    expect(llamadasA('POST', '/auth/registro')).toHaveLength(1)
  })

  it('CA-6.28 si se pasa de "Vendedor" a "Comprador" el error del teléfono desaparece y ya se puede registrar', async () => {
    simularApi({ 'POST /auth/registro': conSesion('comprador', 'tok-comprador', 'Ana Castillo', 201) })
    renderAt('/registro')
    const user = userEvent.setup()

    await user.click(screen.getByRole('radio', { name: 'Vendedor' }))
    await llenar(user, datosValidos)
    await user.click(crearCuenta())
    expect(screen.getByLabelText('Teléfono')).toBeInvalid()
    expect(fetchMock).not.toHaveBeenCalled()

    await user.click(screen.getByRole('radio', { name: 'Comprador' }))

    expect(screen.getByLabelText('Teléfono (opcional)')).toBeValid()
    expect(screen.queryByText('Este campo es obligatorio.')).not.toBeInTheDocument()
    await user.click(crearCuenta())
    expect(await within(menuPrincipal()).findByText('Ana Castillo')).toBeInTheDocument()
    expect(llamadasA('POST', '/auth/registro')).toHaveLength(1)
  })

  it('CA-6.28 si se pasa de "Comprador" a "Vendedor" con el teléfono vacío, vuelve a exigirlo', async () => {
    renderAt('/registro')
    const user = userEvent.setup()

    await llenar(user, datosValidos)
    await user.click(screen.getByRole('radio', { name: 'Vendedor' }))
    await user.click(crearCuenta())

    expect(screen.getByLabelText('Teléfono')).toHaveAccessibleDescription('Este campo es obligatorio.')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('CA-6.28 si la API responde 422 por el teléfono muestra su detail y conserva los datos', async () => {
    simularApi({
      'POST /auth/registro': () => json({ detail: 'telefono: es obligatorio para vendedores' }, 422),
    })
    renderAt('/registro')
    const user = userEvent.setup()

    await user.click(screen.getByRole('radio', { name: 'Vendedor' }))
    await llenar(user, { ...datosValidos, telefono: '+507 6000-1111' })
    await user.click(crearCuenta())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'telefono: es obligatorio para vendedores',
    )
    expect(screen.getByLabelText('Teléfono')).toHaveValue('+507 6000-1111')
    expect(localStorage.getItem(TOKEN)).toBeNull()
  })
})

describe('CA-6.16 validación del formulario', () => {
  it('CA-6.16 una contraseña de 7 caracteres muestra el error y no llama a la API', async () => {
    renderAt('/registro')
    const user = userEvent.setup()

    await llenar(user, { nombre: 'Ana Castillo', email: 'ana@example.com', password: '1234567' })
    await user.click(crearCuenta())

    const mensaje = 'La contraseña debe tener al menos 8 caracteres.'
    expect(screen.getByText(mensaje)).toBeInTheDocument()
    // El mensaje queda junto al campo de la contraseña.
    expect(screen.getByLabelText('Contraseña')).toHaveAccessibleDescription(mensaje)
    expect(screen.getByLabelText('Contraseña')).toBeInvalid()
    expect(screen.queryByText('Este campo es obligatorio.')).not.toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    ['Nombre', { email: 'ana@example.com', password: 'una-clave-segura' }],
    ['Email', { nombre: 'Ana Castillo', password: 'una-clave-segura' }],
    ['Contraseña', { nombre: 'Ana Castillo', email: 'ana@example.com' }],
  ])(
    'CA-6.16 con el campo "%s" vacío muestra "Este campo es obligatorio." junto a él y no llama a la API',
    async (vacio, campos) => {
      renderAt('/registro')
      const user = userEvent.setup()

      await llenar(user, campos)
      await user.click(crearCuenta())

      expect(screen.getAllByText('Este campo es obligatorio.')).toHaveLength(1)
      expect(screen.getByLabelText(vacio)).toHaveAccessibleDescription('Este campo es obligatorio.')
      expect(fetchMock).not.toHaveBeenCalled()
    },
  )

  it('CA-6.16 un campo con solo espacios cuenta como vacío', async () => {
    renderAt('/registro')
    const user = userEvent.setup()

    await llenar(user, { nombre: '   ', email: 'ana@example.com', password: 'una-clave-segura' })
    await user.click(crearCuenta())

    expect(screen.getByLabelText('Nombre')).toHaveAccessibleDescription('Este campo es obligatorio.')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('CA-6.16 con todo vacío marca los tres campos obligatorios y no el teléfono', async () => {
    renderAt('/registro')
    const user = userEvent.setup()

    await user.click(crearCuenta())

    expect(screen.getAllByText('Este campo es obligatorio.')).toHaveLength(3)
    for (const campo of ['Nombre', 'Email', 'Contraseña']) {
      expect(screen.getByLabelText(campo)).toBeInvalid()
    }
    expect(screen.getByLabelText('Teléfono (opcional)')).toBeValid()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('CA-6.16 una contraseña de exactamente 8 caracteres sí se envía a la API', async () => {
    simularApi({ 'POST /auth/registro': conSesion('comprador', 'tok-1', 'Ana Castillo', 201) })
    renderAt('/registro')
    const user = userEvent.setup()

    await llenar(user, { nombre: 'Ana Castillo', email: 'ana@example.com', password: '12345678' })
    await user.click(crearCuenta())

    expect(await within(menuPrincipal()).findByText('Ana Castillo')).toBeInTheDocument()
    expect(llamadasA('POST', '/auth/registro')).toHaveLength(1)
    expect(screen.queryByText('La contraseña debe tener al menos 8 caracteres.')).not.toBeInTheDocument()
  })
})

describe('CA-6.17 registro exitoso', () => {
  it('CA-6.17 un vendedor guarda el token, ve su nombre en el encabezado y va a /mis-anuncios', async () => {
    simularApi({ 'POST /auth/registro': conSesion('vendedor', 'tok-vendedor', 'Ana Castillo', 201) })
    const router = renderAt('/registro')
    const user = userEvent.setup()

    await user.click(screen.getByRole('radio', { name: 'Vendedor' }))
    await llenar(user, {
      nombre: 'Ana Castillo',
      email: 'ana@example.com',
      password: 'una-clave-segura',
      telefono: '+507 6000-1111',
    })
    await user.click(crearCuenta())

    expect(await screen.findByRole('dialog', { name: '¡Cuenta creada!' })).toBeInTheDocument()
    expect(localStorage.getItem(TOKEN)).toBe('tok-vendedor')
    expect(router.state.location.pathname).toBe('/registro')
    await user.click(await screen.findByRole('button', { name: 'Continuar' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Mis anuncios' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/mis-anuncios')
    expect(localStorage.getItem(TOKEN)).toBe('tok-vendedor')
    expect(within(menuPrincipal()).getByText('Ana Castillo')).toBeInTheDocument()

    const [, init] = llamadasA('POST', '/auth/registro')[0]
    expect(JSON.parse(String(init?.body))).toEqual({
      nombre: 'Ana Castillo',
      email: 'ana@example.com',
      password: 'una-clave-segura',
      telefono: '+507 6000-1111',
      rol: 'vendedor',
    })
  })

  it('CA-6.17 un comprador guarda el token, ve su nombre en el encabezado y va a /', async () => {
    simularApi({ 'POST /auth/registro': conSesion('comprador', 'tok-comprador', 'Luis Pérez', 201) })
    const router = renderAt('/registro')
    const user = userEvent.setup()

    await llenar(user, { nombre: 'Luis Pérez', email: 'luis@example.com', password: 'una-clave-segura' })
    await user.click(screen.getByRole('radio', { name: 'Comprador' }))
    await user.click(crearCuenta())

    expect(await screen.findByRole('dialog', { name: '¡Cuenta creada!' })).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'Continuar' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Encuentra tu próximo vehículo' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
    expect(localStorage.getItem(TOKEN)).toBe('tok-comprador')
    expect(within(menuPrincipal()).getByText('Luis Pérez')).toBeInTheDocument()

    const [, init] = llamadasA('POST', '/auth/registro')[0]
    expect(JSON.parse(String(init?.body))).toMatchObject({ rol: 'comprador', telefono: null })
  })
})

describe('CA-6.18 errores de la API al registrar', () => {
  it('CA-6.18 el 409 muestra "Ya existe una cuenta con ese email." y conserva los datos escritos', async () => {
    simularApi({
      'POST /auth/registro': () => json({ detail: 'Ya existe una cuenta con ese email.' }, 409),
    })
    const router = renderAt('/registro')
    const user = userEvent.setup()

    await user.click(screen.getByRole('radio', { name: 'Vendedor' }))
    await llenar(user, {
      nombre: 'Ana Castillo',
      email: 'ana@example.com',
      password: 'una-clave-segura',
      telefono: '+507 6000-1111',
    })
    await user.click(crearCuenta())

    expect(await screen.findByRole('alert')).toHaveTextContent('Ya existe una cuenta con ese email.')
    expect(screen.getByLabelText('Nombre')).toHaveValue('Ana Castillo')
    expect(screen.getByLabelText('Email')).toHaveValue('ana@example.com')
    expect(screen.getByLabelText('Contraseña')).toHaveValue('una-clave-segura')
    // Con "Vendedor" elegido, el teléfono se llama "Teléfono".
    expect(screen.getByLabelText('Teléfono')).toHaveValue('+507 6000-1111')
    expect(screen.getByRole('radio', { name: 'Vendedor' })).toBeChecked()
    // Sigue en el formulario, sin sesión, y puede corregir el email y reintentar.
    expect(router.state.location.pathname).toBe('/registro')
    expect(localStorage.getItem(TOKEN)).toBeNull()
    expect(crearCuenta()).toBeEnabled()
  })

  it('CA-6.18 después de un 409 se puede corregir el email y registrarse', async () => {
    let intento = 0
    simularApi({
      'POST /auth/registro': () =>
        ++intento === 1
          ? json({ detail: 'Ya existe una cuenta con ese email.' }, 409)
          : conSesion('comprador', 'tok-2', 'Ana Castillo', 201)(),
    })
    const router = renderAt('/registro')
    const user = userEvent.setup()

    await llenar(user, { nombre: 'Ana Castillo', email: 'ana@example.com', password: 'una-clave-segura' })
    await user.click(crearCuenta())
    expect(await screen.findByRole('alert')).toBeInTheDocument()

    await user.clear(screen.getByLabelText('Email'))
    await user.type(screen.getByLabelText('Email'), 'otra@example.com')
    await user.click(crearCuenta())

    expect(await within(menuPrincipal()).findByText('Ana Castillo')).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'Continuar' }))
    expect(router.state.location.pathname).toBe('/')
    expect(localStorage.getItem(TOKEN)).toBe('tok-2')
  })

  it('Convenciones: un 422 de la API muestra su detail y conserva los datos', async () => {
    simularApi({
      'POST /auth/registro': () => json({ detail: 'email: no es un email válido' }, 422),
    })
    renderAt('/registro')
    const user = userEvent.setup()

    await llenar(user, { nombre: 'Ana Castillo', email: 'sin-arroba', password: 'una-clave-segura' })
    await user.click(crearCuenta())

    expect(await screen.findByRole('alert')).toHaveTextContent('email: no es un email válido')
    expect(screen.getByLabelText('Email')).toHaveValue('sin-arroba')
    expect(localStorage.getItem(TOKEN)).toBeNull()
  })

  it('Convenciones: si no hay conexión con el servidor muestra un aviso en español', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    renderAt('/registro')
    const user = userEvent.setup()

    await llenar(user, { nombre: 'Ana Castillo', email: 'ana@example.com', password: 'una-clave-segura' })
    await user.click(crearCuenta())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo conectar con el servidor. Intenta de nuevo.',
    )
    expect(screen.getByLabelText('Nombre')).toHaveValue('Ana Castillo')
  })
})

describe('CA-6.30 modal de cuenta creada', () => {
  async function registrar() {
    simularApi({ 'POST /auth/registro': conSesion('comprador', 'tok-comprador', 'Luis Pérez', 201) })
    const router = renderAt('/registro')
    const user = userEvent.setup()
    await llenar(user, { nombre: 'Luis Pérez', email: 'luis@example.com', password: 'una-clave-segura' })
    await user.click(screen.getByRole('radio', { name: 'Comprador' }))
    await user.click(crearCuenta())
    return { router, user, dialogo: await screen.findByRole('dialog', { name: '¡Cuenta creada!' }) }
  }

  it('CA-6.30 muestra el título, el texto y el botón Continuar, con el foco en el botón', async () => {
    const { dialogo } = await registrar()

    expect(dialogo).toHaveAttribute('aria-modal', 'true')
    expect(within(dialogo).getByText('Tu cuenta quedó lista. Ya puedes usar el marketplace.')).toBeInTheDocument()
    const continuar = within(dialogo).getByRole('button', { name: 'Continuar' })
    expect(continuar).toHaveFocus()
    expect(within(dialogo).getAllByRole('button')).toHaveLength(1)
  })

  it('CA-6.30 no se cierra con Escape ni con un clic fuera', async () => {
    const { router, user } = await registrar()

    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('dialog').parentElement!)

    expect(screen.getByRole('dialog', { name: '¡Cuenta creada!' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/registro')
  })
})
