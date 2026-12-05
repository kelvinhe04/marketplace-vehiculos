import { act, fireEvent, render } from '@testing-library/react'
import { Link, MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DURACION_TRANSICION_MS, TransicionPagina } from './TransicionPagina'

function pantalla() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <TransicionPagina />
      <Link to="/otra">Ir</Link>
    </MemoryRouter>,
  )
}

describe('TransicionPagina', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('se muestra al cargar la página, no bloquea los clics y desaparece a los 1,4 s', () => {
    const { container } = pantalla()
    const capa = container.querySelector('.anim-transicion')
    expect(capa).not.toBeNull()
    expect(capa).toHaveAttribute('aria-hidden', 'true')
    expect(capa).toHaveClass('pointer-events-none')

    act(() => {
      vi.advanceTimersByTime(DURACION_TRANSICION_MS)
    })
    expect(container.querySelector('.anim-transicion')).toBeNull()
  })

  it('no vuelve a aparecer al navegar a otra página', () => {
    const { container, getByText } = pantalla()
    act(() => {
      vi.advanceTimersByTime(DURACION_TRANSICION_MS)
    })

    fireEvent.click(getByText('Ir'))

    expect(container.querySelector('.anim-transicion')).toBeNull()
  })
})
