const numero = new Intl.NumberFormat('en-US')

/** `16900` → `$16,900`. */
export function formatearPrecio(precio: number): string {
  return `$${numero.format(precio)}`
}

const formatoMesAnio = new Intl.DateTimeFormat('es-PA', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

/** `2026-11-20T14:00:00Z` → `noviembre 2026`. */
export function formatearMesAnio(fecha: string): string {
  const partes = formatoMesAnio.formatToParts(new Date(fecha))
  const valor = (tipo: string) => partes.find((parte) => parte.type === tipo)?.value ?? ''
  return `${valor('month')} ${valor('year')}`
}

/** `72000` → `72,000 km`. */
export function formatearKm(km: number): string {
  return `${numero.format(km)} km`
}
