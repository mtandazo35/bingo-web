import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { BarraDeFiltros } from './BarraDeFiltros'

interface Opciones {
  compacta?: boolean
  activos?: number
  hayFiltros?: boolean
  mostrarLimpiar?: boolean
  alLimpiar?: () => void
}

function pintar({
  compacta = false,
  activos = 0,
  hayFiltros = false,
  mostrarLimpiar = true,
  alLimpiar = vi.fn(),
}: Opciones = {}) {
  render(
    <BarraDeFiltros
      buscador={<input aria-label="Buscar ejemplos" />}
      campos={<input aria-label="Estado del ejemplo" />}
      compacta={compacta}
      activos={activos}
      hayFiltros={hayFiltros}
      alLimpiar={alLimpiar}
      mostrarLimpiar={mostrarLimpiar}
      descripcion="Elige qué ejemplos ver. Los cambios se aplican al instante."
    />,
  )
  return userEvent.setup()
}

describe('BarraDeFiltros — escritorio', () => {
  it('pone el buscador y los filtros en la misma barra, sin hoja ni botón «Filtros»', () => {
    pintar()

    expect(screen.getByRole('textbox', { name: 'Buscar ejemplos' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Estado del ejemplo' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Filtros/ })).not.toBeInTheDocument()
  })

  it('sin filtros que limpiar no ofrece «Limpiar filtros»', () => {
    pintar({ hayFiltros: false })

    expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).not.toBeInTheDocument()
  })

  it('con filtros activos ofrece «Limpiar filtros» y lo ejecuta', async () => {
    const alLimpiar = vi.fn()
    const user = pintar({ hayFiltros: true, alLimpiar })

    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }))

    expect(alLimpiar).toHaveBeenCalledTimes(1)
  })

  it('con `mostrarLimpiar` en falso no ofrece «Limpiar filtros» aunque haya filtros', () => {
    pintar({ hayFiltros: true, mostrarLimpiar: false })

    expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).not.toBeInTheDocument()
  })
})

describe('BarraDeFiltros — pantalla compacta', () => {
  it('el buscador queda arriba y los filtros se esconden tras el botón «Filtros»', () => {
    pintar({ compacta: true })

    expect(screen.getByRole('textbox', { name: 'Buscar ejemplos' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Filtros' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Estado del ejemplo' })).not.toBeInTheDocument()
  })

  it('el botón «Filtros» mide 44 px y dice con texto cuántos filtros hay activos', () => {
    pintar({ compacta: true, activos: 2 })

    const boton = screen.getByRole('button', { name: /Filtros/ })
    expect(boton.className).toMatch(/h-11/)
    expect(boton).toHaveAccessibleName('Filtros: 2 activos')
  })

  it('con un filtro activo lo dice en singular', () => {
    pintar({ compacta: true, activos: 1 })

    expect(screen.getByRole('button', { name: /Filtros/ })).toHaveAccessibleName('Filtros: 1 activo')
  })

  it('sin filtros activos el botón no lleva contador', () => {
    pintar({ compacta: true, activos: 0 })

    expect(screen.getByRole('button', { name: 'Filtros' })).toHaveAccessibleName('Filtros')
  })

  it('abre una hoja con su título, su descripción y los filtros', async () => {
    const user = pintar({ compacta: true })

    await user.click(screen.getByRole('button', { name: 'Filtros' }))

    const hoja = await screen.findByRole('dialog', { name: 'Filtros' })
    expect(hoja).toHaveAccessibleDescription('Elige qué ejemplos ver. Los cambios se aplican al instante.')
    expect(within(hoja).getByRole('textbox', { name: 'Estado del ejemplo' })).toBeInTheDocument()
  })

  it('en la hoja, «Limpiar filtros» solo sale si hay filtros y «Cerrar» la cierra', async () => {
    const alLimpiar = vi.fn()
    const user = pintar({ compacta: true, hayFiltros: true, alLimpiar })
    await user.click(screen.getByRole('button', { name: /Filtros/ }))
    const hoja = await screen.findByRole('dialog')

    await user.click(within(hoja).getByRole('button', { name: 'Limpiar filtros' }))
    expect(alLimpiar).toHaveBeenCalledTimes(1)

    await user.click(within(hoja).getByRole('button', { name: 'Cerrar' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('en la hoja, sin filtros que limpiar, solo queda «Cerrar»', async () => {
    const user = pintar({ compacta: true, hayFiltros: false })
    await user.click(screen.getByRole('button', { name: 'Filtros' }))
    const hoja = await screen.findByRole('dialog')

    expect(within(hoja).queryByRole('button', { name: 'Limpiar filtros' })).not.toBeInTheDocument()
    expect(within(hoja).getByRole('button', { name: 'Cerrar' })).toBeInTheDocument()
  })
})
