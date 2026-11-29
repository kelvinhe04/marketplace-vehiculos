import type { ReactNode } from 'react'
import { CheckIcon } from './ui/icons'

const GARANTIAS = [
  'Cada anuncio lo revisa un administrador antes de publicarse.',
  'Hasta 10 fotos por vehículo.',
  'Compara hasta 3 vehículos lado a lado.',
]

/** Estructura de las pantallas de acceso: panel de marca a la izquierda (solo en pantallas anchas) y formulario a la derecha. */
export function AuthLayout({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="mx-auto grid w-full max-w-5xl overflow-hidden rounded-xl border border-asfalto-200 bg-white shadow-card lg:grid-cols-[5fr_6fr]">
      <aside className="relative hidden flex-col justify-between gap-10 bg-asfalto-900 p-10 text-white lg:flex">
        <div aria-hidden="true" className="linea-calzada absolute inset-x-0 top-0 h-[3px]" />
        <p className="font-display text-5xl leading-[0.95] font-bold tracking-normal">
          {titulo}
        </p>
        <ul className="space-y-3 text-sm text-asfalto-200">
          {GARANTIAS.map((texto) => (
            <li key={texto} className="flex items-start gap-3">
              <CheckIcon className="mt-0.5 size-4 shrink-0 text-senal-400" />
              {texto}
            </li>
          ))}
        </ul>
      </aside>
      <div className="p-6 sm:p-10">{children}</div>
    </section>
  )
}
