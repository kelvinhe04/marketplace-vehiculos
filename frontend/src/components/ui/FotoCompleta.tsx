/**
 * Foto de un vehículo completa, sin recortes ni bandas: la foto entera (`object-contain`) sobre una
 * copia desenfocada de la misma foto que rellena los costados. El contenedor debe ser `relative`,
 * tener un tamaño fijo (por ejemplo `aspect-[3/2]`) y `overflow-hidden`.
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
    <>
      <img
        src={src}
        alt=""
        aria-hidden="true"
        loading={loading}
        className="absolute inset-0 size-full scale-125 object-cover blur-xl"
      />
      <img
        src={src}
        alt={alt}
        loading={loading}
        className="absolute inset-0 size-full object-contain"
      />
    </>
  )
}
