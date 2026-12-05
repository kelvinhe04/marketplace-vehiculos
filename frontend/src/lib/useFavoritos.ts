import { useContext } from 'react'
import { FavoritosContext, type FavoritosContextValue } from './FavoritosContext'

export function useFavoritos(): FavoritosContextValue {
  const value = useContext(FavoritosContext)
  if (!value) throw new Error('useFavoritos debe usarse dentro de <FavoritosProvider>.')
  return value
}
