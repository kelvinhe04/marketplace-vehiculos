import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ApiError } from '../api/client'
import type { PerfilVendedor } from '../api/types'
import { obtenerPerfilVendedor } from '../api/vendedores'
import { TarjetaAnuncio } from '../components/anuncios/TarjetaAnuncio'
import { buttonClasses } from '../components/ui/buttonStyles'
import { EmptyState } from '../components/ui/EmptyState'
import { ErrorMessage } from '../components/ui/ErrorMessage'
import { Spinner } from '../components/ui/Spinner'
import { mensajeDeError } from '../lib/errores'
import { formatearMesAnio } from '../lib/formato'

type Carga =
  | { tipo: 'cargando' }
  | { tipo: 'listo'; perfil: PerfilVendedor }
  | { tipo: 'no-encontrado' }
  | { tipo: 'error'; mensaje: string }

export function SellerProfilePage() {
  const { id = '' } = useParams()
  // `key` reinicia la carga si se pasa de un vendedor a otro sin salir de la página.
  return <CargaDelPerfil key={id} id={id} />
}

function CargaDelPerfil({ id }: { id: string }) {
  const [carga, setCarga] = useState<Carga>({ tipo: 'cargando' })
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    obtenerPerfilVendedor(id, controller.signal)
      .then((perfil) => {
        if (!controller.signal.aborted) setCarga({ tipo: 'listo', perfil })
      })
      .catch((fallo: unknown) => {
        if (controller.signal.aborted) return
        if (fallo instanceof ApiError && fallo.status === 404) {
          setCarga({ tipo: 'no-encontrado' })
        } else {
          setCarga({
            tipo: 'error',
            mensaje: mensajeDeError(fallo, 'No se pudo cargar el perfil. Intenta de nuevo.'),
          })
        }
      })
    return () => controller.abort()
  }, [id, intento])

  switch (carga.tipo) {
    case 'cargando':
      return <Spinner />
    case 'no-encontrado':
      return (
        <EmptyState
          title="Vendedor no encontrado"
          description="Puede que la cuenta ya no esté activa."
          action={
            <Link to="/" className={buttonClasses({ variant: 'secondary' })}>
              Volver al catálogo
            </Link>
          }
        />
      )
    case 'error':
      return (
        <ErrorMessage
          message={carga.mensaje}
          onRetry={() => {
            setCarga({ tipo: 'cargando' })
            setIntento((n) => n + 1)
          }}
        />
      )
    case 'listo':
      return <Perfil perfil={carga.perfil} />
  }
}

function Perfil({ perfil }: { perfil: PerfilVendedor }) {
  return (
    <div>
      <header className="rounded-xl border border-asfalto-200 bg-white p-6 shadow-card">
        <h1 className="text-4xl leading-none font-bold text-asfalto-900 sm:text-5xl">
          {perfil.nombre}
        </h1>
        <p className="mt-2 text-sm font-medium text-asfalto-500">
          Miembro desde {formatearMesAnio(perfil.creado_en)}
        </p>
        <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-asfalto-700">
          <li>
            <a
              href={`tel:${perfil.telefono}`}
              className="font-medium text-selva-700 hover:underline"
            >
              {perfil.telefono}
            </a>
          </li>
          <li>
            <a
              href={`mailto:${perfil.email}`}
              className="font-medium text-selva-700 hover:underline"
            >
              {perfil.email}
            </a>
          </li>
        </ul>
      </header>

      <h2 className="mt-10 text-3xl font-bold text-asfalto-900">Anuncios publicados</h2>
      {perfil.anuncios.length === 0 ? (
        <EmptyState
          className="mt-4"
          title="Este vendedor no tiene anuncios publicados."
        />
      ) : (
        <ul className="mt-4 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {perfil.anuncios.map((anuncio) => (
            <TarjetaAnuncio key={anuncio.id} anuncio={anuncio} />
          ))}
        </ul>
      )}
    </div>
  )
}
