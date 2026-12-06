import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import {
  actualizarAnuncio,
  borrarFoto,
  obtenerAnuncio,
  subirFotos,
} from '../api/anuncios'
import { ApiError } from '../api/client'
import type { AnuncioDetalle, AnuncioEntrada } from '../api/types'
import { AccionesAnuncio } from '../components/anuncios/AccionesAnuncio'
import { CampoFotos } from '../components/anuncios/CampoFotos'
import { EstadoBadge } from '../components/anuncios/EstadoBadge'
import { FormularioAnuncio } from '../components/anuncios/FormularioAnuncio'
import { Aviso } from '../components/ui/Aviso'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { ErrorMessage } from '../components/ui/ErrorMessage'
import { Spinner } from '../components/ui/Spinner'
import { useConfirmar } from '../components/ui/useConfirmar'
import { useAuth } from '../auth/useAuth'
import { tituloAnuncio } from '../lib/anuncios'
import { CONFIRMAR_QUITAR_FOTO } from '../lib/confirmaciones'
import { mensajeDeError } from '../lib/errores'
import { urlFoto } from '../lib/fotos'
import { valoresDesdeAnuncio } from '../lib/validarAnuncio'

const CAMBIOS_GUARDADOS = 'Cambios guardados.'
const AVISO_REVISION =
  'Al guardar, el anuncio vuelve a revisión y no se mostrará hasta que el administrador lo apruebe.'

type Carga =
  | { tipo: 'cargando' }
  | { tipo: 'listo'; anuncio: AnuncioDetalle }
  | { tipo: 'no-encontrado' }
  | { tipo: 'error'; mensaje: string }

export function EditListingPage() {
  const { id = '' } = useParams()

  return (
    <section className="w-full">
      <h1 className="text-4xl font-bold tracking-normal text-asfalto-900">Editar anuncio</h1>
      {/* `key` reinicia la carga si se pasa de un anuncio a otro sin salir de la página. */}
      <div className="mt-8">
        <CargaDelAnuncio key={id} id={id} />
      </div>
    </section>
  )
}

/** Pide el anuncio y muestra el estado de la carga: cargando, no encontrado, error o el contenido. */
function CargaDelAnuncio({ id }: { id: string }) {
  const [carga, setCarga] = useState<Carga>({ tipo: 'cargando' })
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    obtenerAnuncio(id, controller.signal)
      .then((anuncio) => {
        if (!controller.signal.aborted) setCarga({ tipo: 'listo', anuncio })
      })
      .catch((fallo: unknown) => {
        if (controller.signal.aborted) return
        if (fallo instanceof ApiError && fallo.status === 404) {
          setCarga({ tipo: 'no-encontrado' })
        } else {
          setCarga({
            tipo: 'error',
            mensaje: mensajeDeError(fallo, 'No se pudo cargar el anuncio. Intenta de nuevo.'),
          })
        }
      })
    return () => controller.abort()
  }, [id, intento])

  function reintentar() {
    setCarga({ tipo: 'cargando' })
    setIntento((actual) => actual + 1)
  }

  switch (carga.tipo) {
    case 'cargando':
      return <Spinner />
    case 'no-encontrado':
      // No existe, o no es público y es de otro vendedor: la API responde igual en los dos casos.
      return <EmptyState title="Anuncio no encontrado" />
    case 'error':
      return <ErrorMessage message={carga.mensaje} onRetry={reintentar} />
    case 'listo':
      return <EdicionDelAnuncio anuncioInicial={carga.anuncio} />
  }
}

interface EdicionState {
  /** Error que dejó la página anterior (por ejemplo, fallaron las fotos al publicar). */
  error?: string
}

