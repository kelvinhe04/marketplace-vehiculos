import { useState, useEffect } from 'react'

export const ERROR_CARGA = 'No se pudo cargar la información. Intenta de nuevo.'

export function formatearFecha(iso: string): string {
  return new Date(iso).toLocaleDateString('es-PA', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

type Resultado<T> = { clave: string; tipo: 'listo'; datos: T } | { clave: string; tipo: 'error' }

/**
 * Carga datos al montar y cada vez que cambia `clave`. `datos` es `null` mientras carga o si
 * falló (`error`). `cambiar` reemplaza los datos ya cargados (para actualizar una fila sin
 * volver a pedirlos) y `recargar` los vuelve a pedir.
 */
export function useCarga<T>(cargar: (signal: AbortSignal) => Promise<T>, clave: string) {
  const [resultado, setResultado] = useState<Resultado<T> | null>(null)
  const [intento, setIntento] = useState(0)
  const claveCompleta = `${clave}#${intento}`

  useEffect(() => {
    const controller = new AbortController()
    cargar(controller.signal)
      .then((datos) => {
        if (!controller.signal.aborted) setResultado({ clave: claveCompleta, tipo: 'listo', datos })
      })
      .catch(() => {
        if (!controller.signal.aborted) setResultado({ clave: claveCompleta, tipo: 'error' })
      })
    return () => controller.abort()
    // `cargar` se recrea en cada render; `clave` resume lo que la define.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claveCompleta])

  const vigente = resultado?.clave === claveCompleta
  return {
    cargando: !vigente,
    error: vigente && resultado.tipo === 'error',
    datos: vigente && resultado.tipo === 'listo' ? resultado.datos : null,
    cambiar: (datos: T) => setResultado({ clave: claveCompleta, tipo: 'listo', datos }),
    recargar: () => setIntento((n) => n + 1),
  }
}
