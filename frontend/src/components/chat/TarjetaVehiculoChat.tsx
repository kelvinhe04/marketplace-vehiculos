import { Link } from 'react-router'
import type { AnuncioResumen } from '../../api/types'
import { tituloAnuncio } from '../../lib/anuncios'
import { urlFoto } from '../../lib/fotos'
import { formatearKm, formatearPrecio } from '../../lib/formato'
import { CarIcon } from '../ui/icons'

interface TarjetaVehiculoChatProps {
  anuncio: AnuncioResumen
  /** Se llama al pulsar la tarjeta, antes de navegar. */
  alNavegar?: () => void
}

/** Vehículo citado por el asistente: portada, título, precio y kilometraje, enlazado al detalle. */
export function TarjetaVehiculoChat({ anuncio, alNavegar }: TarjetaVehiculoChatProps) {
  return (
    <li className="overflow-hidden rounded-xl bg-white shadow-card transition-shadow hover:shadow-md hover:shadow-asfalto-900/10">
      <Link
        to={`/anuncios/${anuncio.id}`}
        onClick={alNavegar}
        className="group flex items-center gap-3 p-2 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-selva-700"
      >
        <div className="relative flex aspect-[3/2] w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white">
          {anuncio.foto_portada ? (
            <img
              src={urlFoto(anuncio.foto_portada)}
              alt=""
              loading="lazy"
              className="absolute inset-0 size-full object-cover"
            />
          ) : (
            <span role="img" aria-label="Sin foto" className="text-asfalto-300">
              <CarIcon className="size-10" />
            </span>
          )}
        </div>
        <div className="min-w-0">
          <h4 className="truncate text-sm leading-tight font-semibold text-asfalto-900 group-hover:text-selva-700">
            {tituloAnuncio(anuncio)}
          </h4>
          <p className="numeros-tabulares font-display text-2xl leading-tight font-bold text-asfalto-900">
            {formatearPrecio(anuncio.precio)}
          </p>
          <p className="text-xs text-asfalto-600">{formatearKm(anuncio.kilometraje)}</p>
        </div>
      </Link>
    </li>
  )
}
