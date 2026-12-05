import { quitarCitas } from '../../lib/chat'

/** Texto de una respuesta del asistente, sin las citas `[#ID]` y con sus saltos de línea. */
export function TextoRespuesta({ texto }: { texto: string }) {
  return <>{quitarCitas(texto)}</>
}
