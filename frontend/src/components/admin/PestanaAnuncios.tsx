import { useState } from 'react'
import { Link } from 'react-router'
import {
  aprobarAnuncio,
  listarAnunciosAdmin,
  retirarAnuncio,
  type AnuncioAdmin,
} from '../../api/admin'
import type { AnuncioDetalle, EstadoAnuncio, Pagina } from '../../api/types'
import { ETIQUETAS_ESTADO, tituloAnuncio } from '../../lib/anuncios'
import { CONFIRMAR_RETIRAR } from '../../lib/confirmaciones'
import { mensajeDeError } from '../../lib/errores'
import { EstadoBadge } from '../anuncios/EstadoBadge'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { ErrorMessage } from '../ui/ErrorMessage'
import { Select } from '../ui/Select'
import { useConfirmar } from '../ui/useConfirmar'
import { DialogoRechazo } from './DialogoRechazo'
import { ModalAprobar } from './ModalAprobar'
import { formatearFecha, useCarga } from './carga'
import { EstadoCarga, Paginacion } from './utiles'

const TAMANO_PAGINA = 12
const ESTADOS: EstadoAnuncio[] = ['pendiente', 'aprobado', 'rechazado', 'pausado', 'retirado']
const OPCIONES_ESTADO = ESTADOS.map((estado) => ({ value: estado, label: ETIQUETAS_ESTADO[estado] }))

/** Todos los anuncios con filtro de estado y acciones de moderación (CA-12.19, CA-12.20). */
export function PestanaAnuncios() {
  const [estado, setEstado] = useState<EstadoAnuncio | ''>('')
  const [page, setPage] = useState(1)
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<number | null>(null)
  const [rechazando, setRechazando] = useState<AnuncioAdmin | null>(null)
  const [aprobando, setAprobando] = useState<AnuncioAdmin | null>(null)
  const { confirmar, modal: modalConfirmar } = useConfirmar()

  const carga = useCarga<Pagina<AnuncioAdmin>>(
    (signal) => listarAnunciosAdmin({ estado, page, page_size: TAMANO_PAGINA }, signal),
    `anuncios-${estado}-${page}`,
  )
  const pagina = carga.datos

  /** Refleja en la fila el estado que devolvió la API. */
  function actualizarFila(actualizado: AnuncioDetalle) {
    if (!pagina) return
    carga.cambiar({
      ...pagina,
      items: pagina.items.map((fila) =>
        fila.id === actualizado.id
          ? {
              ...fila,
              estado: actualizado.estado,
              motivo_rechazo: actualizado.motivo_rechazo,
              aprobado_en: actualizado.aprobado_en,
              actualizado_en: actualizado.actualizado_en,
            }
          : fila,
      ),
    })
  }

  async function ejecutar(anuncio: AnuncioAdmin, llamada: () => Promise<AnuncioDetalle>, respaldo: string) {
    setError(null)
    setOcupado(anuncio.id)
    try {
      actualizarFila(await llamada())
    } catch (fallo) {
      setError(mensajeDeError(fallo, respaldo))
    } finally {
      setOcupado(null)
    }
  }

  function retirar(anuncio: AnuncioAdmin) {
    confirmar(CONFIRMAR_RETIRAR, () => {
      void ejecutar(anuncio, () => retirarAnuncio(anuncio.id), 'No se pudo retirar el anuncio. Intenta de nuevo.')
    })
  }

  return (
    <div className="space-y-4">
      <div className="w-full sm:w-64">
        <Select
          label="Estado"
          placeholder="Todos"
          options={OPCIONES_ESTADO}
          value={estado}
          onChange={(evento) => {
            setEstado(evento.target.value as EstadoAnuncio | '')
            setPage(1)
          }}
          className="mt-1"
        />
      </div>
      {error && <ErrorMessage message={error} />}
      <EstadoCarga cargando={carga.cargando} error={carga.error} onReintentar={carga.recargar} />

      {pagina && pagina.items.length === 0 && <EmptyState title="No hay anuncios con ese estado." />}

      {pagina && pagina.items.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-asfalto-200 bg-white shadow-card">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="bg-asfalto-50 text-asfalto-600">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Anuncio</th>
                <th scope="col" className="px-4 py-3 font-semibold">Vendedor</th>
                <th scope="col" className="px-4 py-3 font-semibold">Estado</th>
                <th scope="col" className="px-4 py-3 font-semibold">Fecha</th>
                <th scope="col" className="px-4 py-3 font-semibold">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-asfalto-100">
              {pagina.items.map((anuncio) => (
                <tr key={anuncio.id}>
                  <td className="px-4 py-3 font-medium text-asfalto-900">
                    <Link to={`/anuncios/${anuncio.id}`} className="hover:text-selva-700">
                      {tituloAnuncio(anuncio)}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-asfalto-700">{anuncio.vendedor.nombre}</td>
                  <td className="px-4 py-3">
                    <EstadoBadge estado={anuncio.estado} />
                  </td>
                  <td className="px-4 py-3 text-asfalto-700">{formatearFecha(anuncio.creado_en)}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      {anuncio.estado === 'pendiente' && (
                        <>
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
                        </>
                      )}
                      {(anuncio.estado === 'aprobado' || anuncio.estado === 'pausado') && (
                        <Button
                          variant="danger-outline"
                          size="sm"
                          disabled={ocupado === anuncio.id}
                          onClick={() => retirar(anuncio)}
                        >
                          Retirar
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pagina && <Paginacion pagina={pagina} onCambiar={setPage} />}

      {aprobando && (
        <ModalAprobar
          titulo={tituloAnuncio(aprobando)}
          onCancelar={() => setAprobando(null)}
          onConfirmar={() => {
            const anuncio = aprobando
            setAprobando(null)
            void ejecutar(
              anuncio,
              () => aprobarAnuncio(anuncio.id),
              'No se pudo aprobar el anuncio. Intenta de nuevo.',
            )
          }}
        />
      )}

      {modalConfirmar}

      {rechazando && (
        <DialogoRechazo
          anuncioId={rechazando.id}
          titulo={tituloAnuncio(rechazando)}
          onCancelar={() => setRechazando(null)}
          onRechazado={(actualizado) => {
            actualizarFila(actualizado)
            setRechazando(null)
          }}
        />
      )}
    </div>
  )
}
