/** Anuncio de ejemplo para las pruebas del vendedor (`AnuncioDetalle` de `specs/api.md`). */
import type { AnuncioDetalle } from '../api/types'

export function anuncioDetalle(cambios: Partial<AnuncioDetalle> = {}): AnuncioDetalle {
  return {
    id: 7,
    marca: 'Hyundai',
    modelo: 'Tucson',
    anio: 2019,
    precio: 16900,
    kilometraje: 72000,
    condicion: 'usado',
    tipo_carroceria: 'suv',
    transmision: 'automatica',
    combustible: 'gasolina',
    color: 'Gris',
    ubicacion: 'Ciudad de Panamá',
    descripcion: 'Un solo dueño, mantenimientos al día.',
    caracteristicas: [],
    // El usuario de las pruebas (`usuario('vendedor')`) tiene id 1.
    vendedor: { id: 1, nombre: 'Ana Castillo', telefono: '+507 6000-0000', email: 'ana@example.com' },
    estado: 'aprobado',
    motivo_rechazo: null,
    fotos: [
      { id: 31, url: '/uploads/anuncios/7/a.jpg', orden: 0 },
      { id: 32, url: '/uploads/anuncios/7/b.jpg', orden: 1 },
    ],
    creado_en: '2026-12-01T10:00:00Z',
    actualizado_en: '2026-12-01T10:00:00Z',
    aprobado_en: '2026-12-02T10:00:00Z',
    ...cambios,
  }
}
