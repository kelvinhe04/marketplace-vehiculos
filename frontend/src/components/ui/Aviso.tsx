import type { HTMLAttributes } from 'react'
import { cx } from '../../lib/cx'

type Tono = 'exito' | 'advertencia' | 'info'

const tonos: Record<Tono, string> = {
  exito: 'border-green-200 bg-green-50 text-green-900',
  advertencia: 'border-amber-200 bg-amber-50 text-amber-900',
  info: 'border-selva-200 bg-selva-50 text-selva-900',
}

interface AvisoProps extends HTMLAttributes<HTMLDivElement> {
  tono?: Tono
}

/**
 * Mensaje informativo que no es un error. Para avisos que aparecen después de una acción
 * (por ejemplo «Cambios guardados.») pasa `role="status"` para que lo lean los lectores de
 * pantalla; los errores usan `ErrorMessage`.
 */
export function Aviso({ tono = 'info', className, ...props }: AvisoProps) {
  return (
    <div
      className={cx('rounded-xl border p-4 text-sm font-medium', tonos[tono], className)}
      {...props}
    />
  )
}
