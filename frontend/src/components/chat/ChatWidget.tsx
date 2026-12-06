import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { EJEMPLO, MAX_MENSAJE, SALUDO, type EntradaChat } from '../../lib/chat'
import { useComparador } from '../../lib/comparador'
import { cx } from '../../lib/cx'
import { useChat } from '../../lib/useChat'
import { buttonClasses } from '../ui/buttonStyles'
import { fieldClasses } from '../ui/fieldStyles'
import { ChatIcon, CloseIcon, SendIcon } from '../ui/icons'
import { TarjetaVehiculoChat } from './TarjetaVehiculoChat'
import { TextoRespuesta } from './TextoRespuesta'

/** En pantallas angostas el panel ocupa casi todo el ancho y tapa la página a la que se navega. */
const ANCHO_MINIMO_PANEL_LATERAL = 640

const burbuja = 'max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed break-words whitespace-pre-wrap'

function Entrada({ entrada, alNavegar }: { entrada: EntradaChat; alNavegar: () => void }) {
  if (entrada.tipo === 'usuario') {
    return (
      <li
        data-mensaje-usuario
        className={cx(burbuja, 'self-end rounded-br-md bg-senal-400 text-asfalto-900')}
      >
        {entrada.texto}
      </li>
    )
  }
  if (entrada.tipo === 'aviso') {
    return (
      <li
        role="alert"
        className={cx(burbuja, 'self-start rounded-bl-md bg-amber-100 font-medium text-amber-900')}
      >
        {entrada.texto}
      </li>
    )
  }
  if (entrada.tipo === 'error') {
    return (
      <li
        role="alert"
        className={cx(burbuja, 'self-start rounded-bl-md bg-red-50 font-medium text-red-800')}
      >
        {entrada.texto}
      </li>
    )
  }
  return (
    <li className="flex max-w-full flex-col items-start gap-3 self-start">
      <p className={cx(burbuja, 'rounded-bl-md bg-white text-asfalto-800 shadow-card')}>
        <TextoRespuesta texto={entrada.texto} />
      </p>
      {entrada.vehiculos.length > 0 && (
        <ul aria-label="Vehículos citados" className="w-full space-y-3">
          {entrada.vehiculos.map((anuncio) => (
            <TarjetaVehiculoChat key={anuncio.id} anuncio={anuncio} alNavegar={alNavegar} />
          ))}
        </ul>
      )}
    </li>
  )
}

/**
 * Chat flotante del asistente (#18). Se monta una sola vez en el `Layout`, así que aparece en
 * todas las páginas y la conversación sigue al navegar; al recargar empieza vacía (CA-18.8).
 */
