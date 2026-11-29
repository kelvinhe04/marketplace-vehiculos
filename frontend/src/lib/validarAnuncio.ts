/** Valores del formulario de anuncio y sus validaciones del lado del cliente (RN-17). */
import type {
  AnuncioDetalle,
  AnuncioEntrada,
  Combustible,
  Condicion,
  TipoCarroceria,
  Transmision,
} from '../api/types'

/** Lo que hay en los campos: números como texto y listas aún sin elegir como `''`. */
export interface ValoresAnuncio {
  marca: string
  modelo: string
  anio: string
  precio: string
  kilometraje: string
  condicion: Condicion | ''
  tipo_carroceria: TipoCarroceria | ''
  transmision: Transmision | ''
  combustible: Combustible | ''
  color: string
  ubicacion: string
  descripcion: string
  caracteristicas: string[]
}

export type CampoAnuncio = Exclude<keyof ValoresAnuncio, 'caracteristicas'>
export type ErroresAnuncio = Partial<Record<CampoAnuncio, string>>

/** Orden de los campos en el formulario: el primero con error recibe el foco. */
export const ORDEN_CAMPOS: readonly CampoAnuncio[] = [
  'marca',
  'modelo',
  'anio',
  'color',
  'tipo_carroceria',
  'transmision',
  'combustible',
  'ubicacion',
  'precio',
  'kilometraje',
  'condicion',
  'descripcion',
]

export const MAX_CARACTERISTICAS = 20
export const MAX_LARGO_CARACTERISTICA = 50
const ANIO_MINIMO = 1980
const PRECIO_MINIMO = 100
const PRECIO_MAXIMO = 1_000_000
const KM_MAXIMO = 1_000_000
const KM_MAXIMO_NUEVO = 500

export const OBLIGATORIO = 'Este campo es obligatorio.'
export const ERROR_KM_NUEVO = 'Un vehículo nuevo debe tener como máximo 500 km.'

export const VALORES_VACIOS: ValoresAnuncio = {
  marca: '',
  modelo: '',
  anio: '',
  precio: '',
  kilometraje: '',
  condicion: '',
  tipo_carroceria: '',
  transmision: '',
  combustible: '',
  color: '',
  ubicacion: '',
  descripcion: '',
  caracteristicas: [],
}

/** Convierte un anuncio de la API en los valores que se muestran al editar. */
export function valoresDesdeAnuncio(anuncio: AnuncioDetalle): ValoresAnuncio {
  return {
    marca: anuncio.marca,
    modelo: anuncio.modelo,
    anio: String(anuncio.anio),
    precio: String(anuncio.precio),
    kilometraje: String(anuncio.kilometraje),
    condicion: anuncio.condicion,
    tipo_carroceria: anuncio.tipo_carroceria,
    transmision: anuncio.transmision,
    combustible: anuncio.combustible,
    color: anuncio.color,
    ubicacion: anuncio.ubicacion,
    descripcion: anuncio.descripcion,
    caracteristicas: [...anuncio.caracteristicas],
  }
}

/** Largo en caracteres (los emojis cuentan como uno, igual que en el backend). */
export function largo(texto: string): number {
  return Array.from(texto).length
}

function esEntero(texto: string): boolean {
  return /^-?\d+$/.test(texto)
}

/** Año máximo permitido: el año actual (UTC) más uno. */
export function anioMaximo(ahora: Date = new Date()): number {
  return ahora.getUTCFullYear() + 1
}

function validarTexto(valor: string, maximo: number, mensajeLargo: string): string | undefined {
  const texto = valor.trim()
  if (!texto) return OBLIGATORIO
  if (largo(texto) > maximo) return mensajeLargo
  return undefined
}

/** Revisa los valores y devuelve un mensaje por cada campo con error (vacío si todo está bien). */
export function validarAnuncio(
  valores: ValoresAnuncio,
  maximoAnio: number = anioMaximo(),
): ErroresAnuncio {
  const errores: ErroresAnuncio = {}
  const poner = (campo: CampoAnuncio, mensaje: string | undefined) => {
    if (mensaje) errores[campo] = mensaje
  }

  poner('marca', validarTexto(valores.marca, 50, 'La marca debe tener como máximo 50 caracteres.'))
  poner('modelo', validarTexto(valores.modelo, 80, 'El modelo debe tener como máximo 80 caracteres.'))

  const anio = valores.anio.trim()
  if (!anio) errores.anio = OBLIGATORIO
  else if (!esEntero(anio) || Number(anio) < ANIO_MINIMO || Number(anio) > maximoAnio) {
    errores.anio = `El año debe estar entre ${ANIO_MINIMO} y ${maximoAnio}.`
  }

  const precio = valores.precio.trim()
  if (!precio) errores.precio = OBLIGATORIO
  else if (!esEntero(precio)) errores.precio = 'El precio debe ser un número entero.'
  else if (Number(precio) < PRECIO_MINIMO || Number(precio) > PRECIO_MAXIMO) {
    errores.precio = 'El precio debe estar entre $100 y $1,000,000.'
  }

  const km = valores.kilometraje.trim()
  if (!km) errores.kilometraje = OBLIGATORIO
  else if (!esEntero(km)) errores.kilometraje = 'El kilometraje debe ser un número entero.'
  else if (Number(km) < 0 || Number(km) > KM_MAXIMO) {
    errores.kilometraje = 'El kilometraje debe estar entre 0 y 1,000,000 km.'
  } else if (valores.condicion === 'nuevo' && Number(km) > KM_MAXIMO_NUEVO) {
    errores.kilometraje = ERROR_KM_NUEVO
  }

  if (!valores.condicion) errores.condicion = OBLIGATORIO
  if (!valores.tipo_carroceria) errores.tipo_carroceria = OBLIGATORIO
  if (!valores.transmision) errores.transmision = OBLIGATORIO
  if (!valores.combustible) errores.combustible = OBLIGATORIO

  poner('color', validarTexto(valores.color, 30, 'El color debe tener como máximo 30 caracteres.'))
  poner(
    'ubicacion',
    validarTexto(valores.ubicacion, 100, 'La ubicación debe tener como máximo 100 caracteres.'),
  )
  poner(
    'descripcion',
    validarTexto(valores.descripcion, 2000, 'La descripción debe tener como máximo 2000 caracteres.'),
  )

  return errores
}

/**
 * Arma el cuerpo de la petición con los textos recortados y los números ya convertidos.
 * Solo se llama con valores que pasaron `validarAnuncio`.
 */
export function entradaDesdeValores(valores: ValoresAnuncio): AnuncioEntrada {
  return {
    marca: valores.marca.trim(),
    modelo: valores.modelo.trim(),
    anio: Number(valores.anio),
    precio: Number(valores.precio),
    kilometraje: Number(valores.kilometraje),
    condicion: valores.condicion as Condicion,
    tipo_carroceria: valores.tipo_carroceria as TipoCarroceria,
    transmision: valores.transmision as Transmision,
    combustible: valores.combustible as Combustible,
    color: valores.color.trim(),
    ubicacion: valores.ubicacion.trim(),
    descripcion: valores.descripcion.trim(),
    caracteristicas: valores.caracteristicas,
  }
}
