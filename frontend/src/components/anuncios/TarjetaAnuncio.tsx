import { Link } from 'react-router'
import type { AnuncioResumen } from '../../api/types'
import { COMBUSTIBLES, TRANSMISIONES, tituloAnuncio } from '../../lib/anuncios'
import { urlFoto } from '../../lib/fotos'
import { formatearKm, formatearPrecio } from '../../lib/formato'
import { FotoCompleta } from '../ui/FotoCompleta'
import { CarIcon } from '../ui/icons'
import { BotonComparar } from './BotonComparar'
import { BotonFavorito } from './BotonFavorito'
import { Placa } from './Placa'

const etiqueta = (lista: ReadonlyArray<{ value: string; label: string }>, valor: string) =>
  lista.find((opcion) => opcion.value === valor)?.label ?? valor

/** Tarjeta del catálogo: toda ella es un enlace al detalle del anuncio. */
export function TarjetaAnuncio({ anuncio }: { anuncio: AnuncioResumen }) {
  const ficha = [
    formatearKm(anuncio.kilometraje),
    etiqueta(TRANSMISIONES, anuncio.transmision),
    etiqueta(COMBUSTIBLES, anuncio.combustible),
  ].join(' · ')

  return (
    <li className="relative flex flex-col overflow-hidden rounded-2xl bg-white shadow-card transition-shadow duration-200 hover:shadow-lg hover:shadow-asfalto-900/10">
      <Link
        to={`/anuncios/${anuncio.id}`}
        className="group flex flex-1 flex-col focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-selva-700"
      >
        <div className="relative aspect-video overflow-hidden bg-white">
          {anuncio.foto_portada ? (
            <FotoCompleta src={urlFoto(anuncio.foto_portada)} loading="lazy" />
          ) : (
            <div
              aria-hidden="true"
              className="flex size-full items-center justify-center text-asfalto-300"
            >
              <CarIcon className="size-16" />
            </div>
          )}
          <Placa className="absolute top-3 left-3">
            {anuncio.condicion === 'nuevo' ? 'Nuevo' : 'Usado'}
          </Placa>
        </div>
        <div className="flex flex-1 flex-col gap-1 p-4">
          <h3 className="text-xl leading-tight font-semibold text-asfalto-900 group-hover:text-selva-700">
            {tituloAnuncio(anuncio)}
          </h3>
          <p className="numeros-tabulares font-display text-4xl font-bold text-asfalto-900">
            {formatearPrecio(anuncio.precio)}
          </p>
          <p className="mt-1 text-sm text-asfalto-600">{ficha}</p>
          <p className="pr-28 text-sm text-asfalto-500">{anuncio.ubicacion}</p>
        </div>
      </Link>
      <BotonFavorito id={anuncio.id} sobreFoto className="absolute top-3 right-3" />
      <BotonComparar id={anuncio.id} etiqueta className="absolute right-3 bottom-3 flex flex-col-reverse items-end" />
    </li>
  )
}
