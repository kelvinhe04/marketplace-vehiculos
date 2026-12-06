import { useState } from 'react'
import { rechazarAnuncio } from '../../api/admin'
import type { AnuncioDetalle } from '../../api/types'
import { mensajeDeError } from '../../lib/errores'
import { Button } from '../ui/Button'
import { ErrorMessage } from '../ui/ErrorMessage'
import { CloseIcon } from '../ui/icons'
import { Modal } from '../ui/Modal'
import { TextArea } from '../ui/TextArea'

const MIN_MOTIVO = 5
const MAX_MOTIVO = 500

interface DialogoRechazoProps {
  anuncioId: number
  titulo: string
  onRechazado: (anuncio: AnuncioDetalle) => void
  onCancelar: () => void
}

/** Diálogo para rechazar un anuncio pendiente con su motivo (RN-24: de 5 a 500 caracteres). */
export function DialogoRechazo({ anuncioId, titulo, onRechazado, onCancelar }: DialogoRechazoProps) {
  const [motivo, setMotivo] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const valido = motivo.trim().length >= MIN_MOTIVO

  async function enviar() {
    if (!valido || enviando) return
    setError(null)
    setEnviando(true)
    try {
      onRechazado(await rechazarAnuncio(anuncioId, motivo.trim()))
    } catch (fallo) {
      setError(mensajeDeError(fallo, 'No se pudo rechazar el anuncio. Intenta de nuevo.'))
      setEnviando(false)
    }
  }

  return (
    <Modal
      titulo="Rechazar anuncio"
      descripcion={titulo}
      icono={<CloseIcon className="size-7" />}
      onCerrar={enviando ? undefined : onCancelar}
      contenido={
        <>
          <TextArea
            autoFocus
            label="Motivo del rechazo"
            rows={4}
            maxLength={MAX_MOTIVO}
            value={motivo}
            onChange={(evento) => setMotivo(evento.target.value)}
          />
          <p className="text-xs text-asfalto-500">
            Entre {MIN_MOTIVO} y {MAX_MOTIVO} caracteres. El vendedor verá este motivo.
          </p>
          {error && <ErrorMessage message={error} />}
        </>
      }
    >
      <Button variant="secondary" disabled={enviando} onClick={onCancelar}>
        Cancelar
      </Button>
      <Button variant="danger" disabled={!valido || enviando} onClick={() => void enviar()}>
        Confirmar rechazo
      </Button>
    </Modal>
  )
}
