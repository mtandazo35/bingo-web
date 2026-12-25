import { act, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { Button } from '@/components/ui/button'
import { EncabezadoDeFicha } from './EncabezadoDeFicha'
import { inicialesDe } from './piezasDeFicha'

describe('inicialesDe', () => {
  it.each([
    ['Ejemplo De Prueba Uno', 'ED'],
    ['ana', 'A'],
    ['  Óscar   núñez ', 'ÓN'],
    ['"Ejemplo" S.A.', 'S'],
    ['', ''],
    ['123 Taller', '1T'],
  ])('%j → %j', (nombre, esperado) => {
    expect(inicialesDe(nombre)).toBe(esperado)
  })
})

describe('EncabezadoDeFicha', () => {
  function pintar(props: Partial<Parameters<typeof EncabezadoDeFicha>[0]> = {}) {
    return render(
      <MemoryRouter>
        <EncabezadoDeFicha
          volver={{ a: '/ejemplos', texto: 'Volver a ejemplos' }}
          titulo="Ejemplo De Prueba"
          nombreParaIniciales="Ejemplo De Prueba"
          insignias={<span>Activo</span>}
          subtitulo="Alta: 1 ene 2026"
          acciones={<Button>Desactivar</Button>}
          {...props}
        />
      </MemoryRouter>,
    )
  }

  it('pinta un solo h1 con el título, el enlace de volver, insignias, subtítulo y acciones', () => {
    pintar()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1, name: 'Ejemplo De Prueba' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Volver a ejemplos' })).toHaveAttribute('href', '/ejemplos')
    expect(screen.getByText('Activo')).toBeInTheDocument()
    expect(screen.getByText('Alta: 1 ene 2026')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Desactivar' })).toBeInTheDocument()
  })

  it('las iniciales son decorativas: no cambian el nombre del encabezado ni se leen', () => {
    const { container } = pintar()
    const iniciales = container.querySelector('[data-slot="iniciales"]')
    expect(iniciales).toHaveTextContent('ED')
    expect(iniciales).toHaveAttribute('aria-hidden', 'true')
  })

  it('acepta un enlace de volver propio (el que avisa de cambios sin guardar)', () => {
    pintar({ volver: <a href="/propio">Volver con aviso</a> })
    expect(screen.getByRole('link', { name: 'Volver con aviso' })).toHaveAttribute('href', '/propio')
    expect(screen.queryByRole('link', { name: 'Volver a ejemplos' })).toBeNull()
  })

  it('con tituloRef el h1 se puede enfocar desde el código; sin él no entra en el orden de foco', () => {
    const ref = createRef<HTMLHeadingElement>()
    const { unmount } = pintar({ tituloRef: ref })
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(ref.current).toBe(h1)
    expect(h1).toHaveAttribute('tabindex', '-1')
    act(() => ref.current?.focus())
    expect(h1).toHaveFocus()
    unmount()
    pintar()
    expect(screen.getByRole('heading', { level: 1 })).not.toHaveAttribute('tabindex')
  })

  it('sin nombre para iniciales, sin volver y sin acciones no pinta esas piezas', () => {
    const { container } = pintar({ nombreParaIniciales: undefined, volver: undefined, acciones: undefined })
    expect(container.querySelector('[data-slot="iniciales"]')).toBeNull()
    expect(container.querySelector('[data-slot="acciones-de-ficha"]')).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('con `accionesDebajo` las acciones no se ponen a la derecha del título', () => {
    const { container } = pintar({ accionesDebajo: true })
    expect(container.querySelector('[data-slot="acciones-de-ficha"]')).not.toHaveClass('md:justify-end')
  })

  it('el título, el subtítulo y el enlace de volver usan colores del tema', () => {
    const { container } = pintar()
    expect(container.querySelector('a')).toHaveClass('text-muted-foreground')
    expect(screen.getByText('Alta: 1 ene 2026')).toHaveClass('text-muted-foreground')
  })
})
