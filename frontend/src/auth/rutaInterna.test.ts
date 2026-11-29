/** Pruebas unitarias de `rutaInterna` — criterio CA-6.19 (solo se vuelve a rutas internas). */
import { describe, expect, it } from 'vitest'
import { rutaInterna } from './rutaInterna'

describe('CA-6.19 rutaInterna', () => {
  it.each([
    '/',
    '/publicar',
    '/mis-anuncios',
    '/admin',
    '/anuncios/5/editar',
    '/publicar?origen=menu',
    '/anuncios/5#fotos',
    '/anuncios/5?a=1&b=2#fotos',
  ])('CA-6.19 acepta la ruta interna %s y la devuelve igual', (ruta) => {
    expect(rutaInterna(ruta)).toBe(ruta)
  })

  it.each([
    ['//otro-sitio.com', 'empieza con //'],
    ['//', 'solo //'],
    ['///otro-sitio.com', 'empieza con //'],
    ['https://otro-sitio.com', 'URL absoluta'],
    ['http://otro-sitio.com/publicar', 'URL absoluta'],
    ['javascript:alert(1)', 'esquema javascript'],
    ['otro-sitio.com', 'no empieza con /'],
    ['publicar', 'ruta relativa sin /'],
    ['', 'vacía'],
    [' /publicar', 'espacio antes de la barra'],
    ['/\\otro-sitio.com', 'barra invertida: el navegador la convierte en //'],
    ['/\\/otro-sitio.com', 'barra invertida'],
    ['\\\\otro-sitio.com', 'empieza con barra invertida'],
    ['/\t/otro-sitio.com', 'tabulación: el navegador la ignora y queda //'],
    ['/\n/otro-sitio.com', 'salto de línea: el navegador lo ignora y queda //'],
    ['/\r/otro-sitio.com', 'retorno de carro: el navegador lo ignora y queda //'],
  ])('CA-6.19 descarta %j (%s)', (ruta) => {
    expect(rutaInterna(ruta)).toBeNull()
  })

  it.each([
    { valor: undefined, descripcion: 'undefined' },
    { valor: null, descripcion: 'null' },
    { valor: 42, descripcion: 'un número' },
    { valor: true, descripcion: 'un booleano' },
    { valor: {}, descripcion: 'un objeto' },
    { valor: ['/publicar'], descripcion: 'un arreglo' },
  ])('CA-6.19 descarta $descripcion porque no es un texto', ({ valor }) => {
    expect(rutaInterna(valor)).toBeNull()
  })
})
