import { createContext } from 'react'
import type { AnuncioResumen } from '../api/types'

export interface FavoritosContextValue {
  /** Favoritos públicos del comprador, el guardado más recientemente primero. */
  items: AnuncioResumen[]
  /** IDs de los favoritos, para pintar el corazón. */
  ids: ReadonlySet<number>
  /** `true` mientras se cargan los favoritos de un comprador con sesión. */
  cargando: boolean
  /** Guarda o quita un favorito; el corazón cambia al instante. Lanza `ApiError` si falla (se revierte). */
  alternar: (anuncioId: number) => Promise<void>
}

export const FavoritosContext = createContext<FavoritosContextValue | null>(null)
