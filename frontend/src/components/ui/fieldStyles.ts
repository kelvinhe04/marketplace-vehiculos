import { cx } from '../../lib/cx'

/** Clases de los campos de formulario (`TextField`, `Select`, `TextArea`): mismo aspecto y mismo foco. */
export function fieldClasses({ error, className }: { error?: string; className?: string } = {}) {
  return cx(
    'mt-1.5 block min-h-11 w-full rounded-lg border bg-white px-3 py-2 text-base text-slate-900 shadow-xs sm:text-sm',
    'placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-600',
    error ? 'border-red-500' : 'border-slate-300 hover:border-slate-400',
    className,
  )
}
