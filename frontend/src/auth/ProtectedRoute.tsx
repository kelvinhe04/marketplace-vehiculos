import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import type { Rol } from '../api/types'
import { EmptyState } from '../components/ui/EmptyState'
import { Spinner } from '../components/ui/Spinner'
import { useAuth } from './useAuth'

interface ProtectedRouteProps {
  /** Único rol que puede ver la página. */
  rol: Rol
  children: ReactNode
}

/**
 * Protege una página por rol. Sin sesión, lleva a `/login` y recuerda la página pedida
 * para volver después (CA-6.23). Con otro rol, avisa que no hay permiso (CA-6.24).
 */
export function ProtectedRoute({ rol, children }: ProtectedRouteProps) {
  const { usuario, cargando, cerrandoSesion } = useAuth()
  const location = useLocation()

  if (cargando) return <Spinner />

  if (!usuario) {
    // La sesión se cerró en esta misma página y ya se está navegando a `/` o `/login`.
    if (cerrandoSesion) return null
    const from = location.pathname + location.search + location.hash
    return <Navigate to="/login" replace state={{ from }} />
  }

  if (usuario.rol !== rol) {
    return <EmptyState title="No tienes permiso para ver esta página." />
  }

  return children
}
