import { useId, type TextareaHTMLAttributes } from 'react'
import { fieldClasses } from './fieldStyles'

interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string
  /** Mensaje de error; se muestra bajo el campo y se asocia a él para los lectores de pantalla. */
  error?: string
}

/** Área de texto de varias líneas con su etiqueta y su mensaje de error. */
export function TextArea({ label, error, id, className, rows = 5, ...props }: TextAreaProps) {
  const autoId = useId()
  const areaId = id ?? autoId
  const errorId = `${areaId}-error`

  return (
    <div>
      <label htmlFor={areaId} className="block text-sm font-medium text-asfalto-700">
        {label}
      </label>
      <textarea
        id={areaId}
        rows={rows}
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
