import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import { renderConAplicacion } from '@/test/render'
import { ErrorDeCarga } from './ErrorDeCarga'

describe('ErrorDeCarga', () => {
  it('muestra el título, el mensaje del servidor y «Reintentar»', async () => {
    const alReintentar = vi.fn()
    const { user } = renderConAplicacion(
      <ErrorDeCarga
        titulo="No se pudo cargar la lista"
        error={new ApiError(500, 'error_interno', 'El servidor tuvo un problema.')}
        alReintentar={alReintentar}
      />,
    )
    const aviso = screen.getByRole('alert')
    expect(aviso).toHaveTextContent('No se pudo cargar la lista')
    expect(aviso).toHaveTextContent('El servidor tuvo un problema.')

    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(alReintentar).toHaveBeenCalledTimes(1)
  })

  it('un error que no es de la API da el mensaje genérico en español', () => {
    renderConAplicacion(<ErrorDeCarga titulo="Falló" error={new Error('boom')} alReintentar={vi.fn()} />)
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo completar la operación. Inténtalo de nuevo.')
    expect(screen.getByRole('alert')).not.toHaveTextContent('boom')
  })

  it('con «tactil», «Reintentar» mide al menos 44 px de alto; sin él, el tamaño de siempre', () => {
    const { unmount } = renderConAplicacion(
      <ErrorDeCarga titulo="Falló" error={new Error('x')} alReintentar={vi.fn()} tactil />,
    )
    expect(screen.getByRole('button', { name: 'Reintentar' }).className).toMatch(/min-h-11/)
    unmount()

    renderConAplicacion(<ErrorDeCarga titulo="Falló" error={new Error('x')} alReintentar={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Reintentar' }).className).not.toMatch(/min-h-11/)
  })

  it('«Reintentar» se deshabilita mientras se vuelve a pedir', () => {
    renderConAplicacion(<ErrorDeCarga titulo="Falló" error={new Error('x')} alReintentar={vi.fn()} reintentando />)
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeDisabled()
  })

  it('un 429 se explica como una espera, igual que en los formularios', () => {
    const error = new ApiError(429, 'demasiados_intentos', 'x', undefined, { reintentar_en_segundos: 20 })
    renderConAplicacion(<ErrorDeCarga titulo="Falló" error={error} alReintentar={vi.fn()} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Demasiados intentos. Vuelve a intentarlo en 20 segundos.')
  })
})
