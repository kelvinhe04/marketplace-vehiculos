import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { guardarFavorito, listarFavoritos, quitarFavorito } from '../api/favoritos'
import type { AnuncioResumen } from '../api/types'
import { useAuth } from '../auth/useAuth'
import { FavoritosContext } from './FavoritosContext'

interface Datos {
  /** Comprador al que pertenecen los datos; si la sesión cambia, dejan de valer. */
  usuarioId: number
  /** Favoritos tal como los devolvió la API, con los datos de la tarjeta. */
  items: AnuncioResumen[]
  /** IDs de los favoritos; cambia al instante al guardar o quitar, antes de que responda la API. */
  ids: ReadonlySet<number>
}

function desdeItems(usuarioId: number, items: AnuncioResumen[]): Datos {
  return { usuarioId, items, ids: new Set(items.map((item) => item.id)) }
}

/**
 * Favoritos del comprador con sesión (#97). Se cargan al iniciar sesión y se mantienen al día
 * al guardar o quitar. Para un visitante, un vendedor o el admin quedan vacíos (RN-93).
 */
export function FavoritosProvider({ children }: { children: ReactNode }) {
  const { usuario } = useAuth()
  const compradorId = usuario?.rol === 'comprador' ? usuario.id : null
  const [datos, setDatos] = useState<Datos | null>(null)

  useEffect(() => {
    if (compradorId === null) return
    const controller = new AbortController()
    listarFavoritos(controller.signal)
      .then((items) => setDatos(desdeItems(compradorId, items)))
      .catch(() => {
        // Sin favoritos cargados el corazón empieza vacío; guardar sigue funcionando.
        if (!controller.signal.aborted) setDatos(desdeItems(compradorId, []))
      })
    return () => controller.abort()
  }, [compradorId])

  const vigente = compradorId !== null && datos?.usuarioId === compradorId ? datos : null
  const ids = useMemo(() => vigente?.ids ?? new Set<number>(), [vigente])
  // Lo que se quita se oculta al instante; lo que se agrega aparece cuando la API devuelve la lista.
  const items = useMemo(
    () => (vigente?.items ?? []).filter((item) => ids.has(item.id)),
    [vigente, ids],
  )
  const cargando = compradorId !== null && vigente === null

  const alternar = useCallback(
    async (anuncioId: number) => {
      if (compradorId === null || vigente === null) return
      const eraFavorito = vigente.ids.has(anuncioId)
      // El corazón cambia al instante; si la API falla, vuelve a como estaba.
      const nuevosIds = new Set(vigente.ids)
      if (eraFavorito) nuevosIds.delete(anuncioId)
      else nuevosIds.add(anuncioId)
      setDatos({ ...vigente, ids: nuevosIds })
      try {
        if (eraFavorito) await quitarFavorito(anuncioId)
        else await guardarFavorito(anuncioId)
        // Trae la lista real (con los datos de la tarjeta del anuncio nuevo).
        setDatos(desdeItems(compradorId, await listarFavoritos()))
      } catch (error) {
        setDatos(vigente)
        throw error
      }
    },
    [compradorId, vigente],
  )

  const valor = useMemo(() => ({ items, ids, cargando, alternar }), [items, ids, cargando, alternar])
  return <FavoritosContext.Provider value={valor}>{children}</FavoritosContext.Provider>
}
