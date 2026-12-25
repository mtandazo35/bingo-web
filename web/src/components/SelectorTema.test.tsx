import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { CLAVE_TEMA, establecerTema } from '@/lib/tema'
import { SelectorTema } from './SelectorTema'

beforeEach(() => {
  window.localStorage.clear()
  document.documentElement.classList.remove('dark')
  act(() => establecerTema('claro'))
  window.localStorage.clear()
})

const boton = (nombre: string) => screen.getByRole('button', { name: nombre })

describe('SelectorTema', () => {
  it('es un grupo con nombre y tres opciones: Claro, Oscuro y Sistema', () => {
    render(<SelectorTema />)

    const grupo = screen.getByRole('group', { name: 'Tema de la interfaz' })
    expect(grupo).toBeInTheDocument()
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Claro', 'Oscuro', 'Sistema'])
  })

  it('marca como activa (aria-pressed) solo la opción elegida', () => {
    render(<SelectorTema />)

    expect(boton('Claro')).toHaveAttribute('aria-pressed', 'true')
    expect(boton('Oscuro')).toHaveAttribute('aria-pressed', 'false')
    expect(boton('Sistema')).toHaveAttribute('aria-pressed', 'false')
  })

  it('elegir «Oscuro» activa el tema oscuro, lo recuerda y actualiza el botón', async () => {
    const user = userEvent.setup()
    render(<SelectorTema />)

    await user.click(boton('Oscuro'))

    expect(document.documentElement).toHaveClass('dark')
    expect(window.localStorage.getItem(CLAVE_TEMA)).toBe('oscuro')
    expect(boton('Oscuro')).toHaveAttribute('aria-pressed', 'true')
    expect(boton('Claro')).toHaveAttribute('aria-pressed', 'false')
  })

  it('elegir «Claro» después quita el tema oscuro', async () => {
    const user = userEvent.setup()
    render(<SelectorTema />)

    await user.click(boton('Oscuro'))
    await user.click(boton('Claro'))

    expect(document.documentElement).not.toHaveClass('dark')
    expect(window.localStorage.getItem(CLAVE_TEMA)).toBe('claro')
  })

  it('«Sistema» se recuerda como tal', async () => {
    const user = userEvent.setup()
    render(<SelectorTema />)

    await user.click(boton('Sistema'))

    expect(window.localStorage.getItem(CLAVE_TEMA)).toBe('sistema')
    expect(boton('Sistema')).toHaveAttribute('aria-pressed', 'true')
  })

  it('se puede operar solo con el teclado', async () => {
    const user = userEvent.setup()
    render(<SelectorTema />)

    await user.tab()
    expect(boton('Claro')).toHaveFocus()
    await user.tab()
    expect(boton('Oscuro')).toHaveFocus()
    await user.keyboard('{Enter}')

    expect(document.documentElement).toHaveClass('dark')
  })

  it('en pantallas estrechas deja el nombre solo para lectores de pantalla y mide 44 px', () => {
    render(<SelectorTema />)

    expect(screen.getByText('Oscuro').className).toMatch(/max-sm:sr-only/)
    expect(boton('Oscuro').className).toMatch(/max-sm:min-h-11/)
    expect(boton('Oscuro').className).toMatch(/max-sm:min-w-11/)
    expect(boton('Oscuro').className).toMatch(/pointer-coarse:min-h-11/)
  })

  it('dos selectores en pantalla se mantienen sincronizados', async () => {
    const user = userEvent.setup()
    render(
      <>
        <div data-testid="a">
          <SelectorTema />
        </div>
        <div data-testid="b">
          <SelectorTema />
        </div>
      </>,
    )

    const botonesOscuro = screen.getAllByRole('button', { name: 'Oscuro' })
    await user.click(botonesOscuro[0])

    for (const b of screen.getAllByRole('button', { name: 'Oscuro' })) {
      expect(b).toHaveAttribute('aria-pressed', 'true')
    }
  })
})
