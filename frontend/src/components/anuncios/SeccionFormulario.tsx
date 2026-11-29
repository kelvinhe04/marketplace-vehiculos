import type { ReactNode } from 'react'
import { cx } from '../../lib/cx'
import { Card } from '../ui/Card'

interface SeccionFormularioProps {
  titulo: string
  descripcion?: string
  className?: string
  children: ReactNode
}

/** Bloque del formulario de anuncio: una tarjeta con su título, su descripción y sus campos. */
export function SeccionFormulario({
  titulo,
  descripcion,
  className,
  children,
}: SeccionFormularioProps) {
  return (
    <Card className={cx('space-y-5', className)}>
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-slate-900">
          {titulo}
        </h2>
        {descripcion && <p className="mt-1 text-sm text-slate-600">{descripcion}</p>}
      </div>
      {children}
    </Card>
  )
}
