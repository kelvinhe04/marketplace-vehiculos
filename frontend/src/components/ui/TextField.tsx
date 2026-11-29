import { useId, type InputHTMLAttributes } from 'react'
import { cx } from '../../lib/cx'

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  /** Mensaje de error; se muestra bajo el campo y se asocia a él para los lectores de pantalla. */
  error?: string
}

/** Campo de texto con su etiqueta y su mensaje de error. */
export function TextField({ label, error, id, className, ...props }: TextFieldProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  const errorId = `${inputId}-error`

  return (
    <div>
      <label htmlFor={inputId} className="block text-sm font-medium text-slate-700">
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={cx(
          'mt-1 block min-h-11 w-full rounded-lg border bg-white px-3 py-2 text-base text-slate-900 sm:text-sm',
          'placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-orange-500',
          error ? 'border-red-500' : 'border-slate-300',
          className,
        )}
        {...props}
      />
      {error && (
        <p id={errorId} className="mt-1 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}
