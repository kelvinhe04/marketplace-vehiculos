import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { ApiError } from '../api/client'
import type { Usuario } from '../api/types'
import type { RegistroDatos } from '../auth/AuthContext'
import { rutaPorRol } from '../auth/rutaPorRol'
import { useAuth } from '../auth/useAuth'
import { AuthLayout } from '../components/AuthLayout'
import { Button } from '../components/ui/Button'
import { ErrorMessage } from '../components/ui/ErrorMessage'
import { CheckIcon } from '../components/ui/icons'
import { Modal } from '../components/ui/Modal'
import { TextField } from '../components/ui/TextField'

const OBLIGATORIO = 'Este campo es obligatorio.'
const PASSWORD_CORTA = 'La contraseña debe tener al menos 8 caracteres.'

const ROLES: Array<{ valor: RegistroDatos['rol']; etiqueta: string }> = [
  { valor: 'comprador', etiqueta: 'Comprador' },
  { valor: 'vendedor', etiqueta: 'Vendedor' },
]

type Campo = 'nombre' | 'email' | 'password' | 'telefono'

function validar(datos: RegistroDatos): Partial<Record<Campo, string>> {
  const errores: Partial<Record<Campo, string>> = {}
  if (!datos.nombre.trim()) errores.nombre = OBLIGATORIO
  if (!datos.email.trim()) errores.email = OBLIGATORIO
  if (!datos.password) errores.password = OBLIGATORIO
  else if (datos.password.length < 8) errores.password = PASSWORD_CORTA
  // El teléfono solo es obligatorio para los vendedores (CA-6.28).
  if (datos.rol === 'vendedor' && !datos.telefono.trim()) errores.telefono = OBLIGATORIO
  return errores
}

export function RegisterPage() {
  const { registro } = useAuth()
  const navigate = useNavigate()

  const [datos, setDatos] = useState<RegistroDatos>({
    nombre: '',
    email: '',
    password: '',
    telefono: '',
    rol: 'comprador',
  })
  const [errores, setErrores] = useState<Partial<Record<Campo, string>>>({})
  const [errorApi, setErrorApi] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  /** Usuario recién creado: mientras no sea `null` se muestra el modal de éxito. */
  const [creado, setCreado] = useState<Usuario | null>(null)
  const esVendedor = datos.rol === 'vendedor'

  function cambiar<K extends keyof RegistroDatos>(campo: K, valor: RegistroDatos[K]) {
    setDatos((actuales) => ({ ...actuales, [campo]: valor }))
  }

  function elegirRol(rol: RegistroDatos['rol']) {
    cambiar('rol', rol)
    // Si el teléfono ya no es obligatorio, su error de "campo obligatorio" deja de aplicar.
    if (rol === 'comprador') setErrores((actuales) => ({ ...actuales, telefono: undefined }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nuevos = validar(datos)
    setErrores(nuevos)
    if (Object.keys(nuevos).length > 0) return

    setErrorApi(null)
    setEnviando(true)
    try {
      // La sesión ya está iniciada; el modal de éxito deja continuar a la página del rol (CA-6.30).
      setCreado(await registro(datos))
    } catch (error) {
      // Los datos escritos se conservan: solo se muestra el error de la API.
      setErrorApi(
        error instanceof ApiError ? error.detail : 'No se pudo crear la cuenta. Intenta de nuevo.',
      )
      setEnviando(false)
    }
  }

  return (
    <AuthLayout titulo="Publica tu vehículo o encuentra el próximo.">
      <h1 className="text-4xl font-bold tracking-normal text-asfalto-900">Crear cuenta</h1>

      <div className="mt-6">
        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <TextField
            label="Nombre"
            name="nombre"
            autoComplete="name"
            required
            value={datos.nombre}
            onChange={(event) => cambiar('nombre', event.target.value)}
            error={errores.nombre}
          />
          <TextField
            label="Email"
            type="email"
            name="email"
            autoComplete="email"
            required
            value={datos.email}
            onChange={(event) => cambiar('email', event.target.value)}
            error={errores.email}
          />
          <TextField
            label="Contraseña"
            type="password"
            name="password"
            autoComplete="new-password"
            required
            value={datos.password}
            onChange={(event) => cambiar('password', event.target.value)}
            error={errores.password}
          />
          <TextField
            label={esVendedor ? 'Teléfono' : 'Teléfono (opcional)'}
            type="tel"
            name="telefono"
            autoComplete="tel"
            required={esVendedor}
            value={datos.telefono}
            onChange={(event) => cambiar('telefono', event.target.value)}
            error={errores.telefono}
          />

          <fieldset>
            <legend className="text-sm font-medium text-asfalto-700">Tipo de cuenta</legend>
            <div className="mt-2 grid grid-cols-2 gap-3">
              {ROLES.map(({ valor, etiqueta }) => (
                <label
                  key={valor}
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-asfalto-300 bg-white px-3 text-sm font-medium text-asfalto-700 has-checked:border-selva-700 has-checked:bg-selva-50 has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-selva-700"
                >
                  <input
                    type="radio"
                    name="rol"
                    value={valor}
                    checked={datos.rol === valor}
                    onChange={() => elegirRol(valor)}
                    className="size-4 accent-selva-700"
                  />
                  {etiqueta}
                </label>
              ))}
            </div>
          </fieldset>

          {errorApi && <ErrorMessage message={errorApi} />}
          <Button type="submit" className="w-full" disabled={enviando} aria-busy={enviando}>
            Crear cuenta
          </Button>
        </form>
      </div>

      <p className="mt-6 text-center text-sm text-asfalto-600">
        ¿Ya tienes cuenta?{' '}
        <Link to="/login" className="font-semibold text-selva-700 hover:text-selva-800">
          Inicia sesión
        </Link>
      </p>

      {creado && (
        <Modal
          tono="exito"
          titulo="¡Cuenta creada!"
          descripcion="Tu cuenta quedó lista. Ya puedes usar el marketplace."
          icono={<CheckIcon className="size-7" />}
        >
          <Button
            data-autofocus
            className="w-full sm:w-auto"
            onClick={() => navigate(rutaPorRol(creado.rol), { replace: true })}
          >
            Continuar
          </Button>
        </Modal>
      )}
    </AuthLayout>
  )
}
