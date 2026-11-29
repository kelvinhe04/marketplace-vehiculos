import { createContext } from 'react'
import type { Rol, Usuario } from '../api/types'

export interface RegistroDatos {
  nombre: string
  email: string
  password: string
  /** Vacío si el usuario no lo escribió. */
  telefono: string
  rol: Extract<Rol, 'comprador' | 'vendedor'>
}

export interface AuthContextValue {
  /** Usuario con sesión iniciada, o `null`. */
  usuario: Usuario | null
  /** `true` mientras se comprueba con `GET /auth/me` el token guardado. */
  cargando: boolean
  /**
   * `true` desde que se cierra la sesión (cerrar sesión o token vencido) hasta que la app
   * cambia de página. Las rutas protegidas lo usan para no redirigir por su cuenta mientras
   * la sesión ya está llevando al usuario a otra página.
   */
  cerrandoSesion: boolean
  /** Inicia sesión y guarda el token. Lanza `ApiError` si la API responde con error. */
  login: (email: string, password: string) => Promise<Usuario>
  /** Crea la cuenta y deja la sesión iniciada. Lanza `ApiError` si la API responde con error. */
  registro: (datos: RegistroDatos) => Promise<Usuario>
  /** Borra el token, cierra la sesión y navega a `/`. */
  logout: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)
