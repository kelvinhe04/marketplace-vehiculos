import { useState } from 'react'

/** Proporción (ancho / alto) de los recuadros de foto: 16:9. */
const PROPORCION_RECUADRO = 16 / 9
/** Una foto con una proporción así de cercana al recuadro lo llena recortando como máximo ~14 %. */
const TOLERANCIA = 0.14

/**
 * Foto de un vehículo en un recuadro 16:9 de tamaño fijo, para que todas las tarjetas tengan la
 * misma altura. Si la foto es casi 16:9 llena el recuadro (`object-cover`, recorte mínimo); si es
 * más cuadrada o más alargada se ve entera (`object-contain`) y quedan bandas del color de fondo
 * del contenedor (blanco). El contenedor debe ser `relative`, `aspect-video` y `overflow-hidden`.
 */
export function FotoCompleta({
  src,
  alt = '',
  loading,
}: {
  src: string
  alt?: string
  loading?: 'lazy' | 'eager'
}) {
  const [llena, setLlena] = useState(false)

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      onLoad={(evento) => {
        const { naturalWidth, naturalHeight } = evento.currentTarget
        if (!naturalWidth || !naturalHeight) return
        const relacion = naturalWidth / naturalHeight / PROPORCION_RECUADRO
        setLlena(Math.abs(relacion - 1) <= TOLERANCIA)
      }}
      className={`absolute inset-0 size-full ${llena ? 'object-cover' : 'object-contain'}`}
    />
  )
}
