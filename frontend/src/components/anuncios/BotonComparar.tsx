import { useState } from 'react'
import { MENSAJE_MAXIMO_COMPARAR, useComparador } from '../../lib/comparador'
import { cx } from '../../lib/cx'
import { Button } from '../ui/Button'

/** Agrega o quita un anuncio de la selección para comparar (CA-10.7 y CA-10.8). */
export function BotonComparar({ id, className }: { id: number; className?: string }) {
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
      <Button variant="secondary" size="sm" aria-pressed={elegido} onClick={alternar}>
        {elegido ? 'Quitar de comparar' : 'Comparar'}
      </Button>
      {aviso && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {aviso}
        </p>
      )}
    </div>
  )
}
