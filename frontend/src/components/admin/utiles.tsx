/** Piezas compartidas por las pestañas del panel administrativo (#12). */
import { ERROR_CARGA } from './carga'
import { Button } from '../ui/Button'
import { ErrorMessage } from '../ui/ErrorMessage'
import { Spinner } from '../ui/Spinner'
import type { Pagina } from '../../api/types'

/** Estado de una lista que se carga con `useCarga`, o su spinner o su error. */
export function EstadoCarga({
  cargando,
  error,
  onReintentar,
}: {
  cargando: boolean
  error: boolean
  onReintentar: () => void
}) {
  if (cargando) return <Spinner />
  if (error) return <ErrorMessage message={ERROR_CARGA} onRetry={onReintentar} />
  return null
}

export function Paginacion({
  pagina,
  onCambiar,
}: {
  pagina: Pick<Pagina<unknown>, 'page' | 'pages'>
  onCambiar: (numero: number) => void
}) {
  if (pagina.pages <= 1) return null
  return (
    <nav aria-label="Paginación" className="mt-6 flex items-center justify-between gap-4">
      <Button
        variant="secondary"
        size="sm"
        disabled={pagina.page <= 1}
        onClick={() => onCambiar(pagina.page - 1)}
      >
        Anterior
      </Button>
      <p className="text-sm font-medium text-asfalto-700">
        Página {pagina.page} de {pagina.pages}
      </p>
      <Button
        variant="secondary"
        size="sm"
        disabled={pagina.page >= pagina.pages}
        onClick={() => onCambiar(pagina.page + 1)}
      >
        Siguiente
      </Button>
    </nav>
  )
}
