import { useEffect, useState } from 'react'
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

  // El aviso se oculta solo a los 4 segundos.
  useEffect(() => {
    if (!aviso) return
    const temporizador = setTimeout(() => setAviso(null), 4000)
    return () => clearTimeout(temporizador)
  }, [aviso])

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
            'rounded-full px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-selva-700',
            elegido
              ? 'bg-asfalto-900 text-senal-300 hover:bg-asfalto-800'
              : 'bg-asfalto-100 text-asfalto-700 hover:bg-asfalto-200',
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
        <p
          role="alert"
          className={cx(
            'text-sm font-medium text-red-700',
            // En la tarjeta el botón va fijo en la esquina: el aviso flota encima, sin tapar el texto.
            etiqueta &&
              'absolute right-0 bottom-full mb-1.5 w-44 rounded-md bg-white px-2 py-1 text-right text-xs shadow-md ring-1 ring-red-200',
          )}
        >
          {aviso}
        </p>
      )}
    </div>
  )
}
