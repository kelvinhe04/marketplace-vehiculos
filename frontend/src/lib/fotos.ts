/** Reglas de las fotos de un anuncio (RN-29 y RN-30) y su URL pública. */
import { BACKEND_URL } from '../api/client'

export const MAX_FOTOS = 10
/** 5 MB: 5 242 880 bytes. */
export const MAX_BYTES_FOTO = 5 * 1024 * 1024

const TIPOS_PERMITIDOS = ['image/jpeg', 'image/png', 'image/webp']
const EXTENSIONES_PERMITIDAS = ['.jpg', '.jpeg', '.png', '.webp']

export const MENSAJE_FORMATO = 'Formato de imagen no permitido. Usa JPG, PNG o WEBP.'
export const MENSAJE_PESO = 'Cada foto debe pesar como máximo 5 MB.'
export const MENSAJE_MAXIMO = `Puedes subir como máximo ${MAX_FOTOS} fotos.`

/**
 * El navegador solo conoce el tipo que declara el archivo; el backend vuelve a comprobar el
 * formato por su contenido. Si el tipo viene vacío se usa la extensión.
 */
function formatoPermitido(archivo: File): boolean {
  if (archivo.type) return TIPOS_PERMITIDOS.includes(archivo.type)
  const nombre = archivo.name.toLowerCase()
  return EXTENSIONES_PERMITIDAS.some((extension) => nombre.endsWith(extension))
}

export interface ResultadoArchivos {
  /** Archivos que se pueden agregar. */
  aceptados: File[]
  /** Mensaje para mostrar, o `null` si todo estaba bien. */
  error: string | null
}

/**
 * Revisa los archivos elegidos antes de agregarlos. Los que no son JPG, PNG o WEBP o pesan más
 * de 5 MB se descartan con su mensaje; si con los demás el anuncio pasaría de 10 fotos
 * (`yaHay` son las que ya tiene), no se agrega ninguno, igual que hace el backend (RN-29).
 */
export function validarArchivos(archivos: File[], yaHay: number): ResultadoArchivos {
  let error: string | null = null
  const aceptados: File[] = []
  for (const archivo of archivos) {
    if (!formatoPermitido(archivo)) {
      error ??= MENSAJE_FORMATO
    } else if (archivo.size > MAX_BYTES_FOTO) {
      error ??= MENSAJE_PESO
    } else {
      aceptados.push(archivo)
    }
  }
  if (yaHay + aceptados.length > MAX_FOTOS) return { aceptados: [], error: MENSAJE_MAXIMO }
  return { aceptados, error }
}

/** URL para mostrar una foto: las que empiezan con `/uploads/` se sirven desde el backend. */
export function urlFoto(url: string): string {
  return url.startsWith('/uploads/') ? `${BACKEND_URL}${url}` : url
}
