import { obtenerResumen } from '../../api/admin'
import type { EstadoAnuncio, Rol } from '../../api/types'
import { ETIQUETAS_ESTADO } from '../../lib/anuncios'
import { Card } from '../ui/Card'
import { useCarga } from './carga'
import { EstadoCarga } from './utiles'

const ROLES: Array<[Rol, string]> = [
  ['comprador', 'Compradores'],
  ['vendedor', 'Vendedores'],
  ['admin', 'Administradores'],
]
const ESTADOS: EstadoAnuncio[] = ['pendiente', 'aprobado', 'rechazado', 'pausado', 'retirado']

function Cifra({ etiqueta, valor }: { etiqueta: string; valor: number }) {
  return (
    <div className="flex items-baseline justify-between border-t border-asfalto-100 py-2 first:border-t-0">
      <dt className="text-asfalto-600">{etiqueta}</dt>
      <dd className="numeros-tabulares font-display text-2xl font-bold text-asfalto-900">{valor}</dd>
    </div>
  )
}

/** Totales de usuarios y anuncios (CA-12.22). */
export function PestanaResumen() {
  const carga = useCarga((signal) => obtenerResumen(signal), 'resumen')
  const resumen = carga.datos

  return (
    <div className="space-y-4">
      <EstadoCarga cargando={carga.cargando} error={carga.error} onReintentar={carga.recargar} />
      {resumen && (
        <div className="grid gap-5 md:grid-cols-2">
          <Card aria-labelledby="resumen-usuarios" role="region">
            <h2 id="resumen-usuarios" className="text-xl font-semibold text-asfalto-900">
              Usuarios
            </h2>
            <p className="numeros-tabulares font-display text-5xl font-bold text-asfalto-900">
              {resumen.usuarios.total}
            </p>
            <dl className="mt-3">
              {ROLES.map(([rol, etiqueta]) => (
                <Cifra key={rol} etiqueta={etiqueta} valor={resumen.usuarios.por_rol[rol]} />
              ))}
            </dl>
          </Card>
          <Card aria-labelledby="resumen-anuncios" role="region">
            <h2 id="resumen-anuncios" className="text-xl font-semibold text-asfalto-900">
              Anuncios
            </h2>
            <p className="numeros-tabulares font-display text-5xl font-bold text-asfalto-900">
              {resumen.anuncios.total}
            </p>
            <dl className="mt-3">
              {ESTADOS.map((estado) => (
                <Cifra
                  key={estado}
                  etiqueta={ETIQUETAS_ESTADO[estado]}
                  valor={resumen.anuncios.por_estado[estado]}
                />
              ))}
            </dl>
          </Card>
        </div>
      )}
    </div>
  )
}
