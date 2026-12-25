import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { NOMBRE_APLICACION } from '@/lib/useTituloDeDocumento'
import { renderConAplicacion } from '@/test/render'
import { RecursoNoEncontrado } from './RecursoNoEncontrado'

function pintar() {
  return renderConAplicacion(
    <RecursoNoEncontrado
      titulo="Ejemplo no encontrado"
      descripcion="El ejemplo que buscas no existe o ya no está disponible."
      volverA="/ejemplos"
      textoVolver="Volver a la lista de ejemplos"
    />,
  )
}

describe('RecursoNoEncontrado', () => {
  it('un h1, el error 404, la explicación y un enlace de vuelta a la lista', () => {
    pintar()
    expect(screen.getByRole('heading', { level: 1, name: 'Ejemplo no encontrado' })).toBeInTheDocument()
    expect(screen.getByText('Error 404')).toBeInTheDocument()
    expect(screen.getByText('El ejemplo que buscas no existe o ya no está disponible.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Volver a la lista de ejemplos' })).toHaveAttribute('href', '/ejemplos')
  })

  it('el título de la pestaña sigue a la pantalla', () => {
    pintar()
    expect(document.title).toBe(`Ejemplo no encontrado — ${NOMBRE_APLICACION}`)
  })
})
