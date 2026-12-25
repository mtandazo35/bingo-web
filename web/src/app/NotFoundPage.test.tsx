import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { NOMBRE_APLICACION } from '@/lib/useTituloDeDocumento'
import { renderConAplicacion } from '@/test/render'
import { NotFoundPage } from './NotFoundPage'

describe('NotFoundPage', () => {
  it('un h1, el error 404, la explicación y el enlace de vuelta al inicio', () => {
    renderConAplicacion(<NotFoundPage />, { ruta: '/no-existe' })

    expect(screen.getByRole('heading', { level: 1, name: 'Página no encontrada' })).toBeInTheDocument()
    expect(screen.getByText('Error 404')).toBeInTheDocument()
    expect(screen.getByText(/La dirección que buscas no existe o fue movida/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Volver al inicio' })).toHaveAttribute('href', '/')
  })

  it('el título de la pestaña sigue a la pantalla', () => {
    renderConAplicacion(<NotFoundPage />)

    expect(document.title).toBe(`Página no encontrada — ${NOMBRE_APLICACION}`)
  })
})
