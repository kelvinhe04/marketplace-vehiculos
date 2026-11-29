import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { ApiError } from '../api/client'
import { rutaInterna } from '../auth/rutaInterna'
import { rutaPorRol } from '../auth/rutaPorRol'
import { useAuth } from '../auth/useAuth'
import { AuthLayout } from '../components/AuthLayout'
import { Button } from '../components/ui/Button'
import { ErrorMessage } from '../components/ui/ErrorMessage'
import { TextField } from '../components/ui/TextField'

const OBLIGATORIO = 'Este campo es obligatorio.'

interface LoginState {
  /**
   * Página desde la que se llegó, para volver a ella después de iniciar sesión. Viaja en el
   * estado de navegación, nunca en la URL, y no se confía en ella: se valida con `rutaInterna`.
   */
  from?: unknown
  /** Aviso que se muestra arriba del formulario (por ejemplo, sesión expirada). */
  aviso?: string
}

type Campo = 'email' | 'password'

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const state = useLocation().state as LoginState | null

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errores, setErrores] = useState<Partial<Record<Campo, string>>>({})
  const [errorApi, setErrorApi] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nuevos: Partial<Record<Campo, string>> = {}
    if (!email.trim()) nuevos.email = OBLIGATORIO
    if (!password) nuevos.password = OBLIGATORIO
    setErrores(nuevos)
    if (Object.keys(nuevos).length > 0) return

    setErrorApi(null)
    setEnviando(true)
    try {
      const usuario = await login(email, password)
      // `from` viene del estado de navegación; solo se acepta si es una ruta interna (CA-6.19).
      navigate(rutaInterna(state?.from) ?? rutaPorRol(usuario.rol), { replace: true })
    } catch (error) {
      setErrorApi(
        error instanceof ApiError ? error.detail : 'No se pudo iniciar sesión. Intenta de nuevo.',
      )
      setEnviando(false)
    }
  }

  return (
    <AuthLayout titulo="Compra y vende vehículos con confianza.">
      <h1 className="text-4xl font-bold tracking-normal text-asfalto-900">Iniciar sesión</h1>

      {state?.aviso && (
        <p
          role="status"
          className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-medium text-amber-900"
        >
          {state.aviso}
        </p>
      )}

      <div className="mt-6">
        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <TextField
            label="Email"
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            error={errores.email}
          />
          <TextField
            label="Contraseña"
            type="password"
            name="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={errores.password}
          />
          {errorApi && <ErrorMessage message={errorApi} />}
          <Button type="submit" className="w-full" disabled={enviando} aria-busy={enviando}>
            Iniciar sesión
          </Button>
        </form>
      </div>

      <p className="mt-6 text-center text-sm text-asfalto-600">
        ¿No tienes cuenta?{' '}
        <Link to="/registro" className="font-semibold text-selva-700 underline underline-offset-2 hover:text-selva-800">
          Regístrate
        </Link>
      </p>
    </AuthLayout>
  )
}
