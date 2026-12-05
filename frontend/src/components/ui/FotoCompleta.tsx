/**
 * Foto de un vehículo completa, sin recortes: se ve entera (`object-contain`) y, si no llena el
 * recuadro, quedan bandas del color de fondo del contenedor (blanco). El contenedor debe ser
 * `relative`, tener un tamaño fijo (por ejemplo `aspect-[3/2]`) y `overflow-hidden`.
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
  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      className="absolute inset-0 size-full object-contain"
    />
  )
}
