import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { crearAnuncio, subirFotos } from '../api/anuncios'
import type { AnuncioEntrada } from '../api/types'
import { CampoFotos } from '../components/anuncios/CampoFotos'
import { FormularioAnuncio } from '../components/anuncios/FormularioAnuncio'
import { AVISO_PUBLICADO } from '../lib/anuncios'
import { mensajeDeError } from '../lib/errores'

/** Foto elegida que todavía no se sube: el archivo y su vista previa. */
interface FotoLocal {
  clave: number
  archivo: File
  /** Vacío si el navegador no puede crear vistas previas. */
  vistaPrevia: string
}

function crearVistaPrevia(archivo: File): string {
  return typeof URL.createObjectURL === 'function' ? URL.createObjectURL(archivo) : ''
}

export function PublishPage() {
  const navigate = useNavigate()
  const [fotos, setFotos] = useState<FotoLocal[]>([])
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const siguienteClave = useRef(0)

  // Las vistas previas ocupan memoria hasta que se liberan: al salir de la página se sueltan todas.
  const fotosRef = useRef(fotos)
  useEffect(() => {
    fotosRef.current = fotos
  }, [fotos])
  useEffect(() => {
    return () => {
      for (const foto of fotosRef.current) {
        if (foto.vistaPrevia) URL.revokeObjectURL(foto.vistaPrevia)
      }
    }
  }, [])

  function agregarFotos(archivos: File[]) {
    const nuevas = archivos.map((archivo) => ({
      clave: siguienteClave.current++,
      archivo,
      vistaPrevia: crearVistaPrevia(archivo),
    }))
    setFotos((actuales) => [...actuales, ...nuevas])
  }

  function quitarFoto(clave: number | string) {
    const foto = fotos.find((actual) => actual.clave === clave)
    if (foto?.vistaPrevia) URL.revokeObjectURL(foto.vistaPrevia)
    setFotos((actuales) => actuales.filter((actual) => actual.clave !== clave))
  }

  async function publicar(entrada: AnuncioEntrada) {
    setError(null)
    setEnviando(true)

    let id: number
    try {
      id = (await crearAnuncio(entrada)).id
    } catch (fallo) {
      // Los datos escritos se conservan: solo se muestra el error de la API.
      setError(mensajeDeError(fallo, 'No se pudo publicar el anuncio. Intenta de nuevo.'))
      setEnviando(false)
      return
    }

    if (fotos.length > 0) {
      try {
        await subirFotos(
          id,
          fotos.map((foto) => foto.archivo),
        )
      } catch (fallo) {
        // El anuncio ya existe: se sigue en su edición para reintentar solo las fotos.
        void navigate(`/anuncios/${id}/editar`, {
          replace: true,
          state: {
            error: mensajeDeError(fallo, 'No se pudieron subir las fotos. Intenta de nuevo.'),
          },
        })
        return
      }
    }

    void navigate('/mis-anuncios', { replace: true, state: { aviso: AVISO_PUBLICADO } })
  }

  return (
    <section className="w-full">
      <h1 className="text-4xl font-bold tracking-normal text-asfalto-900">Publicar anuncio</h1>
      <p className="mt-2 max-w-2xl text-asfalto-600">
        Completa los datos de tu vehículo y sube sus fotos. Un administrador revisará el anuncio
        antes de mostrarlo en el catálogo.
      </p>

      <div className="mt-8">
        <FormularioAnuncio
          textoBoton="Publicar anuncio"
          enviando={enviando}
          onSubmit={publicar}
          error={error}
          fotos={
            <CampoFotos
              fotos={fotos.map((foto, indice) => ({
                clave: foto.clave,
                src: foto.vistaPrevia || undefined,
                alt: `Foto ${indice + 1}`,
              }))}
              onAgregar={agregarFotos}
              onQuitar={quitarFoto}
              ocupado={enviando}
              textoOcupado="Publicando anuncio…"
            />
          }
        />
      </div>
    </section>
  )
}
