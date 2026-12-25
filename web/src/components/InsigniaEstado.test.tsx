import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { InsigniaEstado } from './InsigniaEstado'

describe('InsigniaEstado', () => {
  it('activo: «Activo» (el estado se dice con texto) y el punto decorativo oculto a lectores', () => {
    const { container } = render(<InsigniaEstado activo />)
    expect(screen.getByText('Activo')).toBeInTheDocument()
    expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull()
  })

  it('inactivo: «Inactivo»', () => {
    render(<InsigniaEstado activo={false} />)
    expect(screen.getByText('Inactivo')).toBeInTheDocument()
    expect(screen.queryByText('Activo')).not.toBeInTheDocument()
  })

  it('los textos se pueden poner en femenino', () => {
    const { rerender } = render(<InsigniaEstado activo etiquetaActivo="Activa" etiquetaInactivo="Inactiva" />)
    expect(screen.getByText('Activa')).toBeInTheDocument()
    rerender(<InsigniaEstado activo={false} etiquetaActivo="Activa" etiquetaInactivo="Inactiva" />)
    expect(screen.getByText('Inactiva')).toBeInTheDocument()
  })

  it('usa solo colores del tema: el activo en el verde de estado y el inactivo en gris neutro', () => {
    const { container, rerender } = render(<InsigniaEstado activo />)
    expect(container.querySelector('[data-variant="exito"]')).not.toBeNull()
    rerender(<InsigniaEstado activo={false} />)
    expect(container.querySelector('[data-variant="neutro"]')).not.toBeNull()
  })
})
