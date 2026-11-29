import type { Rol } from '../api/types'

/** Página a la que se va después de iniciar sesión o registrarse, si no hay otra pedida. */
export function rutaPorRol(rol: Rol): string {
  if (rol === 'admin') return '/admin'
  if (rol === 'vendedor') return '/mis-anuncios'
  return '/'
}
