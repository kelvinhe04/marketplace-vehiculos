import { useId, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { cx } from '../../lib/cx'
import { MAX_BYTES_FOTO, MAX_FOTOS, validarArchivos } from '../../lib/fotos'
import { Button } from '../ui/Button'
import { PhotoIcon } from '../ui/icons'

/** Una foto lista para mostrarse: ya guardada (URL del servidor) o elegida y aún sin subir. */
export interface FotoMostrada {
  clave: string | number
  /** Puede faltar si el navegador no pudo crear la vista previa. */
  src?: string
  alt: string
}

interface CampoFotosProps {
  fotos: FotoMostrada[]
  /** Recibe los archivos que pasaron la revisión de formato, tamaño y cantidad. */
  onAgregar: (archivos: File[]) => void
  onQuitar: (clave: FotoMostrada['clave']) => void
  /** Mientras es `true` no se puede agregar ni quitar nada (hay una subida o un borrado en curso). */
  ocupado?: boolean
  /** Texto que se muestra mientras `ocupado`. */
  textoOcupado?: string
  /** Error que viene de fuera del campo (por ejemplo, el `detail` de la API). */
  error?: string | null
}

const MB = MAX_BYTES_FOTO / (1024 * 1024)

/**
 * Campo «Fotos»: elige archivos con el botón o arrastrándolos a la zona punteada, muestra las
 * miniaturas en orden (la primera es la portada) y permite quitarlas. No sabe si las fotos
 * están en el servidor o en el navegador: quien lo usa decide qué pasa al agregar y al quitar.
 */
export function CampoFotos({
  fotos,
  onAgregar,
  onQuitar,
  ocupado = false,
  textoOcupado = 'Subiendo fotos…',
  error,
}: CampoFotosProps) {
  const id = useId()
  const ayudaId = `${id}-ayuda`
  const errorId = `${id}-error`
  const inputRef = useRef<HTMLInputElement>(null)
  const [errorArchivos, setErrorArchivos] = useState<string | null>(null)
  const [arrastrando, setArrastrando] = useState(false)
  const mensaje = errorArchivos ?? error ?? null

  function procesar(elegidos: File[]) {
    if (elegidos.length === 0) return
    const { aceptados, error: errorNuevo } = validarArchivos(elegidos, fotos.length)
    setErrorArchivos(errorNuevo)
    if (aceptados.length > 0) onAgregar(aceptados)
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const elegidos = Array.from(event.target.files ?? [])
    // Se vacía para poder elegir otra vez el mismo archivo.
    event.target.value = ''
    procesar(elegidos)
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    if (ocupado) return
    // Sin esto el navegador no deja soltar los archivos en la zona.
    event.preventDefault()
    setArrastrando(true)
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    // Al pasar sobre un hijo también se dispara `dragleave`: solo cuenta si se sale de la zona.
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setArrastrando(false)
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setArrastrando(false)
    if (ocupado) return
    procesar(Array.from(event.dataTransfer.files))
  }

  return (
    <div>
      <label htmlFor={id} className="sr-only">
        Fotos
      </label>
      {/* El campo real queda oculto: se abre con el botón, que sí se ve y se alcanza con teclado. */}
      <input
        ref={inputRef}
        id={id}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        tabIndex={-1}
        onChange={handleChange}
        aria-describedby={mensaje ? `${ayudaId} ${errorId}` : ayudaId}
        className="sr-only"
      />

      <div
        role="group"
        aria-label="Zona para arrastrar fotos"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cx(
          'flex flex-col items-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors',
          arrastrando
            ? 'border-blue-700 bg-blue-50'
            : 'border-slate-300 bg-slate-50/70 hover:border-slate-400',
        )}
      >
        <span className="flex size-12 items-center justify-center rounded-full bg-blue-50 text-blue-700 ring-4 ring-blue-50/60">
          <PhotoIcon className="size-6" />
        </span>
        <p className="mt-3 text-sm font-semibold text-slate-900">
          {arrastrando ? 'Suelta las fotos aquí' : 'Arrastra y suelta tus fotos aquí'}
        </p>
        <p className="mt-1 text-sm text-slate-600">o</p>
        <Button
          variant="secondary"
          size="sm"
          className="mt-2"
          disabled={ocupado}
          onClick={() => inputRef.current?.click()}
        >
          Elegir fotos
        </Button>
        <p id={ayudaId} className="mt-3 max-w-md text-xs leading-relaxed text-slate-600">
          JPG, PNG o WEBP, de hasta {MB} MB cada una. Máximo {MAX_FOTOS} fotos. La primera es la
          portada.
        </p>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="text-slate-600">
          {fotos.length} de {MAX_FOTOS} fotos
        </p>
        {ocupado && (
          <span role="status" className="font-medium text-slate-700">
            {textoOcupado}
          </span>
        )}
      </div>
      {mensaje && (
        <p id={errorId} role="alert" className="mt-1 text-sm font-medium text-red-700">
          {mensaje}
        </p>
      )}

      {fotos.length > 0 && (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {fotos.map((foto, indice) => {
            const imagenId = `${id}-foto-${foto.clave}`
            return (
              <li
                key={foto.clave}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
              >
                <div className="relative">
                  <img
                    id={imagenId}
                    src={foto.src}
                    alt={foto.alt}
                    className="aspect-4/3 w-full bg-slate-100 object-cover"
                  />
                  {indice === 0 && (
                    <span className="absolute left-2 top-2 rounded-md bg-blue-700 px-2 py-0.5 text-xs font-semibold text-white shadow-sm">
                      Portada
                    </span>
                  )}
                </div>
                <div className="p-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="w-full"
                    aria-describedby={imagenId}
                    disabled={ocupado}
                    onClick={() => onQuitar(foto.clave)}
                  >
                    Quitar
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
