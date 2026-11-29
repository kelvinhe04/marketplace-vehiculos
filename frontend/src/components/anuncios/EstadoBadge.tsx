import type { EstadoAnuncio } from '../../api/types'
import { ETIQUETAS_ESTADO } from '../../lib/anuncios'
import { cx } from '../../lib/cx'

const tonos: Record<EstadoAnuncio, string> = {
  pendiente: 'bg-amber-50 text-amber-800 ring-amber-200',
  aprobado: 'bg-green-50 text-green-800 ring-green-200',
  rechazado: 'bg-red-50 text-red-800 ring-red-200',
  pausado: 'bg-slate-100 text-slate-700 ring-slate-300',
  retirado: 'bg-slate-100 text-slate-700 ring-slate-300',
}

/** Etiqueta con el estado del anuncio. */
export function EstadoBadge({ estado, className }: { estado: EstadoAnuncio; className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset',
        tonos[estado],
        className,
      )}
    >
      {ETIQUETAS_ESTADO[estado]}
    </span>
  )
}
