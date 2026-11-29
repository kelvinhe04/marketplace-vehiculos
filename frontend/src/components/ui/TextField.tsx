import { useId, type InputHTMLAttributes } from 'react'
import { fieldClasses } from './fieldStyles'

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
      <label htmlFor={inputId} className="block text-sm font-medium text-asfalto-700">
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={fieldClasses({ error, className })}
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
