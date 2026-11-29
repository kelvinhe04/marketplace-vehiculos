import { cx } from '../../lib/cx'

/** Clases de los campos de formulario (`TextField`, `Select`, `TextArea`): mismo aspecto y mismo foco. */
export function fieldClasses({ error, className }: { error?: string; className?: string } = {}) {
  return cx(
    'mt-1.5 block min-h-11 w-full rounded-lg border bg-white px-3 py-2 text-base text-asfalto-900 shadow-xs sm:text-sm',
    'placeholder:text-asfalto-400 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-selva-600',
    error ? 'border-red-500' : 'border-asfalto-300 hover:border-asfalto-400',
    className,
  )
}
