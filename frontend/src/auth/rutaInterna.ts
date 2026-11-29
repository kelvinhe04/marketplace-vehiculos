/**
 * Devuelve `valor` si es una ruta interna de la app, o `null` si no lo es (CA-6.19).
 *
 * Evita las redirecciones abiertas: la ruta debe empezar con `/` y no con `//`, así que
 * `//otro-sitio.com` y `https://otro-sitio.com` se descartan. Además se rechazan la barra
 * invertida y los saltos de línea o tabulaciones, que los navegadores convierten en `/` o
 * ignoran (`/\otro-sitio.com` y `/<tab>/otro-sitio.com` terminan siendo `//otro-sitio.com`).
 */
export function rutaInterna(valor: unknown): string | null {
  if (typeof valor !== 'string') return null
  if (!valor.startsWith('/') || valor.startsWith('//')) return null
  if (/[\\\t\n\r]/.test(valor)) return null
  return valor
}
