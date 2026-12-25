import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderConAplicacion } from '@/test/render'
import { PaginacionLista } from './PaginacionLista'

function props(parcial: Partial<Parameters<typeof PaginacionLista>[0]> = {}) {
  return {
    pagina: 1,
    tamano: 20,
    cantidadEnPagina: 20,
    total: 134,
    totalPaginas: 7,
    puedeAnterior: false,
    puedeSiguiente: true,
    alAnterior: vi.fn(),
    alSiguiente: vi.fn(),
    alCambiarTamano: vi.fn(),
    ...parcial,
  }
}

describe('PaginacionLista', () => {
  it('«Mostrando 1–20 de 134» con el sustantivo del módulo', () => {
    renderConAplicacion(<PaginacionLista {...props()} sustantivo={{ singular: 'ejemplo', plural: 'ejemplos' }} />)
    expect(screen.getByText('Mostrando 1–20 de 134 ejemplos')).toBeInTheDocument()
  })

  it('sin sustantivo dice «registros» y en singular «registro»', () => {
    const { rerender } = renderConAplicacion(<PaginacionLista {...props()} />)
    expect(screen.getByText(/de 134 registros$/)).toBeInTheDocument()
    rerender(<PaginacionLista {...props({ total: 1, cantidadEnPagina: 1, totalPaginas: 1, puedeSiguiente: false })} />)
    expect(screen.getByText('Mostrando 1–1 de 1 registro')).toBeInTheDocument()
  })

  it('en otra página calcula el rango y formatea los miles en español', () => {
    const enTercera = props({
      pagina: 3,
      tamano: 50,
      cantidadEnPagina: 50,
      total: 12345,
      totalPaginas: 247,
      puedeAnterior: true,
    })
    renderConAplicacion(<PaginacionLista {...enTercera} />)
    expect(screen.getByText(/Mostrando 101–150 de 12\.345/)).toBeInTheDocument()
    expect(screen.getByText('Página 3 de 247')).toBeInTheDocument()
  })

  it('una lista vacía muestra 0–0 y «Página 1 de 1»', () => {
    renderConAplicacion(
      <PaginacionLista {...props({ total: 0, cantidadEnPagina: 0, totalPaginas: 0, puedeSiguiente: false })} />,
    )
    expect(screen.getByText(/Mostrando 0–0 de 0/)).toBeInTheDocument()
    expect(screen.getByText('Página 1 de 1')).toBeInTheDocument()
  })

  it('la navegación es un <nav> con nombre y el número de página se anuncia (aria-live)', () => {
    renderConAplicacion(<PaginacionLista {...props()} />)
    const nav = screen.getByRole('navigation', { name: 'Paginación' })
    expect(within(nav).getByText('Página 1 de 7')).toHaveAttribute('aria-live', 'polite')
  })

  it('Anterior y Siguiente respetan puedeAnterior / puedeSiguiente y llaman a sus manejadores', async () => {
    const p = props({ pagina: 2, puedeAnterior: true, puedeSiguiente: true })
    const { user } = renderConAplicacion(<PaginacionLista {...p} />)
    await user.click(screen.getByRole('button', { name: 'Anterior' }))
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(p.alAnterior).toHaveBeenCalledTimes(1)
    expect(p.alSiguiente).toHaveBeenCalledTimes(1)
  })

  it('en la primera página Anterior está deshabilitado; en la última, Siguiente', () => {
    const { rerender } = renderConAplicacion(<PaginacionLista {...props()} />)
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeEnabled()
    rerender(<PaginacionLista {...props({ pagina: 7, puedeAnterior: true, puedeSiguiente: false })} />)
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled()
  })

  it('el tamaño de página ofrece 10, 20, 50 y 100 y avisa del elegido', async () => {
    const p = props()
    const { user } = renderConAplicacion(<PaginacionLista {...p} />)
    const selector = screen.getByRole('combobox', { name: 'Por página' })
    expect(selector).toHaveTextContent('20')
    await user.click(selector)
    const opciones = (await screen.findAllByRole('option')).map((o) => o.textContent)
    expect(opciones).toEqual(['10', '20', '50', '100'])
    await user.click(screen.getByRole('option', { name: '50' }))
    expect(p.alCambiarTamano).toHaveBeenCalledWith(50)
  })

  it('en la vista táctil los controles miden 44 px; en escritorio, solo con puntero táctil', () => {
    const { rerender } = renderConAplicacion(<PaginacionLista {...props()} tactil />)
    expect(screen.getByRole('button', { name: 'Siguiente' })).toHaveClass('h-11')
    rerender(<PaginacionLista {...props()} />)
    expect(screen.getByRole('button', { name: 'Siguiente' })).toHaveClass('pointer-coarse:h-11')
    expect(screen.getByRole('button', { name: 'Siguiente' })).not.toHaveClass('h-11')
  })
})
