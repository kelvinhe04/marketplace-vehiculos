/** Tipos de las respuestas de la API (ver `specs/api.md`). */

export type Rol = 'comprador' | 'vendedor' | 'admin'

export interface Usuario {
  id: number
  nombre: string
  email: string
  telefono: string | null
  rol: Rol
  activo: boolean
  creado_en: string
}

export interface AuthRespuesta {
  access_token: string
  token_type: 'bearer'
  usuario: Usuario
}
