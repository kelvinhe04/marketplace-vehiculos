/** Llamadas del catálogo público (`specs/api.md`, #8). */
import { get } from './client'
import type { AnuncioResumen, OpcionesFiltro, Pagina } from './types'

/** Parámetros de `GET /api/anuncios`; los vacíos no se envían. */
export type ParametrosCatalogo = Record<string, string>

export function listarAnuncios(
  params: ParametrosCatalogo,
  signal?: AbortSignal,
): Promise<Pagina<AnuncioResumen>> {
  return get<Pagina<AnuncioResumen>>('/anuncios', { params, signal, anonymous: true })
}

export function obtenerOpciones(signal?: AbortSignal): Promise<OpcionesFiltro> {
  return get<OpcionesFiltro>('/anuncios/opciones', { signal, anonymous: true })
}
