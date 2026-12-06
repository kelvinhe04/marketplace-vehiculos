import type { ReactNode } from 'react'
import { Button } from './Button'
import { CloseIcon, PauseIcon, TrashIcon } from './icons'
import { Modal } from './Modal'

const ICONOS: Record<'papelera' | 'cerrar' | 'pausa', ReactNode> = {
  papelera: <TrashIcon className="size-7" />,
  cerrar: <CloseIcon className="size-7" />,
  pausa: <PauseIcon className="size-7" />,
}

/** Textos y estilo de una confirmación. Son datos puros para poder declararlos como constantes. */
export interface OpcionesConfirmar {
  titulo: string
  descripcion: string
  /** Texto del botón que confirma, por ejemplo "Sí, eliminar". */
  textoConfirmar: string
  icono: keyof typeof ICONOS
  /** Pinta el botón de confirmar en rojo (acciones que no se pueden deshacer). */
  peligro?: boolean
}

interface ModalConfirmarProps extends OpcionesConfirmar {
  onConfirmar: () => void
  onCancelar: () => void
}

/**
 * Confirmación antes de una acción: reemplaza al `window.confirm` del navegador para que todos los
 * avisos de la app se vean y se comporten igual (Cancelar, Escape y un clic fuera no hacen nada).
 */
export function ModalConfirmar({
  titulo,
  descripcion,
  textoConfirmar,
  icono,
  peligro = false,
  onConfirmar,
  onCancelar,
}: ModalConfirmarProps) {
  return (
    <Modal titulo={titulo} descripcion={descripcion} icono={ICONOS[icono]} onCerrar={onCancelar}>
      <Button variant="secondary" onClick={onCancelar}>
        Cancelar
      </Button>
      <Button data-autofocus variant={peligro ? 'danger' : 'primary'} onClick={onConfirmar}>
        {textoConfirmar}
      </Button>
    </Modal>
  )
}
