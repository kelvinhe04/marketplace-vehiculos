import { useId, type SelectHTMLAttributes } from 'react'
import { fieldClasses } from './fieldStyles'

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string
  /** Opciones con el valor que viaja a la API y la etiqueta que se muestra. */
  options: ReadonlyArray<{ value: string; label: string }>
  /** Si se pasa, agrega una primera opción vacía con este texto para obligar a elegir. */
  placeholder?: string
  /** Mensaje de error; se muestra bajo el campo y se asocia a él para los lectores de pantalla. */
  error?: string
}

/** Lista desplegable con su etiqueta y su mensaje de error. */
export function Select({ label, options, placeholder, error, id, className, ...props }: SelectProps) {
  const autoId = useId()
  const selectId = id ?? autoId
  const errorId = `${selectId}-error`

  return (
    <div>
      <label htmlFor={selectId} className="block text-sm font-medium text-asfalto-700">
        {label}
      </label>
      <select
        id={selectId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={fieldClasses({ error, className })}
        {...props}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error && (
        <p id={errorId} className="mt-1 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}
