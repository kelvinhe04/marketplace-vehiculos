import { useId, useState, type KeyboardEvent } from 'react'
import { fieldClasses } from '../ui/fieldStyles'
import { Button } from '../ui/Button'
import {
  MAX_CARACTERISTICAS,
  MAX_LARGO_CARACTERISTICA,
  largo,
} from '../../lib/validarAnuncio'

interface CaracteristicasEditorProps {
  valores: string[]
  onChange: (valores: string[]) => void
}

const MENSAJE_MAXIMO = `Máximo ${MAX_CARACTERISTICAS} características.`
const MENSAJE_LARGO = `Cada característica debe tener como máximo ${MAX_LARGO_CARACTERISTICA} caracteres.`

/** Lista de características del vehículo: se escribe una, se agrega y aparece como etiqueta. */
export function CaracteristicasEditor({ valores, onChange }: CaracteristicasEditorProps) {
  const id = useId()
  const ayudaId = `${id}-ayuda`
  const errorId = `${id}-error`
  const [texto, setTexto] = useState('')
  const [error, setError] = useState<string | null>(null)
  const limiteAlcanzado = valores.length >= MAX_CARACTERISTICAS

  function agregar() {
    const nueva = texto.trim()
    if (!nueva || limiteAlcanzado) return
    if (largo(nueva) > MAX_LARGO_CARACTERISTICA) {
      setError(MENSAJE_LARGO)
      return
    }
    setError(null)
    onChange([...valores, nueva])
    setTexto('')
  }

  function quitar(indice: number) {
    onChange(valores.filter((_, posicion) => posicion !== indice))
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // Enter agrega la característica; no debe enviar el formulario.
    if (event.key !== 'Enter') return
    event.preventDefault()
    agregar()
  }

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">
        Características
      </label>
      <div className="flex items-start gap-2">
        <input
          id={id}
          type="text"
          value={texto}
          onChange={(event) => {
            setTexto(event.target.value)
            setError(null)
          }}
          onKeyDown={handleKeyDown}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${ayudaId} ${errorId}` : ayudaId}
          className={fieldClasses({ error: error ?? undefined, className: 'flex-1' })}
        />
        <Button variant="secondary" className="mt-1 shrink-0" onClick={agregar}>
          Agregar
        </Button>
      </div>
      <p id={ayudaId} className="mt-1 text-sm text-slate-600">
        Escribe una y pulsa Enter para sumarla a la lista. Por ejemplo: Cámara de reversa.
      </p>
      {error && (
        <p id={errorId} className="mt-1 text-sm text-red-700">
          {error}
        </p>
      )}
      {limiteAlcanzado && (
        <p className="mt-1 text-sm font-medium text-amber-800">{MENSAJE_MAXIMO}</p>
      )}

      {valores.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {valores.map((valor, indice) => {
            const textoId = `${id}-${indice}`
            return (
              <li
                key={`${indice}-${valor}`}
                className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white py-0.5 pl-3 pr-1 text-sm text-slate-800"
              >
                <span id={textoId}>{valor}</span>
                <button
                  type="button"
                  aria-describedby={textoId}
                  onClick={() => quitar(indice)}
                  className="min-h-9 rounded-full px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-700"
                >
                  Quitar
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
