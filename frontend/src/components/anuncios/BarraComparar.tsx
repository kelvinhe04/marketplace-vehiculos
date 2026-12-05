import { useNavigate } from 'react-router'
import { useComparador } from '../../lib/comparador'
import { Button } from '../ui/Button'
import { TrashIcon } from '../ui/icons'

/** Barra fija con la selección para comparar; se ve con al menos 1 anuncio elegido (CA-10.9). */
export function BarraComparar() {
  const { ids, vaciar } = useComparador()
  const navigate = useNavigate()
  if (ids.length === 0) return null

  return (
    <>
      {/* Deja espacio al final de la página para que la barra fija no tape el pie. */}
      <div aria-hidden="true" className="h-16" />
    <div
      role="region"
      aria-label="Selección para comparar"
      className="fixed inset-x-0 bottom-0 z-20 border-t-4 border-senal-400 bg-asfalto-900 text-white shadow-[0_-4px_16px_rgb(23_28_26/0.25)]"
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <p className="text-sm text-asfalto-100">
          {ids.length === 1 ? '1 vehículo seleccionado' : `${ids.length} vehículos seleccionados`}
        </p>
        <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={vaciar}
          aria-label="Quitar selección"
          title="Quitar selección"
          className="flex size-10 items-center justify-center rounded-lg text-asfalto-100 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-senal-400"
        >
          <TrashIcon className="size-5" />
        </button>
        <Button
          disabled={ids.length < 2}
          onClick={() => navigate(`/comparar?ids=${ids.join(',')}`)}
        >
          Comparar ({ids.length})
        </Button>
        </div>
      </div>
    </div>
    </>
  )
}
