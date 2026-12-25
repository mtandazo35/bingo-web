import { render, screen } from '@testing-library/react'
import { Box, SearchX } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { CargandoLista, ListaVacia } from './ListaEstados'

describe('CargandoLista', () => {
  it('es un role="status" con el texto para lectores de pantalla y 6 esqueletos', () => {
    const { container } = render(<CargandoLista texto="Cargando ejemplos…" />)
    const estado = screen.getByRole('status')
    expect(estado).toHaveTextContent('Cargando ejemplos…')
    expect(screen.getByText('Cargando ejemplos…')).toHaveClass('sr-only')
    expect(container.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(6)
  })

  it('la cantidad de filas es configurable', () => {
    const { container } = render(<CargandoLista texto="Cargando…" filas={3} />)
    expect(container.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(3)
  })
})

describe('ListaVacia', () => {
  it('título (h2), descripción e icono decorativo oculto a lectores', () => {
    const { container } = render(
      <ListaVacia
        icono={Box}
        titulo="Todavía no hay ejemplos"
        descripcion="Cuando se cree el primero aparecerá aquí."
      />,
    )
    expect(screen.getByRole('heading', { level: 2, name: 'Todavía no hay ejemplos' })).toBeInTheDocument()
    expect(screen.getByText('Cuando se cree el primero aparecerá aquí.')).toBeInTheDocument()
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })

  it('admite una acción debajo (p. ej. «Nuevo ejemplo» o «Limpiar filtros»)', () => {
    render(
      <ListaVacia icono={SearchX} titulo="Ningún ejemplo coincide" descripcion="Prueba con otra búsqueda.">
        <button type="button">Limpiar filtros</button>
      </ListaVacia>,
    )
    expect(screen.getByRole('button', { name: 'Limpiar filtros' })).toBeInTheDocument()
  })
})
