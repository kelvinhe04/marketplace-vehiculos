import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  API_URL,
  ApiError,
  TOKEN_KEY,
  del,
  get,
  onUnauthorized,
  patch,
  post,
  put,
  upload,
} from './client'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const fetchMock = vi.fn<typeof fetch>()

function lastCall() {
  const [url, init] = fetchMock.mock.calls.at(-1)!
  return { url: String(url), init: init!, headers: init!.headers as Record<string, string> }
}

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('cliente HTTP', () => {
  it('hace GET a la URL base y devuelve el JSON', async () => {
    fetchMock.mockResolvedValue(jsonResponse([{ id: 1 }]))

    const data = await get<{ id: number }[]>('/anuncios')

    expect(data).toEqual([{ id: 1 }])
    const { url, init, headers } = lastCall()
    expect(url).toBe(`${API_URL}/anuncios`)
    expect(init.method).toBe('GET')
    expect(headers.Authorization).toBeUndefined()
  })

  it('agrega los parámetros de la URL y omite los vacíos', async () => {
    fetchMock.mockResolvedValue(jsonResponse([]))

    await get('/anuncios', { params: { marca: 'Toyota', anio: 2020, q: '', precio: undefined } })

    expect(lastCall().url).toBe(`${API_URL}/anuncios?marca=Toyota&anio=2020`)
  })

  it('guarda el token en la clave marketplace.token', () => {
    expect(TOKEN_KEY).toBe('marketplace.token')
  })

  it('envía el token del localStorage en el encabezado Authorization', async () => {
    localStorage.setItem(TOKEN_KEY, 'abc123')
    fetchMock.mockResolvedValue(jsonResponse({ ok: true }))

    await get('/auth/me')

    expect(lastCall().headers.Authorization).toBe('Bearer abc123')
  })

  it('no envía el token en las peticiones anónimas', async () => {
    localStorage.setItem(TOKEN_KEY, 'abc123')
    fetchMock.mockResolvedValue(jsonResponse({ ok: true }))

    await post('/auth/login', {}, { anonymous: true })

    expect(lastCall().headers.Authorization).toBeUndefined()
  })

  it('envía el cuerpo como JSON en POST, PUT y PATCH', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse({ ok: true })))

    await post('/anuncios', { titulo: 'Auto' })
    expect(lastCall().init.method).toBe('POST')
    expect(lastCall().init.body).toBe('{"titulo":"Auto"}')
    expect(lastCall().headers['Content-Type']).toBe('application/json')

    await put('/anuncios/1', { titulo: 'Otro' })
    expect(lastCall().init.method).toBe('PUT')

    await patch('/anuncios/1', { precio: 100 })
    expect(lastCall().init.method).toBe('PATCH')
    expect(lastCall().init.body).toBe('{"precio":100}')
  })

  it('sube archivos con FormData sin fijar el Content-Type', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ id: 5 }, 201))
    const form = new FormData()
    form.append('archivo', new File(['x'], 'foto.png', { type: 'image/png' }))

    await upload('/anuncios/1/fotos', form)

    const { init, headers } = lastCall()
    expect(init.method).toBe('POST')
    expect(init.body).toBe(form)
    expect(headers['Content-Type']).toBeUndefined()
  })

  it('devuelve undefined en las respuestas 204', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))

    await expect(del('/anuncios/1')).resolves.toBeUndefined()
    expect(lastCall().init.method).toBe('DELETE')
  })

  it('lanza ApiError con el detail de texto del backend', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ detail: 'Credenciales inválidas' }, 401))

    const error = await post('/auth/login', {}).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 401, detail: 'Credenciales inválidas' })
    expect((error as ApiError).message).toBe('Credenciales inválidas')
  })

  it('usa el msg del primer error cuando detail es una lista de validación', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          detail: [
            { loc: ['body', 'email'], msg: 'Correo no válido', type: 'value_error' },
            { loc: ['body', 'password'], msg: 'Contraseña muy corta', type: 'value_error' },
          ],
        },
        422,
      ),
    )

    const error = await post('/auth/registro', {}).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 422, detail: 'Correo no válido' })
  })

  it('usa un mensaje genérico si el error no trae JSON', async () => {
    fetchMock.mockResolvedValue(new Response('<html>Bad gateway</html>', { status: 502 }))

    const error = await get('/anuncios').catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 502, detail: 'Error 502 del servidor.' })
  })

  it('lanza ApiError con status 0 si no hay conexión', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

    const error = await get('/anuncios').catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 0 })
  })

  describe('aviso de 401 con token', () => {
    it('avisa a los oyentes con el token enviado cuando una petición con token recibe 401', async () => {
      localStorage.setItem(TOKEN_KEY, 'abc123')
      fetchMock.mockResolvedValue(jsonResponse({ detail: 'Sesión inválida o expirada.' }, 401))
      const listener = vi.fn()
      const unsubscribe = onUnauthorized(listener)

      const error = await get('/auth/me').catch((e: unknown) => e)

      expect(listener).toHaveBeenCalledExactlyOnceWith('abc123')
      expect(error).toMatchObject({ status: 401, detail: 'Sesión inválida o expirada.' })
      unsubscribe()
    })

    it('no avisa si la petición no llevaba token', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ detail: 'Email o contraseña incorrectos.' }, 401))
      const listener = vi.fn()
      const unsubscribe = onUnauthorized(listener)

      await post('/auth/login', {}).catch(() => undefined)

      expect(listener).not.toHaveBeenCalled()
      unsubscribe()
    })

    it('no avisa con otros errores ni después de cancelar la suscripción', async () => {
      localStorage.setItem(TOKEN_KEY, 'abc123')
      const listener = vi.fn()
      const unsubscribe = onUnauthorized(listener)

      fetchMock.mockResolvedValue(jsonResponse({ detail: 'No tienes permiso.' }, 403))
      await get('/admin/resumen').catch(() => undefined)
      expect(listener).not.toHaveBeenCalled()

      unsubscribe()
      fetchMock.mockResolvedValue(jsonResponse({ detail: 'Sesión inválida o expirada.' }, 401))
      await get('/auth/me').catch(() => undefined)
      expect(listener).not.toHaveBeenCalled()
    })
  })
})
