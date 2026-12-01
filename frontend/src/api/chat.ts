/** Llamada del chat (`specs/api.md`, #16). Es pública: no se envía el token. */
import { post } from './client'
import type { MensajeHistorial, RespuestaChat } from './types'

export function enviarMensajeChat(
  mensaje: string,
  historial: MensajeHistorial[],
  signal?: AbortSignal,
): Promise<RespuestaChat> {
  return post<RespuestaChat>('/chat', { mensaje, historial }, { anonymous: true, signal })
}
