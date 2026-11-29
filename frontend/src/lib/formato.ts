const numero = new Intl.NumberFormat('en-US')

/** `16900` → `$16,900`. */
export function formatearPrecio(precio: number): string {
  return `$${numero.format(precio)}`
}

/** `72000` → `72,000 km`. */
export function formatearKm(km: number): string {
  return `${numero.format(km)} km`
}
