import type { ReactNode } from 'react'
import { cx } from '../../lib/cx'
import { CarIcon } from './icons'

interface EmptyStateProps {
  title: string
  description?: string
  /** Ícono dentro del círculo azul. Por defecto, un auto. */
  icon?: ReactNode
  /** Acción opcional, por ejemplo un `<Button>` o un enlace. */
  action?: ReactNode
  className?: string
}

export function EmptyState({ title, description, icon, action, className }: EmptyStateProps) {
  return (
    <div
      className={cx(
        'rounded-xl border border-asfalto-200 bg-white px-6 py-12 text-center shadow-card sm:py-16',
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="mx-auto flex size-16 items-center justify-center rounded-full bg-selva-50 text-selva-700 ring-8 ring-selva-50/60"
      >
        {icon ?? <CarIcon className="size-8" />}
      </div>
      <p className="mt-6 text-lg font-semibold text-asfalto-900">{title}</p>
      {description && <p className="mx-auto mt-2 max-w-md text-asfalto-600">{description}</p>}
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  )
}
