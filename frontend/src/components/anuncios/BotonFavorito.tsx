import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { ApiError } from '../../api/client'
import { useAuth } from '../../auth/useAuth'
import { cx } from '../../lib/cx'
import { useFavoritos } from '../../lib/useFavoritos'
import { HeartIcon } from '../ui/icons'

/** Solo el icono, sin fondo: sobre la foto va blanco con sombra; sobre fondo claro, gris oscuro. */
const ESTILO =
  'flex size-9 items-center justify-center rounded-full transition duration-200 ' +
  'hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-selva-700'

const SOBRE_FOTO = 'text-white drop-shadow-[0_1px_3px_rgb(0_0_0/0.6)] hover:text-red-400'
const SOBRE_FONDO = 'text-asfalto-600 hover:text-red-600'

/**
 * Corazón para guardar un anuncio en favoritos (RN-97). Lo ven los visitantes (los lleva a
 * iniciar sesión) y los compradores; el vendedor y el admin no lo ven.
 */
export function BotonFavorito({
  id,
  className,
  sobreFoto = false,
}: {
  id: number
  className?: string
  /** `true` en las tarjetas, donde el corazón va encima de la foto. */
  sobreFoto?: boolean
}) {
  const { usuario, cargando } = useAuth()
  const { ids, alternar } = useFavoritos()
  const location = useLocation()
  const [error, setError] = useState<string | null>(null)

  // El aviso de error se oculta solo a los 4 segundos.
  useEffect(() => {
    if (!error) return
    const temporizador = setTimeout(() => setError(null), 4000)
    return () => clearTimeout(temporizador)
  }, [error])

  if (cargando) return null

  if (!usuario) {
    const from = location.pathname + location.search + location.hash
    return (
      <div className={className}>
        <Link
          to="/login"
          state={{ from }}
          aria-label="Guardar en favoritos"
          title="Inicia sesión para guardar favoritos"
          className={cx(ESTILO, sobreFoto ? SOBRE_FOTO : SOBRE_FONDO)}
        >
          <HeartIcon className="size-6" />
        </Link>
      </div>
    )
  }

  if (usuario.rol !== 'comprador') return null

  const esFavorito = ids.has(id)

  async function pulsar() {
    setError(null)
    try {
      await alternar(id)
    } catch (fallo) {
      setError(fallo instanceof ApiError ? fallo.detail : 'No se pudo actualizar tus favoritos.')
    }
  }

  return (
    // Con `className` (en la tarjeta va `absolute`) el contenedor ya está posicionado.
    <div className={className ?? 'relative'}>
      <button
        type="button"
        aria-pressed={esFavorito}
        aria-label={esFavorito ? 'Quitar de favoritos' : 'Guardar en favoritos'}
        title={esFavorito ? 'Quitar de favoritos' : 'Guardar en favoritos'}
        onClick={() => void pulsar()}
        className={cx(ESTILO, esFavorito ? 'text-red-500' : sobreFoto ? SOBRE_FOTO : SOBRE_FONDO, esFavorito && sobreFoto && 'drop-shadow-[0_1px_3px_rgb(0_0_0/0.45)]')}
      >
        <HeartIcon lleno={esFavorito} className="size-6" />
      </button>
      {error && (
        <p
          role="alert"
          className="absolute top-full right-0 z-10 mt-1.5 w-48 rounded-md bg-white px-2 py-1 text-right text-xs font-medium text-red-700 shadow-md ring-1 ring-red-200"
        >
          {error}
        </p>
      )}
    </div>
  )
}
