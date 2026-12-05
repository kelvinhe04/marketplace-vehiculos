import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { CarIcon } from './icons'

/** Duración de la animación; debe coincidir con `--duracion-transicion` en `index.css`. */
export const DURACION_TRANSICION_MS = 1400

function prefiereMenosMovimiento() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Animación a pantalla completa al cambiar de página: un carro cruza la pantalla sobre la línea de
 * calzada. Es decorativa (no tiene texto, no se anuncia y no bloquea los clics) y no se muestra si
 * la persona prefiere menos movimiento.
 */
export function TransicionPagina() {
  const { pathname } = useLocation()
  const [rutaVista, setRutaVista] = useState(pathname)
  const [vuelta, setVuelta] = useState(0)
  const [visible, setVisible] = useState(false)

  // Al cambiar de ruta (no de filtros ni de página del catálogo) se reinicia la animación.
  if (pathname !== rutaVista) {
    setRutaVista(pathname)
    if (!prefiereMenosMovimiento()) {
      setVuelta((n) => n + 1)
      setVisible(true)
    }
  }

  useEffect(() => {
    if (!visible) return
    const temporizador = setTimeout(() => setVisible(false), DURACION_TRANSICION_MS)
    return () => clearTimeout(temporizador)
  }, [visible, vuelta])

  if (!visible) return null

  return (
    <div
      key={vuelta}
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
