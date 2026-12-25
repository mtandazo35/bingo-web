import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { SelectNativo } from './select-nativo'

describe('SelectNativo', () => {
  it('es un combobox nativo con su etiqueta, su valor y su ref', async () => {
    const ref = createRef<HTMLSelectElement>()
    const alCambiar = vi.fn()
    render(
      <>
        <label htmlFor="tipo">Tipo</label>
        <SelectNativo id="tipo" ref={ref} defaultValue="CEDULA" onChange={alCambiar} className="sm:w-48">
          <option value="CEDULA">Cédula</option>
          <option value="RUC">RUC</option>
        </SelectNativo>
      </>,
    )
    const lista = screen.getByRole('combobox', { name: 'Tipo' })
    expect(ref.current).toBe(lista)
    expect(lista).toHaveValue('CEDULA')
    await userEvent.selectOptions(lista, 'RUC')
    expect(lista).toHaveValue('RUC')
    expect(alCambiar).toHaveBeenCalledTimes(1)
  })

  it('el ancho va al contenedor y el foco usa el borde marino del tema', () => {
    render(
      <SelectNativo aria-label="Año" className="sm:w-48">
        <option>2026</option>
      </SelectNativo>,
    )
    const lista = screen.getByRole('combobox', { name: 'Año' })
    expect(lista.parentElement).toHaveClass('sm:w-48')
    expect(lista).toHaveClass('focus-visible:border-primary', 'appearance-none')
    expect(lista).not.toHaveClass('bg-background')
  })

  it('marca el error con aria-invalid', () => {
    render(
      <SelectNativo aria-label="Tipo" aria-invalid="true">
        <option>Cédula</option>
      </SelectNativo>,
    )
    expect(screen.getByRole('combobox', { name: 'Tipo' })).toHaveAttribute('aria-invalid', 'true')
  })
})
