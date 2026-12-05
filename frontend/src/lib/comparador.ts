/**
 * Selección para comparar (RN-46): hasta 3 IDs de anuncio guardados en `localStorage`
 * (`marketplace.comparador`). No se envía al servidor.
 */
import { useCallback, useSyncExternalStore } from 'react'

export const CLAVE_COMPARADOR = 'marketplace.comparador'
export const MAX_COMPARAR = 3
export const MENSAJE_MAXIMO_COMPARAR = 'Solo puedes comparar hasta 3 vehículos.'

const oyentes = new Set<() => void>()
let crudoPrevio: string | null | undefined
let seleccionPrevia: number[] = []

function leer(): number[] {
  let crudo: string | null
  try {
    crudo = localStorage.getItem(CLAVE_COMPARADOR)
  } catch {
    return seleccionPrevia
  }
  // El mismo texto devuelve la misma lista, como exige `useSyncExternalStore`.
  if (crudo === crudoPrevio) return seleccionPrevia
  crudoPrevio = crudo
  let ids: number[] = []
  try {
    const dato: unknown = JSON.parse(crudo ?? '[]')
    if (Array.isArray(dato)) {
      ids = dato.filter((id): id is number => Number.isInteger(id) && id > 0)
      ids = [...new Set(ids)].slice(0, MAX_COMPARAR)
    }
  } catch {
    ids = []
  }
  seleccionPrevia = ids
  return ids
}

function escribir(ids: number[]) {
  try {
    localStorage.setItem(CLAVE_COMPARADOR, JSON.stringify(ids))
  } catch {
    // Sin almacenamiento disponible la selección no se guarda.
  }
  oyentes.forEach((oyente) => oyente())
}

function suscribir(oyente: () => void) {
  oyentes.add(oyente)
  window.addEventListener('storage', oyente)
  return () => {
    oyentes.delete(oyente)
    window.removeEventListener('storage', oyente)
  }
}

/** Vacía la selección (RN-46): se usa al cerrar la sesión, para que no pase a otra cuenta. */
export function vaciarSeleccion() {
  escribir([])
}

export interface Comparador {
  ids: number[]
  /** Agrega el anuncio; devuelve `false` si ya hay 3 y no cambia la selección. */
  agregar: (id: number) => boolean
  quitar: (id: number) => void
  vaciar: () => void
}

export function useComparador(): Comparador {
  const ids = useSyncExternalStore(suscribir, leer, () => [])
  const agregar = useCallback((id: number) => {
    const actual = leer()
    if (actual.includes(id)) return true
    if (actual.length >= MAX_COMPARAR) return false
    escribir([...actual, id])
    return true
  }, [])
  const quitar = useCallback((id: number) => escribir(leer().filter((otro) => otro !== id)), [])
  const vaciar = useCallback(() => escribir([]), [])
  return { ids, agregar, quitar, vaciar }
}
