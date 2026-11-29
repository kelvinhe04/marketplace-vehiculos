/**
 * Cliente HTTP del frontend. Todas las pantallas hablan con el backend a través
 * de estas funciones; no se usa `fetch` suelto en los componentes.
 */

const DEFAULT_API_URL = 'http://localhost:8000/api'

/** URL base de la API (sin barra final). */
export const API_URL = (
  (import.meta.env.VITE_API_URL as string | undefined) || DEFAULT_API_URL
).replace(/\/+$/, '')

/**
 * URL base del backend, sin el `/api` final. Los archivos subidos (`/uploads/...`) se sirven
 * desde aquí y no desde la API.
 */
export const BACKEND_URL = API_URL.replace(/\/api$/, '')

/** Clave de `localStorage` donde se guarda el token JWT. */
export const TOKEN_KEY = 'marketplace.token'

/** Error de la API: `status` HTTP y `detail` en texto legible. */
export class ApiError extends Error {
  status: number
  detail: string

  constructor(status: number, detail: string) {
    super(detail)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
  }
}

type QueryValue = string | number | boolean | null | undefined

export interface RequestOptions {
  /** Parámetros de la URL (`?clave=valor`); se omiten los vacíos. */
  params?: Record<string, QueryValue>
  signal?: AbortSignal
  /** No envía el token guardado (login y registro son peticiones anónimas). */
  anonymous?: boolean
}

type UnauthorizedListener = (token: string) => void

const unauthorizedListeners = new Set<UnauthorizedListener>()

/**
 * Avisa cuando una petición que **llevaba token** recibe 401 (sesión vencida o
 * inválida). El oyente recibe el token que se envió, para distinguirlo de una
 * sesión más nueva. Devuelve la función que cancela la suscripción.
 */
export function onUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener)
  return () => {
    unauthorizedListeners.delete(listener)
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

function buildUrl(path: string, params?: RequestOptions['params']): string {
  const url = `${API_URL}${path.startsWith('/') ? path : `/${path}`}`
  if (!params) return url
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      query.append(key, String(value))
    }
  }
  const queryString = query.toString()
  return queryString ? `${url}?${queryString}` : url
}

/**
 * FastAPI responde `{"detail": "mensaje"}`, o `{"detail": [{"msg": "..."}]}` en
 * errores de validación (en ese caso se usa el `msg` del primero).
 */
function extractDetail(body: unknown, fallback: string): string {
  if (body && typeof body === 'object' && 'detail' in body) {
    const { detail } = body as { detail: unknown }
    if (typeof detail === 'string' && detail) return detail
    if (Array.isArray(detail) && detail.length > 0) {
      const first: unknown = detail[0]
      if (typeof first === 'string') return first
      if (first && typeof first === 'object' && 'msg' in first) {
        const { msg } = first as { msg: unknown }
        if (typeof msg === 'string' && msg) return msg
      }
    }
  }
  return fallback
}

async function request<T>(
  method: Method,
  path: string,
  body?: unknown,
  options: RequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  const token = options.anonymous ? null : localStorage.getItem(TOKEN_KEY)
  if (token) headers.Authorization = `Bearer ${token}`

  let payload: BodyInit | undefined
  if (body instanceof FormData) {
    // El navegador agrega el Content-Type con el boundary correcto.
    payload = body
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  let response: Response
  try {
    response = await fetch(buildUrl(path, options.params), {
      method,
      headers,
      body: payload,
      signal: options.signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError(0, 'No se pudo conectar con el servidor. Intenta de nuevo.')
  }

  if (!response.ok) {
    if (response.status === 401 && token) {
      for (const listener of [...unauthorizedListeners]) listener(token)
    }
    let parsed: unknown
    try {
      parsed = await response.json()
    } catch {
      parsed = undefined
    }
    throw new ApiError(
      response.status,
      extractDetail(parsed, `Error ${response.status} del servidor.`),
    )
  }

  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export function get<T>(path: string, options?: RequestOptions): Promise<T> {
  return request<T>('GET', path, undefined, options)
}

export function post<T>(
  path: string,
  body?: unknown,
  options?: RequestOptions,
): Promise<T> {
  return request<T>('POST', path, body, options)
}

export function put<T>(
  path: string,
  body?: unknown,
  options?: RequestOptions,
): Promise<T> {
  return request<T>('PUT', path, body, options)
}

export function patch<T>(
  path: string,
  body?: unknown,
  options?: RequestOptions,
): Promise<T> {
  return request<T>('PATCH', path, body, options)
}

export function del<T = void>(path: string, options?: RequestOptions): Promise<T> {
  return request<T>('DELETE', path, undefined, options)
}

/** Sube archivos con `multipart/form-data` (por ejemplo, las fotos de un anuncio). */
export function upload<T>(
  path: string,
  formData: FormData,
  options?: RequestOptions,
): Promise<T> {
  return request<T>('POST', path, formData, options)
}
