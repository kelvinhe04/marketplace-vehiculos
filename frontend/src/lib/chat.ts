/** Lógica del chat (`specs/acceptance-criteria.md`, #18): historial y citas `[#ID]`. */
import type { AnuncioResumen, MensajeHistorial } from '../api/types'

export const MAX_MENSAJE = 500
export const MAX_HISTORIAL = 6
export const MAX_TEXTO_HISTORIAL = 2000

export const SALUDO = 'Hola, soy el asistente del marketplace. Cuéntame qué vehículo buscas.'
export const EJEMPLO = 'Por ejemplo: "busco un SUV automático, menos de 80 000 km y menor a $18 000"'

/**
 * Un elemento de la conversación.
 * - `usuario` y `asistente`: burbujas normales.
 * - `aviso`: respuesta bloqueada por el guardrail (`bloqueado` = `true`).
 * - `error`: fallo de la petición (429, 503 o sin conexión).
 */
export interface EntradaChat {
  id: number
  tipo: 'usuario' | 'asistente' | 'aviso' | 'error'
  texto: string
  /** Vehículos citados (solo en `asistente`). */
  vehiculos: AnuncioResumen[]
  /** Si se manda en el `historial` de los mensajes siguientes. */
  enHistorial: boolean
}

/**
 * `historial` de la próxima petición: los últimos 6 mensajes de la conversación, sin los
 * intercambios bloqueados ni los errores, y con cada texto recortado a 2000 caracteres.
 */
export function construirHistorial(entradas: EntradaChat[]): MensajeHistorial[] {
  return entradas
    .filter((entrada) => entrada.enHistorial && (entrada.tipo === 'usuario' || entrada.tipo === 'asistente'))
    .slice(-MAX_HISTORIAL)
    .map((entrada) => ({
      rol: entrada.tipo === 'usuario' ? 'usuario' : 'asistente',
      texto: entrada.texto.slice(0, MAX_TEXTO_HISTORIAL),
    }))
}

/**
 * Texto de una respuesta tal como se ve: sin las citas `[#ID]` (la API las exige y las valida, pero
 * la interfaz las oculta; los vehículos están en las tarjetas de abajo) y sin el espacio que las
 * precedía. Se conservan los saltos de línea.
 */
export function quitarCitas(texto: string): string {
  // `[^\S\n]` es "espacio en blanco que no es un salto de línea".
  return texto
    .replace(/[^\S\n]*\[#\d+\]/g, '')
    .replace(/[^\S\n]+([.,;:!?])/g, '$1')
    .replace(/[^\S\n]+$/gm, '')
}

export type TrozoTexto = { tipo: 'texto'; texto: string } | { tipo: 'cita'; id: number }

/** Separa un texto en trozos de texto y citas `[#ID]`. */
export function partirCitas(texto: string): TrozoTexto[] {
  const trozos: TrozoTexto[] = []
  let desde = 0
  for (const cita of texto.matchAll(/\[#(\d+)\]/g)) {
    if (cita.index > desde) trozos.push({ tipo: 'texto', texto: texto.slice(desde, cita.index) })
    trozos.push({ tipo: 'cita', id: Number(cita[1]) })
    desde = cita.index + cita[0].length
  }
  if (desde < texto.length) trozos.push({ tipo: 'texto', texto: texto.slice(desde) })
  return trozos
}
