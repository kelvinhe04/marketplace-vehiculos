/** Valores permitidos de un anuncio con su etiqueta en la interfaz (`specs/data-model.md`). */
import type {
  AnuncioEntrada,
  Combustible,
  Condicion,
  EstadoAnuncio,
  TipoCarroceria,
  Transmision,
} from '../api/types'

export interface Opcion<T extends string = string> {
  value: T
  label: string
}

export const CONDICIONES: ReadonlyArray<Opcion<Condicion>> = [
  { value: 'nuevo', label: 'Nuevo' },
  { value: 'usado', label: 'Usado' },
]

export const TIPOS_CARROCERIA: ReadonlyArray<Opcion<TipoCarroceria>> = [
  { value: 'sedan', label: 'Sedán' },
  { value: 'suv', label: 'SUV' },
  { value: 'pickup', label: 'Pick-up' },
  { value: 'hatchback', label: 'Hatchback' },
  { value: 'coupe', label: 'Coupé' },
  { value: 'van', label: 'Van' },
  { value: 'otro', label: 'Otro' },
]

export const TRANSMISIONES: ReadonlyArray<Opcion<Transmision>> = [
  { value: 'automatica', label: 'Automática' },
  { value: 'manual', label: 'Manual' },
]

export const COMBUSTIBLES: ReadonlyArray<Opcion<Combustible>> = [
  { value: 'gasolina', label: 'Gasolina' },
  { value: 'diesel', label: 'Diésel' },
  { value: 'hibrido', label: 'Híbrido' },
  { value: 'electrico', label: 'Eléctrico' },
]

export const ETIQUETAS_ESTADO: Record<EstadoAnuncio, string> = {
  pendiente: 'Pendiente',
  aprobado: 'Aprobado',
  rechazado: 'Rechazado',
  pausado: 'Pausado',
  retirado: 'Retirado',
}

/** Título de un anuncio: `<marca> <modelo> <anio>`, por ejemplo "Hyundai Tucson 2019". */
export function tituloAnuncio({ marca, modelo, anio }: Pick<AnuncioEntrada, 'marca' | 'modelo' | 'anio'>) {
  return `${marca} ${modelo} ${anio}`
}

/** Mensaje que muestra «Mis anuncios» después de publicar (viaja en el estado de navegación). */
export const AVISO_PUBLICADO = 'Tu anuncio quedó pendiente de revisión.'