export function ChatWidget() {
  const { entradas, enviando, enviar } = useChat()
  const { ids } = useComparador()
  const [abierto, setAbierto] = useState(false)
  const [texto, setTexto] = useState('')
  const botonAbrirRef = useRef<HTMLButtonElement>(null)
  const areaRef = useRef<HTMLTextAreaElement>(null)
  const listaRef = useRef<HTMLDivElement>(null)
  const devolverFoco = useRef(false)

  // Foco en el campo al abrir y al terminar de esperar una respuesta.
  useEffect(() => {
    if (abierto && !enviando) areaRef.current?.focus()
  }, [abierto, enviando])

  // Al cerrar con el botón del panel, el foco vuelve al botón flotante.
  useEffect(() => {
    if (!abierto && devolverFoco.current) {
      devolverFoco.current = false
      botonAbrirRef.current?.focus()
    }
  }, [abierto])

  // Mientras espera, muestra el final (tu mensaje y "Escribiendo…"). Cuando llega la respuesta,
  // deja arriba tu último mensaje para leerla desde el principio, sin saltar a las tarjetas.
  useEffect(() => {
    const lista = listaRef.current
    if (!lista) return
    const ultima = entradas[entradas.length - 1]
    if (!enviando && ultima && ultima.tipo !== 'usuario') {
      const mensajes = lista.querySelectorAll<HTMLElement>('[data-mensaje-usuario]')
      const mensaje = mensajes[mensajes.length - 1]
      if (mensaje) {
        const margen = 20
        lista.scrollTop +=
          mensaje.getBoundingClientRect().top - lista.getBoundingClientRect().top - margen
        return
      }
    }
    lista.scrollTop = lista.scrollHeight
  }, [abierto, entradas, enviando])

  const puedeEnviar = texto.trim() !== '' && !enviando

  function cerrar() {
    devolverFoco.current = true
    setAbierto(false)
  }

  function alNavegar() {
    if (window.innerWidth < ANCHO_MINIMO_PANEL_LATERAL) setAbierto(false)
  }

  function enviarMensaje() {
    if (!puedeEnviar) return
    const mensaje = texto
    setTexto('')
    void enviar(mensaje)
  }

  function alEnviar(evento: FormEvent) {
    evento.preventDefault()
    enviarMensaje()
  }

  function alTeclear(evento: KeyboardEvent<HTMLTextAreaElement>) {
    if (evento.key === 'Enter' && !evento.shiftKey && !evento.nativeEvent.isComposing) {
      evento.preventDefault()
      enviarMensaje()
    }
  }

  return (
    <div
      className={cx(
        'fixed right-3 z-40 sm:right-6',
        // Deja libre la barra fija del comparador.
        ids.length > 0 ? 'bottom-20' : 'bottom-3 sm:bottom-6',
      )}
    >
      {abierto ? (
        <section
          role="dialog"
          aria-label="Asistente del marketplace"
          className={cx(
            'flex w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-2xl bg-asfalto-50 shadow-2xl shadow-asfalto-900/30 sm:w-[26rem]',
            ids.length > 0 ? 'h-[min(36rem,calc(100dvh-10rem))]' : 'h-[min(36rem,calc(100dvh-6rem))]',
          )}
        >
          <header className="bg-asfalto-900 text-white">
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <h2 className="font-display text-2xl leading-none font-bold">Asistente</h2>
                <p className="mt-1 text-xs text-asfalto-300">
                  Recomienda y compara vehículos del catálogo
                </p>
              </div>
              <button
                type="button"
                onClick={cerrar}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-asfalto-100 transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-senal-400"
              >
                <CloseIcon className="size-4" />
                Cerrar
              </button>
            </div>
            <div aria-hidden="true" className="h-1 bg-senal-400" />
          </header>

          <div
            ref={listaRef}
            role="log"
            aria-live="polite"
            aria-label="Conversación"
            tabIndex={0}
            className="flex-1 overflow-y-auto focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-selva-600"
          >
            <ul className="flex flex-col gap-6 p-5">
              <li className="flex max-w-[90%] flex-col gap-1.5 self-start">
                <p className={cx(burbuja, 'rounded-bl-md bg-white text-asfalto-800 shadow-card')}>
                  {SALUDO}
                </p>
                <p className="px-1 text-xs leading-relaxed text-asfalto-500">{EJEMPLO}</p>
              </li>
              {entradas.map((entrada) => (
                <Entrada key={entrada.id} entrada={entrada} alNavegar={alNavegar} />
              ))}
              {enviando && (
                <li
                  className={cx(burbuja, 'self-start rounded-bl-md bg-white text-asfalto-500 shadow-card')}
                >
                  Escribiendo…
                </li>
              )}
            </ul>
          </div>

          <form
            onSubmit={alEnviar}
            className="bg-white p-3 shadow-[0_-4px_12px_rgb(23_28_26/0.06)]"
          >
            <label htmlFor="chat-mensaje" className="sr-only">
              Mensaje para el asistente
            </label>
            <textarea
              id="chat-mensaje"
              ref={areaRef}
              rows={2}
              maxLength={MAX_MENSAJE}
              value={texto}
              disabled={enviando}
              onChange={(evento) => setTexto(evento.target.value)}
              onKeyDown={alTeclear}
              aria-describedby="chat-contador"
              placeholder="Escribe tu pregunta"
              className={fieldClasses({ className: 'mt-0 resize-none disabled:bg-asfalto-100' })}
            />
            <div className="mt-2 flex items-center justify-between gap-3">
              <p id="chat-contador" className="numeros-tabulares text-xs text-asfalto-500">
                {texto.length}/{MAX_MENSAJE}
              </p>
              <button type="submit" disabled={!puedeEnviar} className={buttonClasses({ size: 'sm' })}>
                <SendIcon className="size-4" />
                Enviar
              </button>
            </div>
          </form>
        </section>
      ) : (
        <button
          ref={botonAbrirRef}
          type="button"
          aria-label="Abrir asistente"
          onClick={() => setAbierto(true)}
          className="inline-flex min-h-14 items-center gap-2 rounded-full bg-senal-400 px-5 font-display text-xl font-bold text-asfalto-900 shadow-lg shadow-asfalto-900/25 transition-colors hover:bg-senal-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-selva-700"
        >
          <ChatIcon className="size-6" />
          <span className="hidden sm:inline">Asistente</span>
        </button>
      )}
    </div>
  )
}
