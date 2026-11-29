import { Link } from 'react-router'
import { buttonClasses } from '../components/ui/buttonStyles'

export function NotFoundPage() {
  return (
    <section className="mx-auto max-w-lg py-12 text-center">
      <p className="text-6xl font-bold tracking-normal text-selva-700" aria-hidden="true">
        404
      </p>
      <h1 className="mt-4 text-4xl font-bold tracking-normal text-asfalto-900">
        Página no encontrada
      </h1>
      <p className="mt-3 text-asfalto-600">
        La dirección que buscas no existe o fue movida.
      </p>
      <Link to="/" className={buttonClasses({ className: 'mt-8' })}>
        Volver al catálogo
      </Link>
    </section>
  )
}
