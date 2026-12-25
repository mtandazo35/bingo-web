import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { BuscadorLista, RETARDO_BUSQUEDA_MS } from './BuscadorLista'

/** `render` simple (el buscador no necesita proveedores): `rerender` conserva el estado del campo. */
function renderizar(ui: ReturnType<typeof buscador>) {
  return { user: userEvent.setup(), ...render(ui) }
}

function buscador(parcial: Partial<Parameters<typeof BuscadorLista>[0]> = {}) {
  return (
    <BuscadorLista
      valor=""
      alBuscar={vi.fn()}
      etiqueta="Buscar ejemplos"
      placeholder="Buscar por nombre"
      retardoMs={20}
      {...parcial}
    />
  )
}

describe('BuscadorLista', () => {
  it('es una búsqueda con etiqueta accesible, pista y tope de 100 caracteres', () => {
    renderizar(buscador({ valor: 'norte' }))
    expect(screen.getByRole('search')).toBeInTheDocument()
    const campo = screen.getByRole('searchbox', { name: 'Buscar ejemplos' })
    expect(campo).toHaveValue('norte')
    expect(campo).toHaveAttribute('placeholder', 'Buscar por nombre')
    expect(campo).toHaveAttribute('maxlength', '100')
    expect(campo).toHaveAttribute('autocomplete', 'off')
  })

  it('el retardo por defecto es de 300 ms', () => {
    expect(RETARDO_BUSQUEDA_MS).toBe(300)
  })

  it('envía el texto (recortado) cuando se deja de teclear, una sola vez, no por tecla', () => {
    // Reloj simulado: la prueba decide cuándo pasa la pausa, no el tiempo real. Sin `user-event`: sus esperas
    // internas usan temporizadores y se cuelgan con el reloj simulado.
    vi.useFakeTimers()
    try {
      const alBuscar = vi.fn()
      render(buscador({ alBuscar, retardoMs: RETARDO_BUSQUEDA_MS }))
      const campo = screen.getByRole('searchbox', { name: 'Buscar ejemplos' })

      // Tres «teclas» seguidas, cada una antes de que pase la pausa de la anterior: no envía nada.
      for (const texto of [' s', ' su', ' sur ']) {
        fireEvent.change(campo, { target: { value: texto } })
        act(() => {
          vi.advanceTimersByTime(RETARDO_BUSQUEDA_MS - 100)
        })
      }
      expect(alBuscar).not.toHaveBeenCalled()

      act(() => {
        vi.advanceTimersByTime(100)
      })

      expect(alBuscar).toHaveBeenCalledTimes(1)
      expect(alBuscar).toHaveBeenCalledWith('sur')
    } finally {
      vi.useRealTimers()
    }
  })

  it('Intro envía al instante, sin esperar la pausa', async () => {
    const alBuscar = vi.fn()
    const { user } = renderizar(buscador({ alBuscar, retardoMs: 60_000 }))

    await user.type(screen.getByRole('searchbox', { name: 'Buscar ejemplos' }), 'norte{Enter}')

    expect(alBuscar).toHaveBeenCalledTimes(1)
    expect(alBuscar).toHaveBeenCalledWith('norte')
  })

  it('no vuelve a enviar lo que ya se envió', async () => {
    const alBuscar = vi.fn()
    const { user } = renderizar(buscador({ alBuscar, valor: 'norte' }))
    await user.type(screen.getByRole('searchbox', { name: 'Buscar ejemplos' }), '{Enter}')
    expect(alBuscar).not.toHaveBeenCalled()
  })

  it('si el valor de la URL cambia por otra vía («Limpiar filtros», Atrás), el campo lo sigue', () => {
    const { rerender } = renderizar(buscador({ valor: 'norte' }))
    expect(screen.getByRole('searchbox')).toHaveValue('norte')
    rerender(buscador({ valor: '' }))
    expect(screen.getByRole('searchbox')).toHaveValue('')
    rerender(buscador({ valor: 'sur' }))
    expect(screen.getByRole('searchbox')).toHaveValue('sur')
  })

  it('un cambio propio de la URL no pisa lo que se sigue tecleando', async () => {
    const alBuscar = vi.fn()
    const { user, rerender } = renderizar(buscador({ alBuscar, retardoMs: 60_000 }))
    const campo = screen.getByRole('searchbox')
    await user.type(campo, 'no{Enter}') // se envía «no»
    await user.type(campo, 'rte') // se sigue tecleando
    rerender(buscador({ alBuscar, retardoMs: 60_000, valor: 'no' })) // la URL refleja lo enviado
    expect(campo).toHaveValue('norte')
  })
})
