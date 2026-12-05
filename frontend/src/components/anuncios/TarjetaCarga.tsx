/** Tarjeta de carga con brillo, del mismo tamaño que `TarjetaAnuncio`. */
export function TarjetaCarga() {
  return (
    <li aria-hidden="true" className="overflow-hidden rounded-2xl bg-white shadow-card">
      <div className="anim-brillo aspect-video" />
      <div className="space-y-3 p-4">
        <div className="anim-brillo h-5 w-3/4 rounded" />
        <div className="anim-brillo h-9 w-1/2 rounded" />
        <div className="anim-brillo h-4 w-full rounded" />
        <div className="anim-brillo h-4 w-2/3 rounded" />
      </div>
    </li>
  )
}
