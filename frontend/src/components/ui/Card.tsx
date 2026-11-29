import type { HTMLAttributes } from 'react'
import { cx } from '../../lib/cx'

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** Espaciado interno. Desactívalo para tarjetas con imagen a sangre. */
  padded?: boolean
}

export function Card({ padded = true, className, ...props }: CardProps) {
  return (
    <div
      className={cx(
        'rounded-2xl border border-slate-200/80 bg-white shadow-card',
        padded && 'p-5 sm:p-6',
        className,
      )}
      {...props}
    />
  )
}
