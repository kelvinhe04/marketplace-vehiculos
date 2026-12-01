import { useState } from 'react'
import { PestanaAnuncios } from '../components/admin/PestanaAnuncios'
import { PestanaPendientes } from '../components/admin/PestanaPendientes'
import { PestanaResumen } from '../components/admin/PestanaResumen'
import { PestanaUsuarios } from '../components/admin/PestanaUsuarios'
import { cx } from '../lib/cx'

const PESTANAS = [
  { id: 'pendientes', etiqueta: 'Pendientes', contenido: PestanaPendientes },
  { id: 'anuncios', etiqueta: 'Anuncios', contenido: PestanaAnuncios },
  { id: 'usuarios', etiqueta: 'Usuarios', contenido: PestanaUsuarios },
  { id: 'resumen', etiqueta: 'Resumen', contenido: PestanaResumen },
] as const

type IdPestana = (typeof PESTANAS)[number]['id']

/** Panel administrativo: moderación de anuncios y gestión de usuarios (#12). */
export function AdminPage() {
  const [activa, setActiva] = useState<IdPestana>('pendientes')
  const { contenido: Contenido } = PESTANAS.find((pestana) => pestana.id === activa) ?? PESTANAS[0]

  return (
    <section>
      <h1 className="text-5xl leading-none font-bold text-asfalto-900">Panel de administración</h1>

      <div
        role="tablist"
        aria-label="Secciones del panel"
        className="mt-8 flex gap-1 overflow-x-auto border-b border-asfalto-200"
      >
        {PESTANAS.map((pestana) => (
          <button
            key={pestana.id}
            type="button"
            role="tab"
            id={`pestana-${pestana.id}`}
            aria-selected={activa === pestana.id}
            aria-controls="panel-admin"
            onClick={() => setActiva(pestana.id)}
            className={cx(
              '-mb-px min-h-11 border-b-4 px-4 text-sm font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-selva-700',
              activa === pestana.id
                ? 'border-senal-400 text-asfalto-900'
                : 'border-transparent text-asfalto-600 hover:text-asfalto-900',
            )}
          >
            {pestana.etiqueta}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id="panel-admin"
        aria-labelledby={`pestana-${activa}`}
        className="mt-6"
      >
        <Contenido />
      </div>
    </section>
  )
}
