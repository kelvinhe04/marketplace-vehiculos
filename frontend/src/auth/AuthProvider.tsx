import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { TOKEN_KEY, get, onUnauthorized, post } from '../api/client'
import { vaciarSeleccion } from '../lib/comparador'
import type { AuthRespuesta, Usuario } from '../api/types'
import { AuthContext, type AuthContextValue, type RegistroDatos } from './AuthContext'

/** Aviso que muestra `/login` cuando la sesión se cierra porque el token ya no sirve. */
export const AVISO_SESION_EXPIRADA = 'Tu sesión expiró. Inicia sesión de nuevo.'

/**
 * Guarda la sesión del usuario. Debe estar dentro del router: navega a `/login`
 * cuando una petición con token recibe 401, y a `/` al cerrar sesión.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [usuario, setUsuario] = useState<Usuario | null>(null)
  // Si hay un token guardado, hasta comprobarlo con `/auth/me` no se sabe quién es.
  const [cargando, setCargando] = useState(() => localStorage.getItem(TOKEN_KEY) !== null)
  const [cerrandoSesion, setCerrandoSesion] = useState(false)

  // `cerrandoSesion` solo dura hasta que la app cambia de página.
  const [ubicacionVista, setUbicacionVista] = useState(location)
  if (location !== ubicacionVista) {
    setUbicacionVista(location)
    setCerrandoSesion(false)
  }

  // Para leer la página actual desde los oyentes sin volver a suscribirlos en cada navegación.
  const locationRef = useRef(location)
  useEffect(() => {
    locationRef.current = location
  }, [location])

  /** Borra el token y el usuario, y navega. Las rutas protegidas esperan en vez de redirigir. */
  const cerrarSesion = useCallback(
    (destino: string, state?: unknown) => {
      localStorage.removeItem(TOKEN_KEY)
      vaciarSeleccion()
      setCerrandoSesion(true)
      setUsuario(null)
      setCargando(false)
      void navigate(destino, { replace: true, state })
    },
    [navigate],
  )

  // Una petición con token recibió 401 (CA-6.25): cierra la sesión y vuelve al login.
  // Va antes del efecto de arranque para estar suscrito cuando se llame a `/auth/me`.
  useEffect(() => {
    return onUnauthorized((tokenUsado) => {
      // Ya se cerró la sesión, o la petición era de una sesión anterior: no hay nada que cerrar.
      if (localStorage.getItem(TOKEN_KEY) !== tokenUsado) return

      const { pathname, search, hash } = locationRef.current
      const from =
        pathname === '/login' || pathname === '/registro' ? undefined : pathname + search + hash
      cerrarSesion('/login', { from, aviso: AVISO_SESION_EXPIRADA })
    })
  }, [cerrarSesion])

  // Al cargar la página, si hay token se comprueba con `/auth/me` (CA-6.26).
  useEffect(() => {
    if (localStorage.getItem(TOKEN_KEY) === null) return
    const controller = new AbortController()
    get<Usuario>('/auth/me', { signal: controller.signal })
      .then((actual) => {
        if (!controller.signal.aborted) setUsuario(actual)
      })
      .catch(() => {
        // Un 401 ya lo atendió el oyente de arriba. Otros fallos (sin conexión, 500) dejan
        // la app sin sesión, pero conservan el token por si era válido.
      })
      .finally(() => {
        if (!controller.signal.aborted) setCargando(false)
      })
    return () => controller.abort()
  }, [])

  const iniciarSesion = useCallback((respuesta: AuthRespuesta) => {
    localStorage.setItem(TOKEN_KEY, respuesta.access_token)
    setUsuario(respuesta.usuario)
    setCargando(false)
    return respuesta.usuario
  }, [])

  const login = useCallback(
    async (email: string, password: string) => {
      const respuesta = await post<AuthRespuesta>(
        '/auth/login',
        { email: email.trim(), password },
        { anonymous: true },
      )
      return iniciarSesion(respuesta)
    },
    [iniciarSesion],
  )

  const registro = useCallback(
    async (datos: RegistroDatos) => {
      const respuesta = await post<AuthRespuesta>(
        '/auth/registro',
        {
          nombre: datos.nombre.trim(),
          email: datos.email.trim(),
          password: datos.password,
          telefono: datos.telefono.trim() || null,
          rol: datos.rol,
        },
        { anonymous: true },
      )
      return iniciarSesion(respuesta)
    },
    [iniciarSesion],
  )

  const logout = useCallback(() => cerrarSesion('/'), [cerrarSesion])

  const value = useMemo<AuthContextValue>(
    () => ({ usuario, cargando, cerrandoSesion, login, registro, logout }),
    [usuario, cargando, cerrandoSesion, login, registro, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
