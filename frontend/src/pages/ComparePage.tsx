import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { ApiError } from '../api/client'
import { compararAnuncios } from '../api/comparador'
import type { AnuncioComparado } from '../api/types'
import { Button } from '../components/ui/Button'
import { buttonClasses } from '../components/ui/buttonStyles'
import { EmptyState } from '../components/ui/EmptyState'
import { ErrorMessage } from '../components/ui/ErrorMessage'
import { CarIcon } from '../components/ui/icons'
import { Spinner } from '../components/ui/Spinner'
import { COMBUSTIBLES, TIPOS_CARROCERIA, TRANSMISIONES, tituloAnuncio } from '../lib/anuncios'
import { MAX_COMPARAR, useComparador } from '../lib/comparador'
import { mensajeDeError } from '../lib/errores'
import { urlFoto } from '../lib/fotos'
import { formatearKm, formatearPrecio } from '../lib/formato'

const MENSAJE_POCOS = 'Elige al menos 2 vehículos para comparar.'
const MENSAJE_NO_DISPONIBLE = 'Alguno de los vehículos seleccionados ya no está disponible.'
const ERROR_COMPARADOR = 'No se pudo cargar la comparación. Intenta de nuevo.'

const etiqueta = (lista: ReadonlyArray<{ value: string; label: string }>, valor: string) =>
  lista.find((opcion) => opcion.value === valor)?.label ?? valor

/** IDs enteros positivos de `?ids=1,2,3`; lo que no es un número se descarta. */
function idsDeUrl(texto: string): number[] {
  const ids = texto
    .split(',')
    .map((parte) => parte.trim())
    .filter((parte) => /^\d+$/.test(parte))
    .map(Number)
  return [...new Set(ids)]
}

type Resultado =
  | { clave: string; tipo: 'listo'; anuncios: AnuncioComparado[] }
  | { clave: string; tipo: 'no-disponible' }
  | { clave: string; tipo: 'error'; mensaje: string }

export function ComparePage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const { ids: seleccion, quitar, vaciar } = useComparador()
  const [resultado, setResultado] = useState<Resultado | null>(null)
  const [intento, setIntento] = useState(0)

  // Sin `ids` en la URL se usa la selección guardada (CA-10.12).
  const textoUrl = searchParams.get('ids')
  const ids = textoUrl === null ? seleccion : idsDeUrl(textoUrl)
  const listaIds = ids.join(',')
  const puedeComparar = ids.length >= 2
  const clave = `${listaIds}#${intento}`

  useEffect(() => {
    if (!listaIds || listaIds.split(',').length < 2) return
    const controller = new AbortController()
    compararAnuncios(listaIds.split(',').map(Number), controller.signal)
      .then((anuncios) => {
        if (!controller.signal.aborted) setResultado({ clave, tipo: 'listo', anuncios })
      })
      .catch((fallo: unknown) => {
        if (controller.signal.aborted) return
        if (fallo instanceof ApiError && fallo.status === 404) {
          setResultado({ clave, tipo: 'no-disponible' })
        } else {
          setResultado({ clave, tipo: 'error', mensaje: mensajeDeError(fallo, ERROR_COMPARADOR) })
        }
      })
    return () => controller.abort()
  }, [listaIds, clave])

  function quitarDeLaComparacion(id: number) {
    quitar(id)
    const restantes = ids.filter((otro) => otro !== id)
    setSearchParams(restantes.length > 0 ? { ids: restantes.join(',') } : {}, { replace: true })
  }

  function vaciarSeleccion() {
    vaciar()
    navigate('/comparar', { replace: true })
  }

  const actual = resultado?.clave === clave ? resultado : null

  let contenido
  if (!puedeComparar) {
    contenido = (
      <EmptyState
        title={MENSAJE_POCOS}
        action={
          <Link to="/" className={buttonClasses({ variant: 'secondary' })}>
            Ir al catálogo
          </Link>
        }
      />
    )
  } else if (!actual) {
    contenido = <Spinner />
  } else if (actual.tipo === 'no-disponible') {
    contenido = (
      <EmptyState
        title={MENSAJE_NO_DISPONIBLE}
        action={<Button onClick={vaciarSeleccion}>Vaciar selección</Button>}
      />
    )
  } else if (actual.tipo === 'error') {
    contenido = (
      <ErrorMessage
        message={actual.mensaje}
        onRetry={() => {
          setResultado(null)
          setIntento((n) => n + 1)
        }}
      />
    )
  } else {
    contenido = <Tabla anuncios={actual.anuncios} onQuitar={quitarDeLaComparacion} />
  }

  return (
    <div>
      <header className="max-w-2xl">
        <h1 className="text-5xl leading-none font-bold text-asfalto-900 sm:text-6xl">
          Comparar vehículos
        </h1>
        <p className="mt-3 text-lg text-asfalto-600">
          Compara de 2 a {MAX_COMPARAR} vehículos lado a lado.
        </p>
      </header>
      <div className="mt-8">{contenido}</div>
    </div>
  )
}

