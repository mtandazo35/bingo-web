import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { ModalDeAlta, type TamanoDeModal } from './ModalDeAlta'

function pintar({
  sucio = false,
  tamano,
  alDescartar,
}: { sucio?: boolean; tamano?: TamanoDeModal; alDescartar?: () => void } = {}) {
  const router = createMemoryRouter(
    [
      { path: '/ejemplos', element: <h1>Lista de ejemplos</h1> },
      {
        path: '/ejemplos/nuevo',
        element: (
          <ModalDeAlta
            titulo="Nuevo ejemplo"
            descripcion="Campos obligatorios"
            volverA="/ejemplos"
            sucio={sucio}
            tamano={tamano}
            alDescartar={alDescartar}
          >
            <label>
              Nombre <input />
            </label>
          </ModalDeAlta>
        ),
      },
    ],
    { initialEntries: ['/ejemplos/nuevo'] },
  )
  render(<RouterProvider router={router} />)
  return router
}

describe('ModalDeAlta', () => {
  it('abre un diálogo con su título, la descripción, el contenido y el título de la pestaña', () => {
    pintar()
    const dialogo = screen.getByRole('dialog', { name: 'Nuevo ejemplo' })
    expect(within(dialogo).getByText('Campos obligatorios')).toBeInTheDocument()
    expect(within(dialogo).getByLabelText('Nombre')).toBeInTheDocument()
    expect(document.title).toContain('Nuevo ejemplo')
  })

  it('sin cambios, cerrar con la X vuelve a la lista', async () => {
    const router = pintar()
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(router.state.location.pathname).toBe('/ejemplos')
    expect(screen.getByRole('heading', { name: 'Lista de ejemplos' })).toBeInTheDocument()
  })

  it('con cambios, Escape pregunta; «Seguir editando» se queda y «Descartar y salir» vuelve', async () => {
    const router = pintar({ sucio: true })
    await userEvent.keyboard('{Escape}')
    const pregunta = await screen.findByRole('alertdialog', { name: '¿Descartar los cambios?' })
    await userEvent.click(within(pregunta).getByRole('button', { name: 'Seguir editando' }))
    expect(router.state.location.pathname).toBe('/ejemplos/nuevo')
    expect(screen.getByRole('dialog', { name: 'Nuevo ejemplo' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Descartar y salir' }),
    )
    expect(router.state.location.pathname).toBe('/ejemplos')
  })

  it('«Descartar y salir» avisa con alDescartar (borrar el borrador); «Seguir editando» no', async () => {
    const alDescartar = vi.fn()
    pintar({ sucio: true, alDescartar })
    await userEvent.keyboard('{Escape}')
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Seguir editando' }),
    )
    expect(alDescartar).not.toHaveBeenCalled()
    await userEvent.keyboard('{Escape}')
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Descartar y salir' }),
    )
    expect(alDescartar).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['mediano', 'sm:max-w-2xl'],
    ['grande', 'sm:max-w-4xl'],
  ] as const)('el tamaño %s fija su ancho máximo', (tamano, clase) => {
    pintar({ tamano })
    expect(screen.getByRole('dialog', { name: 'Nuevo ejemplo' })).toHaveClass(clase)
  })

  it('el tamaño «completo» ocupa casi todo el ancho disponible', () => {
    pintar({ tamano: 'completo' })
    const dialogo = screen.getByRole('dialog', { name: 'Nuevo ejemplo' })
    expect(dialogo.className).toContain('sm:max-w-[min(72rem,calc(100%-4rem))]')
  })
})
