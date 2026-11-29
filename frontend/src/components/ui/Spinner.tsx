import { cx } from '../../lib/cx'

interface SpinnerProps {
  /** Texto visible y leído por los lectores de pantalla. */
  label?: string
  className?: string
}

export function Spinner({ label = 'Cargando…', className }: SpinnerProps) {
  return (
    <div
      role="status"
      className={cx('flex items-center justify-center gap-3 py-10 text-asfalto-500', className)}
    >
      <svg
        className="size-6 animate-spin text-selva-700"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path
          className="opacity-90"
          fill="currentColor"
          d="M4 12a8 8 0 0 1 8-8v4a4 4 0 0 0-4 4H4z"
        />
      </svg>
      <span className="text-sm font-medium">{label}</span>
    </div>
  )
}
