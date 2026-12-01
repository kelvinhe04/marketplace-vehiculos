/** Llamada del comparador (`specs/api.md`, #10). */
import { get } from './client'
import type { AnuncioComparado } from './types'

export function compararAnuncios(ids: number[], signal?: AbortSignal): Promise<AnuncioComparado[]> {
  return get<AnuncioComparado[]>('/anuncios/comparar', {
    params: { ids: ids.join(',') },
    signal,
    anonymous: true,
  })
}
