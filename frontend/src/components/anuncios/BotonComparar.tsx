import { useState } from 'react'
import { MENSAJE_MAXIMO_COMPARAR, useComparador } from '../../lib/comparador'
import { cx } from '../../lib/cx'
import { Button } from '../ui/Button'

/** Agrega o quita un anuncio de la selección para comparar (CA-10.7 y CA-10.8). */
export function BotonComparar({
  id,
  className,
  etiqueta = false,
}: {
  id: number
  className?: string
  /** Versión compacta para ir sobre la foto de una tarjeta. */
  etiqueta?: boolean
}) {
  const { ids, agregar, quitar } = useComparador()
  const [aviso, setAviso] = useState<string | null>(null)
  const elegido = ids.includes(id)

  function alternar() {
    if (elegido) {
      quitar(id)
      setAviso(null)
    } else {
      setAviso(agregar(id) ? null : MENSAJE_MAXIMO_COMPARAR)
    }
  }

  return (
    <div className={cx('space-y-1.5', className)}>
      {etiqueta ? (
        <button
          type="button"
          aria-pressed={elegido}
          onClick={alternar}
          className={cx(
            'rounded-full px-3 py-1.5 text-sm font-semibold shadow-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-selva-700',
            elegido
              ? 'bg-asfalto-900 text-senal-300 hover:bg-asfalto-800'
              : 'bg-white/95 text-asfalto-900 hover:bg-white',
          )}
        >
          {elegido ? 'Quitar de comparar' : 'Comparar'}
        </button>
      ) : (
        <Button variant="secondary" size="sm" aria-pressed={elegido} onClick={alternar}>
          {elegido ? 'Quitar de comparar' : 'Comparar'}
        </Button>
      )}
      {aviso && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {aviso}
        </p>
      )}
    </div>
  )
}
