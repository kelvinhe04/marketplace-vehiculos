import { cx } from '../../lib/cx'
import { CarIcon } from './icons'

interface SpinnerProps {
  /** Texto visible y leído por los lectores de pantalla. */
  label?: string
  className?: string
}

/** Indicador de carga: un carro que avanza sobre la línea de calzada. */
export function Spinner({ label = 'Cargando…', className }: SpinnerProps) {
  return (
    <div
      role="status"
      className={cx('flex flex-col items-center justify-center gap-3 py-10 text-asfalto-500', className)}
    >
      <div aria-hidden="true" className="relative h-14 w-56 overflow-hidden">
        <CarIcon className="anim-rebote absolute bottom-3 left-1/2 -ml-5 size-10 text-asfalto-900" />
        <div className="absolute inset-x-0 bottom-0 h-3 rounded-full bg-asfalto-800" />
        <div className="anim-calzada absolute inset-x-3 bottom-[5px] h-[2px]" />
      </div>
      <span className="text-sm font-medium">{label}</span>
    </div>
  )
}
