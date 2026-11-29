import { ApiError } from '../api/client'

/** Texto para mostrar de un error: el `detail` de la API, o `respaldo` si fue otro tipo de fallo. */
export function mensajeDeError(error: unknown, respaldo: string): string {
  return error instanceof ApiError ? error.detail : respaldo
}
