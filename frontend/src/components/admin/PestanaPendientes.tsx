import { useState } from 'react'
import { Link } from 'react-router'
import { aprobarAnuncio, listarAnunciosAdmin, type AnuncioAdmin } from '../../api/admin'
import type { Pagina } from '../../api/types'
import { tituloAnuncio } from '../../lib/anuncios'
import { mensajeDeError } from '../../lib/errores'
import { urlFoto } from '../../lib/fotos'
import { formatearPrecio } from '../../lib/formato'
import { Aviso } from '../ui/Aviso'
import { Button } from '../ui/Button'
import { buttonClasses } from '../ui/buttonStyles'
import { EmptyState } from '../ui/EmptyState'
import { ModalAprobar } from './ModalAprobar'
import { FotoCompleta } from '../ui/FotoCompleta'
import { ErrorMessage } from '../ui/ErrorMessage'
import { CarIcon } from '../ui/icons'
import { DialogoRechazo } from './DialogoRechazo'
import { formatearFecha, useCarga } from './carga'
import { EstadoCarga, Paginacion } from './utiles'

const TAMANO_PAGINA = 12

/** Anuncios `pendiente` para aprobar o rechazar (CA-12.17, CA-12.18). */
export function PestanaPendientes() {
  const [page, setPage] = useState(1)
  const [aviso, setAviso] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<number | null>(null)
  const [rechazando, setRechazando] = useState<AnuncioAdmin | null>(null)
  const [aprobando, setAprobando] = useState<AnuncioAdmin | null>(null)

  const carga = useCarga<Pagina<AnuncioAdmin>>(
    (signal) =>
      listarAnunciosAdmin({ estado: 'pendiente', page, page_size: TAMANO_PAGINA }, signal),
    `pendientes-${page}`,
  )
  const pagina = carga.datos

  /** Saca el anuncio de la lista; si la página queda vacía, vuelve a pedirla. */
  function quitar(id: number, mensaje: string) {
    setAviso(mensaje)
    if (!pagina) return
    const items = pagina.items.filter((anuncio) => anuncio.id !== id)
    if (items.length === 0 && pagina.pages > 1) {
      if (page > 1) setPage(page - 1)
      else carga.recargar()
      return
    }
    carga.cambiar({ ...pagina, items, total: Math.max(0, pagina.total - 1) })
  }

  async function aprobar(anuncio: AnuncioAdmin) {
    setError(null)
    setAviso(null)
    setOcupado(anuncio.id)
    try {
      await aprobarAnuncio(anuncio.id)
      quitar(anuncio.id, 'Anuncio aprobado.')
    } catch (fallo) {
      setError(mensajeDeError(fallo, 'No se pudo aprobar el anuncio. Intenta de nuevo.'))
    } finally {
      setOcupado(null)
    }
  }

  return (
    <div className="space-y-4">
      {aviso && (
        <Aviso tono="exito" role="status">
          {aviso}
        </Aviso>
      )}
      {error && <ErrorMessage message={error} />}
      <EstadoCarga cargando={carga.cargando} error={carga.error} onReintentar={carga.recargar} />

      {pagina && pagina.items.length === 0 && (
        <EmptyState title="No hay anuncios pendientes de revisión." />
      )}

      {pagina && pagina.items.length > 0 && (
        <ul className="space-y-3">
          {pagina.items.map((anuncio) => {
            const titulo = tituloAnuncio(anuncio)
            return (
              <li
                key={anuncio.id}
                className="flex flex-col gap-4 rounded-xl border border-asfalto-200 bg-white p-4 shadow-card sm:flex-row sm:items-center"
              >
                <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-lg bg-white sm:w-36">
                  {anuncio.foto_portada ? (
                    <FotoCompleta src={urlFoto(anuncio.foto_portada)} />
                  ) : (
                    <div
                      aria-hidden="true"
                      className="flex size-full items-center justify-center text-asfalto-300"
                    >
                      <CarIcon className="size-10" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-xl leading-tight font-semibold text-asfalto-900">{titulo}</h3>
                  <p className="numeros-tabulares font-display text-2xl font-bold text-asfalto-900">
                    {formatearPrecio(anuncio.precio)}
                  </p>
                  <p className="text-sm text-asfalto-600">
                    Vendedor: {anuncio.vendedor.nombre} · Publicado el{' '}
                    {formatearFecha(anuncio.creado_en)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    to={`/anuncios/${anuncio.id}`}
                    className={buttonClasses({ variant: 'secondary', size: 'sm' })}
                  >
                    Ver
                  </Link>
                  <Button
                    size="sm"
                    disabled={ocupado === anuncio.id}
                    onClick={() => setAprobando(anuncio)}
                  >
                    Aprobar
                  </Button>
                  <Button
                    variant="danger-outline"
                    size="sm"
                    disabled={ocupado === anuncio.id}
                    onClick={() => setRechazando(anuncio)}
                  >
                    Rechazar
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {pagina && <Paginacion pagina={pagina} onCambiar={setPage} />}

      {aprobando && (
        <ModalAprobar
          titulo={tituloAnuncio(aprobando)}
          onCancelar={() => setAprobando(null)}
          onConfirmar={() => {
            const anuncio = aprobando
            setAprobando(null)
            void aprobar(anuncio)
          }}
        />
      )}

      {rechazando && (
        <DialogoRechazo
          anuncioId={rechazando.id}
          titulo={tituloAnuncio(rechazando)}
          onCancelar={() => setRechazando(null)}
          onRechazado={() => {
            quitar(rechazando.id, 'Anuncio rechazado.')
            setRechazando(null)
          }}
        />
      )}
    </div>
  )
}
