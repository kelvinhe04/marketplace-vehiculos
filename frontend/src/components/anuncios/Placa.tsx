import { cx } from '../../lib/cx'

/** Etiqueta con forma de placa vehicular: texto corto sobre fondo amarillo con borde oscuro. */
export function Placa({ children, className }: { children: string; className?: string }) {
  return (
    <span
      className={cx(
        'inline-block rounded-[5px] border-2 border-asfalto-900 bg-senal-400 px-2 py-px font-display text-sm leading-tight font-bold tracking-wide text-asfalto-900',
        className,
      )}
    >
      {children}
    </span>
  )
}
