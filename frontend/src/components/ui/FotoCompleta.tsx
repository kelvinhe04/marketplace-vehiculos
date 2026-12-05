import { cx } from '../../lib/cx'

/**
 * Foto de un vehículo que llena un recuadro 16:9 de tamaño fijo (`object-cover`), para que todas las
 * tarjetas tengan la misma altura y no queden bandas: si la proporción de la foto es otra, se recorta
 * un poco. El contenedor debe ser `relative`, `aspect-video` y `overflow-hidden`.
 */
export function FotoCompleta({
  src,
  alt = '',
  loading,
  className,
}: {
  src: string
  alt?: string
  loading?: 'lazy' | 'eager'
  /** Clases extra para la imagen, por ejemplo una transición de opacidad. */
  className?: string
}) {
  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      className={cx('absolute inset-0 size-full object-cover', className)}
    />
  )
}
