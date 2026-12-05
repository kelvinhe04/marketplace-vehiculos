import { Link } from 'react-router'
import { TarjetaAnuncio } from '../components/anuncios/TarjetaAnuncio'
import { buttonClasses } from '../components/ui/buttonStyles'
import { EmptyState } from '../components/ui/EmptyState'
import { Spinner } from '../components/ui/Spinner'
import { useFavoritos } from '../lib/useFavoritos'

/** `/favoritos`: los anuncios que el comprador guardó (CA-97.14 y CA-97.15). */
export function FavoritesPage() {
  const { items, cargando } = useFavoritos()

  return (
    <div>
      <h1 className="text-4xl font-bold text-asfalto-900">Mis favoritos</h1>

      <div className="mt-6">
        {cargando && <Spinner />}
        {!cargando && items.length === 0 && (
          <EmptyState
            title="Aún no tienes favoritos."
            description="Pulsa el corazón de un anuncio para guardarlo aquí."
            action={
              <Link to="/" className={buttonClasses({ variant: 'secondary' })}>
                Ver catálogo
              </Link>
            }
          />
        )}
        {!cargando && items.length > 0 && (
          <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((anuncio) => (
              <TarjetaAnuncio key={anuncio.id} anuncio={anuncio} />
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
