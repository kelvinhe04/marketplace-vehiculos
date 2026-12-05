import { useEffect, useState } from 'react'
import { CarIcon } from './icons'

/** Duración de la animación; debe coincidir con los `1.4s` de `index.css` (`anim-transicion`). */
export const DURACION_TRANSICION_MS = 1400

function prefiereMenosMovimiento() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Animación a pantalla completa que se muestra una sola vez, cuando carga la página: un carro cruza
 * la pantalla sobre la línea de calzada. Es decorativa (no tiene texto, no se anuncia y no bloquea
 * los clics) y no se muestra si la persona prefiere menos movimiento. Al navegar entre páginas no
 * vuelve a aparecer.
 */
export function TransicionPagina() {
  const [visible, setVisible] = useState(() => !prefiereMenosMovimiento())

  useEffect(() => {
    if (!visible) return
    const temporizador = setTimeout(() => setVisible(false), DURACION_TRANSICION_MS)
    return () => clearTimeout(temporizador)
  }, [visible])

  if (!visible) return null

  return (
    <div
      aria-hidden="true"
      className="anim-transicion pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-asfalto-900"
    >
      <div className="relative h-40 w-full">
        <div className="anim-calzada-rapida absolute inset-x-0 top-1/2 h-1.5" />
        <div className="absolute inset-x-0 top-1/2 mt-6 h-px bg-asfalto-700" />
        <div className="anim-conducir absolute top-1/2 left-0 -mt-20">
          <CarIcon className="size-32 text-senal-400" />
        </div>
      </div>
    </div>
  )
}
