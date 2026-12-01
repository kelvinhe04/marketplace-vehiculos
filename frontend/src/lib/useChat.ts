import { useCallback, useRef, useState } from 'react'
import { enviarMensajeChat } from '../api/chat'
import { construirHistorial, type EntradaChat } from './chat'
import { mensajeDeError } from './errores'

const SIN_CONEXION = 'No se pudo conectar con el servidor. Intenta de nuevo.'

/** Estado de la conversación del chat. Vive mientras la página no se recarga (CA-18.8). */
export function useChat() {
  const [entradas, setEntradas] = useState<EntradaChat[]>([])
  const [enviando, setEnviando] = useState(false)
  const siguienteId = useRef(1)

  const enviar = useCallback(
    async (texto: string) => {
      const mensaje = texto.trim()
      if (!mensaje || enviando) return

      const historial = construirHistorial(entradas)
      const idUsuario = siguienteId.current++
      setEntradas((actuales) => [
        ...actuales,
        { id: idUsuario, tipo: 'usuario', texto: mensaje, vehiculos: [], enHistorial: true },
      ])
      setEnviando(true)

      // Si el intercambio no sirve para dar contexto (bloqueado o con error), el mensaje del
      // usuario tampoco se manda en el historial.
      const excluirDelHistorial = (actuales: EntradaChat[]) =>
        actuales.map((e) => (e.id === idUsuario ? { ...e, enHistorial: false } : e))

      try {
        const respuesta = await enviarMensajeChat(mensaje, historial)
        const respuestaId = siguienteId.current++
        if (respuesta.bloqueado) {
          setEntradas((actuales) => [
            ...excluirDelHistorial(actuales),
            { id: respuestaId, tipo: 'aviso', texto: respuesta.respuesta, vehiculos: [], enHistorial: false },
          ])
        } else {
          setEntradas((actuales) => [
            ...actuales,
            {
              id: respuestaId,
              tipo: 'asistente',
              texto: respuesta.respuesta,
              vehiculos: respuesta.vehiculos,
              enHistorial: true,
            },
          ])
        }
      } catch (error) {
        const errorId = siguienteId.current++
        setEntradas((actuales) => [
          ...excluirDelHistorial(actuales),
          {
            id: errorId,
            tipo: 'error',
            texto: mensajeDeError(error, SIN_CONEXION),
            vehiculos: [],
            enHistorial: false,
          },
        ])
      } finally {
        setEnviando(false)
      }
    },
    [entradas, enviando],
  )

  return { entradas, enviando, enviar }
}
