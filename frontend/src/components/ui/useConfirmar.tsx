import { useCallback, useState, type ReactNode } from 'react'
import { ModalConfirmar, type OpcionesConfirmar } from './ModalConfirmar'

/**
 * Pide confirmación antes de una acción. `confirmar(opciones, accion)` abre el modal y solo llama a
 * `accion` si la persona pulsa el botón de confirmar. El componente que lo usa debe pintar `modal`.
 */
export function useConfirmar(): {
  confirmar: (opciones: OpcionesConfirmar, accion: () => void) => void
  modal: ReactNode
} {
  const [pendiente, setPendiente] = useState<{ opciones: OpcionesConfirmar; accion: () => void } | null>(null)

  const confirmar = useCallback((opciones: OpcionesConfirmar, accion: () => void) => {
    setPendiente({ opciones, accion })
  }, [])

  const modal = pendiente ? (
    <ModalConfirmar
      {...pendiente.opciones}
      onCancelar={() => setPendiente(null)}
      onConfirmar={() => {
        const { accion } = pendiente
        setPendiente(null)
        accion()
      }}
    />
  ) : null

  return { confirmar, modal }
}
