import type { OpcionesConfirmar } from '../components/ui/ModalConfirmar'

/** Textos de los modales de confirmación que se repiten en varias pantallas. */
export const CONFIRMAR_RETIRAR: OpcionesConfirmar = {
  titulo: '¿Retirar este anuncio?',
  descripcion: 'Dejará de mostrarse y no se podrá volver a publicar.',
  textoConfirmar: 'Sí, retirar',
  icono: 'cerrar',
  peligro: true,
}

export const CONFIRMAR_ELIMINAR: OpcionesConfirmar = {
  titulo: '¿Eliminar este anuncio?',
  descripcion: 'Esta acción no se puede deshacer.',
  textoConfirmar: 'Sí, eliminar',
  icono: 'papelera',
  peligro: true,
}

export const CONFIRMAR_PAUSAR: OpcionesConfirmar = {
  titulo: '¿Pausar este anuncio?',
  descripcion: 'Dejará de mostrarse en el catálogo hasta que lo reanudes.',
  textoConfirmar: 'Sí, pausar',
  icono: 'pausa',
}

export const CONFIRMAR_QUITAR_FOTO: OpcionesConfirmar = {
  titulo: '¿Quitar esta foto?',
  descripcion: 'Esta acción no se puede deshacer.',
  textoConfirmar: 'Sí, quitar',
  icono: 'papelera',
  peligro: true,
}
