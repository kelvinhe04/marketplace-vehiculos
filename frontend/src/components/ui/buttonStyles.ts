import { cx } from '../../lib/cx'

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'danger-outline'
export type ButtonSize = 'sm' | 'md'

const base =
  'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-selva-700 ' +
  'disabled:cursor-not-allowed disabled:opacity-60'

const variants: Record<ButtonVariant, string> = {
  // Naranja solo para la acción principal de cada pantalla. Texto oscuro para tener buen contraste.
  primary:
    'bg-senal-400 text-asfalto-900 shadow-sm hover:bg-senal-500 disabled:hover:bg-senal-400',
  secondary:
    'border border-asfalto-300 bg-white text-asfalto-700 hover:bg-asfalto-50 disabled:hover:bg-white',
  danger: 'bg-red-600 text-white hover:bg-red-700 disabled:hover:bg-red-600',
  'danger-outline':
    'border border-red-200 bg-white text-red-700 hover:bg-red-50 disabled:hover:bg-white',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-3 py-1.5 text-sm',
  md: 'min-h-11 px-5 py-2.5 text-sm',
}

/**
 * Clases de un botón. Sirve también para que un `<Link>` se vea como botón:
 * `<Link className={buttonClasses({ variant: 'primary' })} to="/publicar">`.
 */
export function buttonClasses({
  variant = 'primary',
  size = 'md',
  className,
}: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}): string {
  return cx(base, variants[variant], sizes[size], className)
}
