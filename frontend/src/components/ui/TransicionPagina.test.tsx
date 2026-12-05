import { act, fireEvent, render } from '@testing-library/react'
import { MemoryRouter, Link } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DURACION_TRANSICION_MS, TransicionPagina } from './TransicionPagina'

function pantalla() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <TransicionPagina />
      <Link to="/otra">Ir</Link>
      <Link to="/?pagina=2">Misma ruta</Link>
    </MemoryRouter>,
  )
}

describe('TransicionPagina', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('no se muestra al cargar la página', () => {
    const { container } = pantalla()
    expect(container.querySelector('.anim-transicion')).toBeNull()
  })

  it('aparece al cambiar de ruta, no bloquea los clics y desaparece a los 1,4 s', () => {
    const { container, getByText } = pantalla()

    fireEvent.click(getByText('Ir'))
    const capa = container.querySelector('.anim-transicion')
    expect(capa).not.toBeNull()
    expect(capa).toHaveAttribute('aria-hidden', 'true')
    expect(capa).toHaveClass('pointer-events-none')

    act(() => {
      vi.advanceTimersByTime(DURACION_TRANSICION_MS)
    })
    expect(container.querySelector('.anim-transicion')).toBeNull()
  })

  it('no aparece si solo cambian los parámetros de la URL', () => {
    const { container, getByText } = pantalla()

    fireEvent.click(getByText('Misma ruta'))

    expect(container.querySelector('.anim-transicion')).toBeNull()
  })
})
