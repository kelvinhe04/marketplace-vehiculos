import { Button } from '../ui/Button'
import { CheckIcon } from '../ui/icons'
import { Modal } from '../ui/Modal'

interface ModalAprobarProps {
  /** Título del anuncio que se va a aprobar. */
  titulo: string
  onConfirmar: () => void
  onCancelar: () => void
}

/** Confirmación antes de aprobar un anuncio pendiente (CA-12.24). */
export function ModalAprobar({ titulo, onConfirmar, onCancelar }: ModalAprobarProps) {
  return (
    <Modal
      tono="exito"
      titulo="¿Aprobar este anuncio?"
      descripcion={`"${titulo}" se publicará en el catálogo y el asistente podrá recomendarlo.`}
      icono={<CheckIcon className="size-7" />}
      onCerrar={onCancelar}
    >
      <Button variant="secondary" onClick={onCancelar}>
        Cancelar
      </Button>
      <Button data-autofocus onClick={onConfirmar}>
        Sí, aprobar
      </Button>
    </Modal>
  )
}
