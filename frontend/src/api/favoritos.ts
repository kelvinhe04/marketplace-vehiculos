/** Favoritos del comprador (`specs/api.md`, #97). */
import { del, get, put } from './client'
import type { AnuncioResumen } from './types'

export function listarFavoritos(signal?: AbortSignal): Promise<AnuncioResumen[]> {
  return get<AnuncioResumen[]>('/me/favoritos', { signal })
}

export function guardarFavorito(anuncioId: number): Promise<void> {
  return put<void>(`/me/favoritos/${anuncioId}`)
}

export function quitarFavorito(anuncioId: number): Promise<void> {
  return del(`/me/favoritos/${anuncioId}`)
}
