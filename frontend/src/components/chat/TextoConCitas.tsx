import { Link } from 'react-router'
import { partirCitas } from '../../lib/chat'

interface TextoConCitasProps {
  texto: string
  /** Se llama al pulsar una cita, antes de navegar. */
  alNavegar?: () => void
}

/** Texto de una respuesta: cada `[#ID]` es un enlace al detalle de ese anuncio. */
export function TextoConCitas({ texto, alNavegar }: TextoConCitasProps) {
  return (
    <>
      {partirCitas(texto).map((trozo, indice) =>
        trozo.tipo === 'cita' ? (
          <Link
            key={indice}
            to={`/anuncios/${trozo.id}`}
            onClick={alNavegar}
            className="rounded font-semibold text-selva-700 hover:text-selva-900 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-selva-700"
          >
            [#{trozo.id}]
          </Link>
        ) : (
          <span key={indice}>{trozo.texto}</span>
        ),
      )}
    </>
  )
}
