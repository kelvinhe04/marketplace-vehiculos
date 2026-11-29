import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Button } from './Button'
import { Card } from './Card'
import { EmptyState } from './EmptyState'
import { ErrorMessage } from './ErrorMessage'
import { Spinner } from './Spinner'
import { TextField } from './TextField'

describe('Button', () => {
  it('es type="button" por defecto y ejecuta onClick', async () => {
    const onClick = vi.fn()
    render(<Button onClick={onClick}>Guardar</Button>)

    const button = screen.getByRole('button', { name: 'Guardar' })
    expect(button).toHaveAttribute('type', 'button')
    await userEvent.click(button)
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('aplica una variante distinta según la prop', () => {
    render(
      <>
        <Button variant="primary">Primario</Button>
        <Button variant="secondary">Secundario</Button>
        <Button variant="danger">Peligro</Button>
      </>,
    )

    expect(screen.getByRole('button', { name: 'Primario' })).toHaveClass('bg-orange-500')
    expect(screen.getByRole('button', { name: 'Secundario' })).toHaveClass('bg-white')
    expect(screen.getByRole('button', { name: 'Peligro' })).toHaveClass('bg-red-600')
  })

  it('no ejecuta onClick si está deshabilitado', async () => {
    const onClick = vi.fn()
    render(
      <Button disabled onClick={onClick}>
        Enviar
      </Button>,
    )

    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    expect(onClick).not.toHaveBeenCalled()
  })
})

describe('Card', () => {
  it('muestra su contenido', () => {
    render(<Card>Contenido</Card>)
    expect(screen.getByText('Contenido')).toHaveClass('bg-white', 'rounded-xl')
  })
})

describe('Spinner', () => {
  it('anuncia el estado de carga', () => {
    render(<Spinner />)
    expect(screen.getByRole('status')).toHaveTextContent('Cargando…')
  })

  it('acepta un texto propio', () => {
    render(<Spinner label="Buscando anuncios…" />)
    expect(screen.getByRole('status')).toHaveTextContent('Buscando anuncios…')
  })
})

describe('EmptyState', () => {
  it('muestra título, descripción y acción', () => {
    render(
      <EmptyState
        title="Sin resultados"
        description="Prueba con otros filtros."
        action={<Button>Limpiar filtros</Button>}
      />,
    )

    expect(screen.getByText('Sin resultados')).toBeInTheDocument()
    expect(screen.getByText('Prueba con otros filtros.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Limpiar filtros' })).toBeInTheDocument()
  })
})

describe('ErrorMessage', () => {
  it('muestra el mensaje como alerta', () => {
    render(<ErrorMessage message="No se pudo cargar el catálogo." />)

    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo cargar el catálogo.')
    expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument()
  })

  it('ofrece reintentar si se pasa onRetry', async () => {
    const onRetry = vi.fn()
    render(<ErrorMessage message="Falló la carga." onRetry={onRetry} />)

    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(onRetry).toHaveBeenCalledOnce()
  })
})

describe('TextField', () => {
  it('asocia la etiqueta con el campo', () => {
    render(<TextField label="Nombre" />)

    expect(screen.getByLabelText('Nombre')).toBeInTheDocument()
    expect(screen.getByLabelText('Nombre')).not.toHaveAttribute('aria-invalid')
  })

  it('muestra el error y lo asocia al campo', () => {
    render(<TextField label="Email" error="Este campo es obligatorio." />)

    const input = screen.getByLabelText('Email')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('Este campo es obligatorio.')
  })
})
