import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cx } from '../../lib/cx'

interface ModalProps {
  titulo: string
  descripcion: string
  /** Icono circular de arriba. */
  icono: ReactNode
  /** `exito` pinta el icono de verde; `aviso` de amarillo. */
  tono?: 'exito' | 'aviso'
  /** Contenido extra entre el texto y los botones, por ejemplo un campo de texto. */
  contenido?: ReactNode
  /** Botones de abajo. El que lleve `data-autofocus` recibe el foco al abrir. */
  children: ReactNode
  /**
   * Cierra el modal con la tecla Escape y con un clic fuera. Si no se pasa, el modal solo se
   * cierra con sus botones (por ejemplo, el de éxito).
   */
  onCerrar?: () => void
}

const FOCOS = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'

/**
 * Ventana modal accesible: `role="dialog"`, foco al botón principal, el foco no sale del modal
 * con Tab, la página de atrás no recibe clics y, al cerrarse, el foco vuelve a donde estaba.
 */
export function Modal({ titulo, descripcion, icono, tono = 'aviso', contenido, children, onCerrar }: ModalProps) {
  const idTitulo = useId()
  const idTexto = useId()
  const caja = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null
    const ocupado = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const principal = caja.current?.querySelector<HTMLElement>('[data-autofocus]')
    ;(principal ?? caja.current?.querySelector<HTMLElement>(FOCOS))?.focus()
    return () => {
      document.body.style.overflow = ocupado
      anterior?.focus?.()
    }
  }, [])

  function alPulsarTecla(evento: React.KeyboardEvent) {
    if (evento.key === 'Escape' && onCerrar) {
      evento.stopPropagation()
      onCerrar()
      return
    }
    if (evento.key !== 'Tab') return
    // El foco da la vuelta dentro del modal.
    const enfocables = [...(caja.current?.querySelectorAll<HTMLElement>(FOCOS) ?? [])]
    if (enfocables.length === 0) return
    const primero = enfocables[0]
    const ultimo = enfocables[enfocables.length - 1]
    if (evento.shiftKey && document.activeElement === primero) {
      evento.preventDefault()
      ultimo.focus()
    } else if (!evento.shiftKey && document.activeElement === ultimo) {
      evento.preventDefault()
      primero.focus()
    }
  }

  return createPortal(
    <div
      className="anim-modal-fondo fixed inset-0 z-[60] flex items-center justify-center bg-asfalto-900/60 p-4 backdrop-blur-[2px]"
      onMouseDown={(evento) => {
        if (evento.target === evento.currentTarget) onCerrar?.()
      }}
      onKeyDown={alPulsarTecla}
    >
      <div
        ref={caja}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        aria-describedby={idTexto}
        className="anim-modal w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl"
      >
        <div
          aria-hidden="true"
          className={cx(
            'mx-auto flex size-14 items-center justify-center rounded-full',
            tono === 'exito' ? 'bg-selva-100 text-selva-700' : 'bg-senal-100 text-asfalto-900',
          )}
        >
          {icono}
        </div>
        <h2 id={idTitulo} className="mt-4 text-3xl font-bold text-asfalto-900">
          {titulo}
        </h2>
        <p id={idTexto} className="mt-2 text-sm leading-relaxed text-asfalto-600">
          {descripcion}
        </p>
        {contenido && <div className="mt-4 space-y-3 text-left">{contenido}</div>}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-center">{children}</div>
      </div>
    </div>,
    document.body,
  )
}
