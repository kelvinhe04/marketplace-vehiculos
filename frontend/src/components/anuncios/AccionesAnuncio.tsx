import { useState } from 'react'
import { eliminarAnuncio, pausarAnuncio, reanudarAnuncio } from '../../api/anuncios'
import type { AnuncioDetalle } from '../../api/types'
import { CONFIRMAR_ELIMINAR, CONFIRMAR_PAUSAR } from '../../lib/confirmaciones'
import { mensajeDeError } from '../../lib/errores'
import { Button } from '../ui/Button'
import { ErrorMessage } from '../ui/ErrorMessage'
import { useConfirmar } from '../ui/useConfirmar'

interface AccionesAnuncioProps {
  anuncio: Pick<AnuncioDetalle, 'id' | 'estado'>
  /** Se llama con el anuncio que devolvió la API después de pausar o reanudar. */
  onActualizado: (anuncio: AnuncioDetalle) => void
  /** Se llama cuando el anuncio ya se eliminó. */
  onEliminado: () => void
}

type Accion = 'pausando' | 'reanudando' | 'eliminando'

const TEXTO_OCUPADO: Record<Accion, string> = {
  pausando: 'Pausando…',
  reanudando: 'Reanudando…',
  eliminando: 'Eliminando…',
}

/**
 * Pausar (si está aprobado), reanudar (si está pausado) y eliminar (en cualquier estado). Eliminar
 * y pausar piden confirmación. Si la API falla se muestra su `detail` y el anuncio no cambia.
 */
export function AccionesAnuncio({ anuncio, onActualizado, onEliminado }: AccionesAnuncioProps) {
  const [accion, setAccion] = useState<Accion | null>(null)
  const [error, setError] = useState<string | null>(null)
  const ocupado = accion !== null
  const { confirmar, modal } = useConfirmar()

  async function ejecutar(nueva: Accion, llamada: () => Promise<void>, respaldo: string) {
    setError(null)
    setAccion(nueva)
    try {
      await llamada()
    } catch (fallo) {
      setError(mensajeDeError(fallo, respaldo))
      setAccion(null)
    }
  }

  function pausar() {
    confirmar(CONFIRMAR_PAUSAR, () => {
      void ejecutar(
        'pausando',
        async () => {
          onActualizado(await pausarAnuncio(anuncio.id))
          setAccion(null)
        },
        'No se pudo pausar el anuncio. Intenta de nuevo.',
      )
    })
  }

  function reanudar() {
    void ejecutar(
      'reanudando',
      async () => {
        onActualizado(await reanudarAnuncio(anuncio.id))
        setAccion(null)
      },
      'No se pudo reanudar el anuncio. Intenta de nuevo.',
    )
  }

  function eliminar() {
    confirmar(CONFIRMAR_ELIMINAR, () => {
      // Al eliminar, quien lo usa navega a otra página: no hay que volver a habilitar los botones.
      void ejecutar(
        'eliminando',
        async () => {
          await eliminarAnuncio(anuncio.id)
          onEliminado()
        },
        'No se pudo eliminar el anuncio. Intenta de nuevo.',
      )
    })
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {anuncio.estado === 'aprobado' && (
          <Button variant="secondary" size="sm" disabled={ocupado} onClick={pausar}>
            Pausar
          </Button>
        )}
        {anuncio.estado === 'pausado' && (
          <Button variant="secondary" size="sm" disabled={ocupado} onClick={reanudar}>
            Reanudar
          </Button>
        )}
        <Button variant="danger-outline" size="sm" disabled={ocupado} onClick={eliminar}>
          Eliminar
        </Button>
        {accion && (
          <span role="status" className="text-sm font-medium text-asfalto-600">
            {TEXTO_OCUPADO[accion]}
          </span>
        )}
      </div>
      {error && <ErrorMessage message={error} />}
      {modal}
    </div>
  )
}
