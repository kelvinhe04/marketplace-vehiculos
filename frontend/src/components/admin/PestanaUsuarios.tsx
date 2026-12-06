import { useState } from 'react'
import { cambiarActivo, listarUsuarios } from '../../api/admin'
import type { Pagina, Rol, Usuario } from '../../api/types'
import { useAuth } from '../../auth/useAuth'
import { mensajeDeError } from '../../lib/errores'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { ErrorMessage } from '../ui/ErrorMessage'
import { useConfirmar } from '../ui/useConfirmar'
import { useCarga } from './carga'
import { EstadoCarga, Paginacion } from './utiles'

const TAMANO_PAGINA = 12
const ETIQUETAS_ROL: Record<Rol, string> = {
  comprador: 'Comprador',
  vendedor: 'Vendedor',
  admin: 'Administrador',
}

/** Usuarios con su estado y el botón para activarlos o desactivarlos (CA-12.21). */
export function PestanaUsuarios() {
  const { usuario: yo } = useAuth()
  const [page, setPage] = useState(1)
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<number | null>(null)
  const { confirmar, modal: modalConfirmar } = useConfirmar()

  const carga = useCarga<Pagina<Usuario>>(
    (signal) => listarUsuarios({ page, page_size: TAMANO_PAGINA }, signal),
    `usuarios-${page}`,
  )
  const pagina = carga.datos

  function pedirCambio(objetivo: Usuario) {
    if (objetivo.activo) {
      confirmar(
        {
          titulo: `¿Desactivar a ${objetivo.nombre}?`,
          descripcion: 'No podrá iniciar sesión y sus anuncios dejarán de ser públicos.',
          textoConfirmar: 'Sí, desactivar',
          icono: 'cerrar',
          peligro: true,
        },
        () => void cambiar(objetivo),
      )
    } else {
      void cambiar(objetivo)
    }
  }

  async function cambiar(objetivo: Usuario) {
    const activar = !objetivo.activo
    setError(null)
    setOcupado(objetivo.id)
    try {
      const actualizado = await cambiarActivo(objetivo.id, activar)
      if (pagina) {
        carga.cambiar({
          ...pagina,
          items: pagina.items.map((fila) => (fila.id === actualizado.id ? actualizado : fila)),
        })
      }
    } catch (fallo) {
      setError(
        mensajeDeError(fallo, 'No se pudo cambiar el estado del usuario. Intenta de nuevo.'),
      )
    } finally {
      setOcupado(null)
    }
  }

  return (
    <div className="space-y-4">
      {error && <ErrorMessage message={error} />}
      <EstadoCarga cargando={carga.cargando} error={carga.error} onReintentar={carga.recargar} />

      {pagina && pagina.items.length === 0 && <EmptyState title="No hay usuarios." />}

      {pagina && pagina.items.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-asfalto-200 bg-white shadow-card">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="bg-asfalto-50 text-asfalto-600">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Nombre</th>
                <th scope="col" className="px-4 py-3 font-semibold">Email</th>
                <th scope="col" className="px-4 py-3 font-semibold">Rol</th>
                <th scope="col" className="px-4 py-3 font-semibold">Estado</th>
                <th scope="col" className="px-4 py-3 font-semibold">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-asfalto-100">
              {pagina.items.map((fila) => (
                <tr key={fila.id}>
                  <td className="px-4 py-3 font-medium text-asfalto-900">{fila.nombre}</td>
                  <td className="px-4 py-3 text-asfalto-700">{fila.email}</td>
                  <td className="px-4 py-3 text-asfalto-700">{ETIQUETAS_ROL[fila.rol]}</td>
                  <td className="px-4 py-3 font-medium text-asfalto-800">
                    {fila.activo ? 'Activo' : 'Inactivo'}
                  </td>
                  <td className="px-4 py-3">
                    {fila.id !== yo?.id && (
                      <Button
                        variant={fila.activo ? 'danger-outline' : 'secondary'}
                        size="sm"
                        disabled={ocupado === fila.id}
                        onClick={() => pedirCambio(fila)}
                      >
                        {fila.activo ? 'Desactivar' : 'Activar'}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pagina && <Paginacion pagina={pagina} onCambiar={setPage} />}

      {modalConfirmar}
    </div>
  )
}
