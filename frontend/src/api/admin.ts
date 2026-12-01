/** Llamadas del panel administrativo (`specs/api.md`, #12). */
import { get, patch, post } from './client'
import type { AnuncioDetalle, AnuncioResumen, EstadoAnuncio, Pagina, Usuario } from './types'

export interface ResumenAdmin {
  usuarios: { total: number; por_rol: Record<'comprador' | 'vendedor' | 'admin', number> }
  anuncios: { total: number; por_estado: Record<EstadoAnuncio, number> }
}

/** Fila de las listas del panel (`AnuncioAdmin`). */
export interface AnuncioAdmin extends AnuncioResumen {
  estado: EstadoAnuncio
  motivo_rechazo: string | null
  creado_en: string
  actualizado_en: string
  aprobado_en: string | null
  vendedor: { id: number; nombre: string; email: string; activo: boolean }
}

export function obtenerResumen(signal?: AbortSignal): Promise<ResumenAdmin> {
  return get<ResumenAdmin>('/admin/resumen', { signal })
}

export function listarAnunciosAdmin(
  params: { estado?: EstadoAnuncio | ''; page?: number; page_size?: number },
  signal?: AbortSignal,
): Promise<Pagina<AnuncioAdmin>> {
  return get<Pagina<AnuncioAdmin>>('/admin/anuncios', { params, signal })
}

export function aprobarAnuncio(id: number): Promise<AnuncioDetalle> {
  return post<AnuncioDetalle>(`/admin/anuncios/${id}/aprobar`)
}

export function rechazarAnuncio(id: number, motivo: string): Promise<AnuncioDetalle> {
  return post<AnuncioDetalle>(`/admin/anuncios/${id}/rechazar`, { motivo })
}

export function retirarAnuncio(id: number): Promise<AnuncioDetalle> {
  return post<AnuncioDetalle>(`/admin/anuncios/${id}/retirar`)
}

export function listarUsuarios(
  params: { page?: number; page_size?: number },
  signal?: AbortSignal,
): Promise<Pagina<Usuario>> {
  return get<Pagina<Usuario>>('/admin/usuarios', { params, signal })
}

export function cambiarActivo(id: number, activo: boolean): Promise<Usuario> {
  return patch<Usuario>(`/admin/usuarios/${id}`, { activo })
}
