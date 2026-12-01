import { useState, type FormEvent } from 'react'
import { rechazarAnuncio } from '../../api/admin'
import type { AnuncioDetalle } from '../../api/types'
import { mensajeDeError } from '../../lib/errores'
import { Button } from '../ui/Button'
import { ErrorMessage } from '../ui/ErrorMessage'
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

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-asfalto-900/60 p-4"
      onKeyDown={(evento) => {
        if (evento.key === 'Escape' && !enviando) onCancelar()
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-rechazo"
        onSubmit={(evento) => void enviar(evento)}
        className="w-full max-w-lg space-y-4 rounded-xl border border-asfalto-200 bg-white p-6 shadow-card"
      >
        <h2 id="titulo-rechazo" className="text-2xl font-bold text-asfalto-900">
          Rechazar anuncio
        </h2>
        <p className="text-sm text-asfalto-600">{titulo}</p>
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
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={enviando} onClick={onCancelar}>
            Cancelar
          </Button>
          <Button type="submit" variant="danger" disabled={!valido || enviando}>
            Confirmar rechazo
          </Button>
        </div>
      </form>
    </div>
  )
}
