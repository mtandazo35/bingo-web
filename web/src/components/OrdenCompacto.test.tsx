import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { elegirOpcion } from '@/test/soporte'
import { renderConAplicacion } from '@/test/render'
import { OrdenCompacto, type OpcionOrden } from './OrdenCompacto'

const OPCIONES: readonly OpcionOrden[] = [
  { valor: 'nombre:asc', etiqueta: 'Nombre (A–Z)' },
  { valor: 'nombre:desc', etiqueta: 'Nombre (Z–A)' },
  { valor: 'id:desc', etiqueta: 'Más recientes' },
]

describe('OrdenCompacto', () => {
  it('sin orden elegido muestra «Sin orden» y ofrece «Sin orden» más las opciones de la lista', async () => {
    const { user } = renderConAplicacion(<OrdenCompacto sorting={[]} alOrdenar={vi.fn()} opciones={OPCIONES} />)
    const selector = screen.getByRole('combobox', { name: 'Ordenar por' })
    expect(selector).toHaveTextContent('Sin orden')

    await user.click(selector)
    const textos = (await screen.findAllByRole('option')).map((o) => o.textContent)
    expect(textos).toEqual(['Sin orden', 'Nombre (A–Z)', 'Nombre (Z–A)', 'Más recientes'])
  })

  it('refleja el orden actual (campo + sentido)', () => {
    renderConAplicacion(
      <OrdenCompacto sorting={[{ id: 'nombre', desc: true }]} alOrdenar={vi.fn()} opciones={OPCIONES} />,
    )
    expect(screen.getByRole('combobox', { name: 'Ordenar por' })).toHaveTextContent('Nombre (Z–A)')
  })

  it('elegir una opción avisa con el mismo idioma que la tabla (id + desc)', async () => {
    const alOrdenar = vi.fn()
    const { user } = renderConAplicacion(<OrdenCompacto sorting={[]} alOrdenar={alOrdenar} opciones={OPCIONES} />)

    await elegirOpcion(user, 'Ordenar por', 'Nombre (Z–A)')
    expect(alOrdenar).toHaveBeenLastCalledWith([{ id: 'nombre', desc: true }])

    await elegirOpcion(user, 'Ordenar por', 'Nombre (A–Z)')
    expect(alOrdenar).toHaveBeenLastCalledWith([{ id: 'nombre', desc: false }])
  })

  it('«Sin orden» quita el orden', async () => {
    const alOrdenar = vi.fn()
    const { user } = renderConAplicacion(
      <OrdenCompacto sorting={[{ id: 'id', desc: true }]} alOrdenar={alOrdenar} opciones={OPCIONES} />,
    )
    await elegirOpcion(user, 'Ordenar por', 'Sin orden')
    expect(alOrdenar).toHaveBeenCalledWith([])
  })

  it('el selector mide 44 px (objetivo táctil)', () => {
    renderConAplicacion(<OrdenCompacto sorting={[]} alOrdenar={vi.fn()} opciones={OPCIONES} />)
    expect(screen.getByRole('combobox', { name: 'Ordenar por' })).toHaveClass('h-11!')
  })
})