/** Decide si el vendedor puede editar el anuncio y, si puede, muestra el formulario. */
function EdicionDelAnuncio({ anuncioInicial }: { anuncioInicial: AnuncioDetalle }) {
  const { usuario } = useAuth()
  const navigate = useNavigate()
  const errorInicial = (useLocation().state as EdicionState | null)?.error
  const [anuncio, setAnuncio] = useState(anuncioInicial)
  const [guardando, setGuardando] = useState(false)
  const [errorGuardar, setErrorGuardar] = useState<string | null>(null)
  const [guardado, setGuardado] = useState(false)
  // Operación de fotos en curso: la subida o el borrado.
  const [fotosOcupadas, setFotosOcupadas] = useState<'subiendo' | 'quitando' | null>(null)
  const [errorFotos, setErrorFotos] = useState<string | null>(null)
  const { confirmar, modal } = useConfirmar()

  if (anuncio.vendedor.id !== usuario?.id) {
    // Solo se llega aquí con un anuncio público de otro vendedor (si no, la API responde 404).
    return <EmptyState title="No tienes permiso para editar este anuncio." />
  }
  if (anuncio.estado === 'retirado') {
    return <EmptyState title="Este anuncio fue retirado y ya no se puede editar." />
  }

  // Al guardar, estos tres estados vuelven a `pendiente` (RN-21).
  const vuelveARevision = ['rechazado', 'aprobado', 'pausado'].includes(anuncio.estado)

  async function guardar(entrada: AnuncioEntrada) {
    setErrorGuardar(null)
    setGuardado(false)
    setGuardando(true)
    try {
      setAnuncio(await actualizarAnuncio(anuncio.id, entrada))
      setGuardado(true)
    } catch (fallo) {
      // Los datos escritos se conservan: solo se muestra el error de la API.
      setErrorGuardar(
        mensajeDeError(fallo, 'No se pudieron guardar los cambios. Intenta de nuevo.'),
      )
    } finally {
      setGuardando(false)
    }
  }

  async function agregarFotos(archivos: File[]) {
    setErrorFotos(null)
    setFotosOcupadas('subiendo')
    try {
      const fotos = await subirFotos(anuncio.id, archivos)
      setAnuncio((actual) => ({ ...actual, fotos }))
    } catch (fallo) {
      setErrorFotos(mensajeDeError(fallo, 'No se pudieron subir las fotos. Intenta de nuevo.'))
    } finally {
      setFotosOcupadas(null)
    }
  }

  function quitarFoto(fotoId: number | string) {
    confirmar(CONFIRMAR_QUITAR_FOTO, () => void borrarFotoConfirmada(fotoId))
  }

  async function borrarFotoConfirmada(fotoId: number | string) {
    setErrorFotos(null)
    setFotosOcupadas('quitando')
    try {
      const fotos = await borrarFoto(anuncio.id, Number(fotoId))
      setAnuncio((actual) => ({ ...actual, fotos }))
    } catch (fallo) {
      setErrorFotos(mensajeDeError(fallo, 'No se pudo quitar la foto. Intenta de nuevo.'))
    } finally {
      setFotosOcupadas(null)
    }
  }

  return (
    <div className="space-y-5">
      <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold text-asfalto-900">{tituloAnuncio(anuncio)}</p>
          <p className="mt-1 flex items-center gap-2 text-sm text-asfalto-600">
            Estado: <EstadoBadge estado={anuncio.estado} />
          </p>
        </div>
        <AccionesAnuncio
          anuncio={anuncio}
          onActualizado={setAnuncio}
          onEliminado={() => void navigate('/mis-anuncios', { replace: true })}
        />
      </Card>

      {errorInicial && <ErrorMessage message={errorInicial} />}

      {vuelveARevision && (
        <Aviso tono="advertencia">
          <p>{AVISO_REVISION}</p>
          {anuncio.estado === 'rechazado' && anuncio.motivo_rechazo && (
            <p className="mt-2">Motivo del rechazo: {anuncio.motivo_rechazo}</p>
          )}
        </Aviso>
      )}

      <FormularioAnuncio
        valoresIniciales={valoresDesdeAnuncio(anuncioInicial)}
        textoBoton="Guardar cambios"
        enviando={guardando}
        onSubmit={guardar}
        onCambio={() => setGuardado(false)}
        error={errorGuardar}
        exito={guardado ? CAMBIOS_GUARDADOS : null}
        fotos={
          <CampoFotos
            fotos={anuncio.fotos.map((foto, indice) => ({
              clave: foto.id,
              src: urlFoto(foto.url),
              alt: `Foto ${indice + 1}`,
            }))}
            onAgregar={agregarFotos}
            onQuitar={quitarFoto}
            ocupado={fotosOcupadas !== null}
            textoOcupado={fotosOcupadas === 'quitando' ? 'Quitando foto…' : 'Subiendo fotos…'}
            error={errorFotos}
          />
        }
      />
      {modal}
    </div>
  )
}
