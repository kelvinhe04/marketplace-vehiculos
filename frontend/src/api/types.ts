/** Tipos de las respuestas de la API (ver `specs/api.md`). */

export type Rol = 'comprador' | 'vendedor' | 'admin'

export interface Usuario {
  id: number
  nombre: string
  email: string
  telefono: string | null
  rol: Rol
  activo: boolean
  creado_en: string
}

export interface AuthRespuesta {
  access_token: string
  token_type: 'bearer'
  usuario: Usuario
}

export type Condicion = 'nuevo' | 'usado'
export type TipoCarroceria = 'sedan' | 'suv' | 'pickup' | 'hatchback' | 'coupe' | 'van' | 'otro'
export type Transmision = 'automatica' | 'manual'
export type Combustible = 'gasolina' | 'diesel' | 'hibrido' | 'electrico'
export type EstadoAnuncio = 'pendiente' | 'aprobado' | 'rechazado' | 'pausado' | 'retirado'

export interface Foto {
  id: number
  /** Absoluta (Cloudinary) o que empieza con `/uploads/` (hay que anteponerle la URL del backend). */
  url: string
  /** 0 es la portada. */
  orden: number
}

/** Cuerpo de `POST /anuncios` y `PUT /anuncios/{id}`. */
export interface AnuncioEntrada {
  marca: string
  modelo: string
  anio: number
  precio: number
  kilometraje: number
  condicion: Condicion
  tipo_carroceria: TipoCarroceria
  transmision: Transmision
  combustible: Combustible
  color: string
  ubicacion: string
  descripcion: string
  caracteristicas: string[]
}

export interface AnuncioDetalle extends AnuncioEntrada {
  id: number
  vendedor: { id: number; nombre: string; telefono: string; email: string }
  estado: EstadoAnuncio
  motivo_rechazo: string | null
  /** Ordenadas por `orden`. */
  fotos: Foto[]
  creado_en: string
  actualizado_en: string
  aprobado_en: string | null
}

/** Tarjeta de un anuncio en el catálogo (`AnuncioResumen` de `specs/api.md`). */
export interface AnuncioResumen {
  id: number
  marca: string
  modelo: string
  anio: number
  precio: number
  kilometraje: number
  condicion: Condicion
  tipo_carroceria: TipoCarroceria
  transmision: Transmision
  combustible: Combustible
  ubicacion: string
  foto_portada: string | null
}

/** `AnuncioGestion` de `specs/api.md`: una fila de "Mis anuncios". */
export interface AnuncioGestion extends AnuncioResumen {
  estado: EstadoAnuncio
  motivo_rechazo: string | null
  creado_en: string
  actualizado_en: string
  aprobado_en: string | null
}

/** `PerfilVendedor` de `specs/api.md`. */
export interface PerfilVendedor {
  id: number
  nombre: string
  telefono: string
  email: string
  creado_en: string
  anuncios: AnuncioResumen[]
}

/** Un mensaje del `historial` que se envía a `POST /api/chat`. */
export interface MensajeHistorial {
  rol: 'usuario' | 'asistente'
  texto: string
}

/** Respuesta de `POST /api/chat` (`specs/api.md`, #16). */
export interface RespuestaChat {
  respuesta: string
  vehiculos: AnuncioResumen[]
  bloqueado: boolean
}

/** Anuncio en el comparador (`AnuncioComparado`): el resumen más color y características. */
export interface AnuncioComparado extends AnuncioResumen {
  color: string
  caracteristicas: string[]
}

export interface Pagina<T> {
  items: T[]
  total: number
  page: number
  page_size: number
  pages: number
}

/** Valores para llenar los filtros del catálogo (`GET /api/anuncios/opciones`). */
export interface OpcionesFiltro {
  marcas: string[]
  tipos_carroceria: TipoCarroceria[]
  transmisiones: Transmision[]
  combustibles: Combustible[]
  condiciones: Condicion[]
  ordenes: string[]
}
