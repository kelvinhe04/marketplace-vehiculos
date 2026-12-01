/** Perfil público del vendedor y "Mis anuncios" (`specs/api.md`, #11). */
import { get } from './client'
import type { AnuncioGestion, PerfilVendedor } from './types'

export function obtenerPerfilVendedor(
  id: number | string,
  signal?: AbortSignal,
): Promise<PerfilVendedor> {
  return get<PerfilVendedor>(`/vendedores/${encodeURIComponent(String(id))}`, {
    signal,
    anonymous: true,
  })
}

export function listarMisAnuncios(signal?: AbortSignal): Promise<AnuncioGestion[]> {
  return get<AnuncioGestion[]>('/me/anuncios', { signal })
}
