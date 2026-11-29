/** Llamadas a los endpoints de anuncios del vendedor (`specs/api.md`, #7). */
import { del, get, post, put, upload } from './client'
import type { AnuncioDetalle, AnuncioEntrada, Foto } from './types'

/** El `id` puede venir de la URL de la página, así que se codifica antes de armar la ruta. */
function rutaAnuncio(id: number | string): string {
  return `/anuncios/${encodeURIComponent(String(id))}`
}

export function obtenerAnuncio(id: number | string, signal?: AbortSignal): Promise<AnuncioDetalle> {
  return get<AnuncioDetalle>(rutaAnuncio(id), { signal })
}

export function crearAnuncio(entrada: AnuncioEntrada): Promise<AnuncioDetalle> {
  return post<AnuncioDetalle>('/anuncios', entrada)
}

export function actualizarAnuncio(
  id: number | string,
  entrada: AnuncioEntrada,
): Promise<AnuncioDetalle> {
  return put<AnuncioDetalle>(rutaAnuncio(id), entrada)
}

/** `aprobado` pasa a `pausado`: deja de mostrarse en el catálogo. */
export function pausarAnuncio(id: number | string): Promise<AnuncioDetalle> {
  return post<AnuncioDetalle>(`${rutaAnuncio(id)}/pausar`)
}

/** `pausado` vuelve a `aprobado` con el mismo `aprobado_en`. */
export function reanudarAnuncio(id: number | string): Promise<AnuncioDetalle> {
  return post<AnuncioDetalle>(`${rutaAnuncio(id)}/reanudar`)
}

/** Elimina el anuncio en cualquier estado, con sus fotos. Responde 204. */
export function eliminarAnuncio(id: number | string): Promise<void> {
  return del(rutaAnuncio(id))
}

/** Sube las fotos al final del anuncio. Devuelve **todas** las fotos del anuncio. */
export function subirFotos(id: number | string, archivos: File[]): Promise<Foto[]> {
  const formData = new FormData()
  for (const archivo of archivos) formData.append('archivos', archivo)
  return upload<Foto[]>(`${rutaAnuncio(id)}/fotos`, formData)
}

/** Borra una foto. Devuelve las fotos que quedan, ya renumeradas. */
export function borrarFoto(id: number | string, fotoId: number): Promise<Foto[]> {
  return del<Foto[]>(`${rutaAnuncio(id)}/fotos/${fotoId}`)
}
