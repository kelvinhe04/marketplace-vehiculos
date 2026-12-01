import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { eliminarAnuncio, pausarAnuncio, reanudarAnuncio } from '../api/anuncios'
import type { AnuncioGestion, EstadoAnuncio } from '../api/types'
import { listarMisAnuncios } from '../api/vendedores'
import { CONFIRMAR_ELIMINAR } from '../components/anuncios/AccionesAnuncio'
import { EstadoBadge } from '../components/anuncios/EstadoBadge'
import { Aviso } from '../components/ui/Aviso'
import { Button } from '../components/ui/Button'
import { buttonClasses } from '../components/ui/buttonStyles'
import { EmptyState } from '../components/ui/EmptyState'
import { ErrorMessage } from '../components/ui/ErrorMessage'
import { CarIcon } from '../components/ui/icons'
import { Spinner } from '../components/ui/Spinner'
import { tituloAnuncio } from '../lib/anuncios'
import { mensajeDeError } from '../lib/errores'
import { urlFoto } from '../lib/fotos'
import { formatearPrecio } from '../lib/formato'

type Carga =
  | { tipo: 'cargando' }
  | { tipo: 'listo' }
  | { tipo: 'error'; mensaje: string }

/** Estados en los que se puede editar el anuncio (RN-21). */
const EDITABLES: EstadoAnuncio[] = ['pendiente', 'aprobado', 'pausado', 'rechazado']

export function MyListingsPage() {
  // Después de publicar se llega con el aviso en el estado de navegación (CA-7.32, CA-11.12).
  const aviso = (useLocation().state as { aviso?: string } | null)?.aviso
  const [carga, setCarga] = useState<Carga>({ tipo: 'cargando' })
  const [anuncios, setAnuncios] = useState<AnuncioGestion[]>([])
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    listarMisAnuncios(controller.signal)
      .then((lista) => {
        if (controller.signal.aborted) return
        setAnuncios(lista)
        setCarga({ tipo: 'listo' })
      })
      .catch((fallo: unknown) => {
        if (controller.signal.aborted) return
        setCarga({
          tipo: 'error',
          mensaje: mensajeDeError(fallo, 'No se pudieron cargar tus anuncios. Intenta de nuevo.'),
        })
      })
    return () => controller.abort()
  }, [intento])

  const botonPublicar = (
    <Link to="/publicar" className={buttonClasses({ variant: 'primary' })}>
      Publicar anuncio
    </Link>
  )

  return (
    <div>
      {aviso && (
        <Aviso tono="exito" role="status" className="mb-6">
          {aviso}
        </Aviso>
      )}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-5xl leading-none font-bold text-asfalto-900">Mis anuncios</h1>
        {botonPublicar}
      </div>

      <div className="mt-8">
        {carga.tipo === 'cargando' && <Spinner />}
        {carga.tipo === 'error' && (
          <ErrorMessage
            message={carga.mensaje}
            onRetry={() => {
              setCarga({ tipo: 'cargando' })
              setIntento((n) => n + 1)
            }}
          />
        )}
        {carga.tipo === 'listo' &&
          (anuncios.length === 0 ? (
            <EmptyState title="Aún no tienes anuncios." action={botonPublicar} />
          ) : (
            <ul className="space-y-4">
              {anuncios.map((anuncio) => (
                <FilaAnuncio
                  key={anuncio.id}
                  anuncio={anuncio}
                  onCambio={(nuevo) =>
                    setAnuncios((lista) => lista.map((a) => (a.id === nuevo.id ? nuevo : a)))
                  }
                  onEliminado={() =>
                    setAnuncios((lista) => lista.filter((a) => a.id !== anuncio.id))
                  }
                />
              ))}
            </ul>
          ))}
      </div>
    </div>
  )
}

interface FilaAnuncioProps {
  anuncio: AnuncioGestion
  onCambio: (anuncio: AnuncioGestion) => void
  onEliminado: () => void
}

function FilaAnuncio({ anuncio, onCambio, onEliminado }: FilaAnuncioProps) {
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const titulo = tituloAnuncio(anuncio)

  async function ejecutar(accion: () => Promise<void>, respaldo: string) {
    setError(null)
    setOcupado(true)
    try {
      await accion()
    } catch (fallo) {
      setError(mensajeDeError(fallo, respaldo))
    } finally {
      setOcupado(false)
    }
  }

  // Pausar y reanudar devuelven el detalle; solo cambian el estado y las fechas de la fila.
  const cambiarEstado = (llamada: () => Promise<{ estado: EstadoAnuncio; actualizado_en: string }>) =>
    async () => {
      const respuesta = await llamada()
      onCambio({ ...anuncio, estado: respuesta.estado, actualizado_en: respuesta.actualizado_en })
    }

  function eliminar() {
    if (!window.confirm(CONFIRMAR_ELIMINAR)) return
    void ejecutar(async () => {
      await eliminarAnuncio(anuncio.id)
      onEliminado()
    }, 'No se pudo eliminar el anuncio. Intenta de nuevo.')
  }

  return (
    <li className="flex flex-col gap-4 rounded-xl border border-asfalto-200 bg-white p-4 shadow-card sm:flex-row">
      <div className="aspect-[4/3] w-full shrink-0 overflow-hidden rounded-lg bg-white sm:w-48">
        {anuncio.foto_portada ? (
          <img
            src={urlFoto(anuncio.foto_portada)}
            alt=""
            loading="lazy"
            className="size-full object-contain"
          />
        ) : (
          <div
            aria-hidden="true"
            className="flex size-full items-center justify-center text-asfalto-300"
          >
            <CarIcon className="size-12" />
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-2xl leading-tight font-semibold text-asfalto-900">{titulo}</h2>
            <p className="numeros-tabulares font-display text-3xl font-bold text-asfalto-900">
              {formatearPrecio(anuncio.precio)}
            </p>
          </div>
          <EstadoBadge estado={anuncio.estado} />
        </div>
        {anuncio.estado === 'rechazado' && anuncio.motivo_rechazo && (
          <p className="text-sm font-medium text-red-700">
            Motivo del rechazo: {anuncio.motivo_rechazo}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/anuncios/${anuncio.id}`}
            className={buttonClasses({ variant: 'secondary', size: 'sm' })}
          >
            Ver
          </Link>
          {EDITABLES.includes(anuncio.estado) && (
            <Link
              to={`/anuncios/${anuncio.id}/editar`}
              className={buttonClasses({ variant: 'secondary', size: 'sm' })}
            >
              Editar
            </Link>
          )}
          {anuncio.estado === 'aprobado' && (
            <Button
              variant="secondary"
              size="sm"
              disabled={ocupado}
              onClick={() =>
                void ejecutar(
                  cambiarEstado(() => pausarAnuncio(anuncio.id)),
                  'No se pudo pausar el anuncio. Intenta de nuevo.',
                )
              }
            >
              Pausar
            </Button>
          )}
          {anuncio.estado === 'pausado' && (
            <Button
              variant="secondary"
              size="sm"
              disabled={ocupado}
              onClick={() =>
                void ejecutar(
                  cambiarEstado(() => reanudarAnuncio(anuncio.id)),
                  'No se pudo reanudar el anuncio. Intenta de nuevo.',
                )
              }
            >
              Reanudar
            </Button>
          )}
          <Button variant="danger-outline" size="sm" disabled={ocupado} onClick={eliminar}>
            Eliminar
          </Button>
        </div>
        {error && <ErrorMessage message={error} />}
      </div>
    </li>
  )
}
