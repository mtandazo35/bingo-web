import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { NOMBRE_APLICACION } from '@/lib/useTituloDeDocumento'
import { renderConAplicacion } from '@/test/render'
import { InicioPage } from './InicioPage'

describe('InicioPage', () => {
  it('un h1 «Inicio» y un párrafo de bienvenida', () => {
    renderConAplicacion(<InicioPage />)

    expect(screen.getByRole('heading', { level: 1, name: 'Inicio' })).toBeInTheDocument()
    expect(screen.getByText(/Bienvenido/)).toBeInTheDocument()
  })

  it('el título de la pestaña sigue a la pantalla y se restaura al salir', () => {
    document.title = 'Antes'
    const { unmount } = renderConAplicacion(<InicioPage />)
    expect(document.title).toBe(`Inicio — ${NOMBRE_APLICACION}`)

    unmount()

    expect(document.title).toBe('Antes')
  })
})