function Tabla({
  anuncios,
  onQuitar,
}: {
  anuncios: AnuncioComparado[]
  onQuitar: (id: number) => void
}) {
  const filas: Array<[string, (a: AnuncioComparado) => React.ReactNode]> = [
    [
      'Precio',
      (a) => (
        <span className="numeros-tabulares font-display text-3xl font-bold text-asfalto-900">
          {formatearPrecio(a.precio)}
        </span>
      ),
    ],
    ['Año', (a) => String(a.anio)],
    ['Kilometraje', (a) => formatearKm(a.kilometraje)],
    ['Condición', (a) => (a.condicion === 'nuevo' ? 'Nuevo' : 'Usado')],
    ['Tipo de carrocería', (a) => etiqueta(TIPOS_CARROCERIA, a.tipo_carroceria)],
    ['Transmisión', (a) => etiqueta(TRANSMISIONES, a.transmision)],
    ['Combustible', (a) => etiqueta(COMBUSTIBLES, a.combustible)],
    ['Color', (a) => a.color],
    ['Ubicación', (a) => a.ubicacion],
    [
      'Características',
      (a) =>
        a.caracteristicas.length === 0 ? (
          '—'
        ) : (
          <ul className="space-y-1">
            {a.caracteristicas.map((texto) => (
              <li key={texto}>{texto}</li>
            ))}
          </ul>
        ),
    ],
  ]

  return (
    <div className="overflow-x-auto rounded-xl border border-asfalto-200 bg-white shadow-card">
      <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
        <caption className="sr-only">Comparación de vehículos</caption>
        <thead>
          <tr className="border-b border-asfalto-200 align-top">
            <td className="w-36 p-4" />
            {anuncios.map((anuncio) => (
              <th key={anuncio.id} scope="col" className="p-4 font-normal">
                <div className="aspect-[4/3] overflow-hidden rounded-lg bg-white">
                  {anuncio.foto_portada ? (
                    <img
                      src={urlFoto(anuncio.foto_portada)}
                      alt=""
                      className="size-full object-contain"
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className="flex size-full items-center justify-center text-asfalto-300"
                    >
                      <CarIcon className="size-12" />
                    </div>
                  )}
                </div>
                <Link
                  to={`/anuncios/${anuncio.id}`}
                  className="mt-3 block rounded font-display text-xl leading-tight font-semibold text-selva-700 hover:text-selva-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-selva-700"
                >
                  {tituloAnuncio(anuncio)}
                </Link>
                <Button
                  variant="danger-outline"
                  size="sm"
                  className="mt-2"
                  aria-label={`Quitar ${tituloAnuncio(anuncio)}`}
                  onClick={() => onQuitar(anuncio.id)}
                >
                  Quitar
                </Button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-asfalto-200">
          {filas.map(([nombre, valor]) => (
            <tr key={nombre} className="align-top">
              <th scope="row" className="p-4 font-semibold text-asfalto-600">
                {nombre}
              </th>
              {anuncios.map((anuncio) => (
                <td key={anuncio.id} className="p-4 text-asfalto-900">
                  {valor(anuncio)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
