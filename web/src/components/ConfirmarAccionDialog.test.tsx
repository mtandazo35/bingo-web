import { useState } from 'react'
import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import { crearPuerta, renderizarPantalla } from '@/test/soporte'
import { ConfirmarAccionDialog, type ConfirmarAccionDialogProps } from './ConfirmarAccionDialog'

type Props = Omit<ConfirmarAccionDialogProps, 'alCerrar'> & { alCerrar?: () => void }

/** Monta el diálogo como lo hace una pantalla: solo mientras está abierto. */
function Anfitrion({ alCerrar, ...resto }: Props) {
  const [abierto, setAbierto] = useState(true)
  if (!abierto) return <p>Diálogo cerrado</p>
  return (
    <ConfirmarAccionDialog
      {...resto}
      alCerrar={() => {
        setAbierto(false)
        alCerrar?.()
      }}
    />
  )
}

function base(parcial: Partial<Props> = {}): Props {
  return {
    titulo: '¿Desactivar el ejemplo “Alfa”?',
    descripcion: 'Dejará de ofrecerse al crear registros nuevos.',
    textoConfirmar: 'Desactivar',
    textoEnCurso: 'Desactivando…',
    ejecutar: () => Promise.resolve(),
    textoExito: 'Ejemplo desactivado: Alfa.',
    ...parcial,
  }
}

describe('ConfirmarAccionDialog', () => {
  it('es un alertdialog con título y descripción; cancelar no llama al servidor', async () => {
    const ejecutar = vi.fn(() => Promise.resolve())
    const alCerrar = vi.fn()
    const { user } = renderizarPantalla(<Anfitrion {...base({ ejecutar, alCerrar })} />)

    const dialogo = await screen.findByRole('alertdialog', { name: '¿Desactivar el ejemplo “Alfa”?' })
    expect(dialogo).toHaveAccessibleDescription('Dejará de ofrecerse al crear registros nuevos.')

    await user.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))

    expect(alCerrar).toHaveBeenCalledTimes(1)
    expect(ejecutar).not.toHaveBeenCalled()
    expect(screen.getByText('Diálogo cerrado')).toBeInTheDocument()
  })

  it('al confirmar ejecuta, avisa del éxito y se cierra', async () => {
    const ejecutar = vi.fn(() => Promise.resolve())
    const alCerrar = vi.fn()
    const { user } = renderizarPantalla(<Anfitrion {...base({ ejecutar, alCerrar })} />)

    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Desactivar' }))

    expect(await screen.findByText('Ejemplo desactivado: Alfa.')).toBeInTheDocument()
    expect(ejecutar).toHaveBeenCalledTimes(1)
    expect(alCerrar).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('mientras el servidor responde: botones deshabilitados, «en curso» y NO se puede cerrar (Escape)', async () => {
    const puerta = crearPuerta()
    const ejecutar = vi.fn(async () => {
      await puerta.cerrada
    })
    const alCerrar = vi.fn()
    const { user } = renderizarPantalla(<Anfitrion {...base({ ejecutar, alCerrar })} />)
    const dialogo = await screen.findByRole('alertdialog')

    await user.click(within(dialogo).getByRole('button', { name: 'Desactivar' }))

    expect(await within(dialogo).findByRole('button', { name: 'Desactivando…' })).toBeDisabled()
    expect(within(dialogo).getByRole('button', { name: 'Cancelar' })).toBeDisabled()
    await user.keyboard('{Escape}')
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    expect(alCerrar).not.toHaveBeenCalled()

    // El servidor responde cuando la prueba lo decide, no cuando pasa el tiempo.
    puerta.abrir()
    await screen.findByText('Ejemplo desactivado: Alfa.')
    expect(ejecutar).toHaveBeenCalledTimes(1)
    expect(alCerrar).toHaveBeenCalledTimes(1)
  })

  it('si el servidor rechaza, el motivo sale DENTRO, el diálogo sigue abierto y reintentar limpia', async () => {
    let intento = 0
    const ejecutar = vi.fn(() => {
      intento += 1
      return intento === 1
        ? Promise.reject(new ApiError(409, 'regla_de_negocio', 'No se puede desactivar el último ejemplo activo.'))
        : Promise.resolve()
    })
    const alCerrar = vi.fn()
    const { user } = renderizarPantalla(<Anfitrion {...base({ ejecutar, alCerrar })} />)
    const dialogo = await screen.findByRole('alertdialog')

    await user.click(within(dialogo).getByRole('button', { name: 'Desactivar' }))

    expect(await within(dialogo).findByRole('alert')).toHaveTextContent(
      'No se puede desactivar el último ejemplo activo.',
    )
    expect(alCerrar).not.toHaveBeenCalled()
    expect(screen.queryByText('Ejemplo desactivado: Alfa.')).not.toBeInTheDocument()
    // Los botones vuelven a estar disponibles.
    expect(within(dialogo).getByRole('button', { name: 'Desactivar' })).toBeEnabled()
    expect(within(dialogo).getByRole('button', { name: 'Cancelar' })).toBeEnabled()

    await user.click(within(dialogo).getByRole('button', { name: 'Desactivar' }))
    expect(await screen.findByText('Ejemplo desactivado: Alfa.')).toBeInTheDocument()
    expect(ejecutar).toHaveBeenCalledTimes(2)
    expect(alCerrar).toHaveBeenCalledTimes(1)
  })

  it('un error que no es de la API da el mensaje genérico, sin filtrar el detalle', async () => {
    const ejecutar = vi.fn(() => Promise.reject(new Error('detalle interno secreto')))
    const { user } = renderizarPantalla(<Anfitrion {...base({ ejecutar })} />)
    const dialogo = await screen.findByRole('alertdialog')
    await user.click(within(dialogo).getByRole('button', { name: 'Desactivar' }))
    const aviso = await within(dialogo).findByRole('alert')
    expect(aviso).toHaveTextContent('No se pudo completar la operación. Inténtalo de nuevo.')
    expect(aviso).not.toHaveTextContent('secreto')
  })

  it('un 429 se explica como una espera', async () => {
    const ejecutar = vi.fn(() =>
      Promise.reject(new ApiError(429, 'demasiados_intentos', 'x', undefined, { reintentar_en_segundos: 30 })),
    )
    const { user } = renderizarPantalla(<Anfitrion {...base({ ejecutar })} />)
    const dialogo = await screen.findByRole('alertdialog')
    await user.click(within(dialogo).getByRole('button', { name: 'Desactivar' }))
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent(
      'Demasiados intentos. Vuelve a intentarlo en 30 segundos.',
    )
  })

  it('explicarError sustituye la explicación por defecto', async () => {
    const ejecutar = vi.fn(() => Promise.reject(new ApiError(409, 'x', 'Mensaje del servidor.')))
    const { user } = renderizarPantalla(
      <Anfitrion {...base({ ejecutar, explicarError: (e) => `Propia: ${e instanceof ApiError ? e.codigo : '?'}` })} />,
    )
    const dialogo = await screen.findByRole('alertdialog')
    await user.click(within(dialogo).getByRole('button', { name: 'Desactivar' }))
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('Propia: x')
  })

  it('al cerrarse devuelve el foco al control que lo abrió', async () => {
    const devolverFoco = vi.fn()
    const { user } = renderizarPantalla(<Anfitrion {...base({ devolverFoco })} />)
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(devolverFoco).toHaveBeenCalled())
  })

  it('con `destructiva` el botón de confirmar es el rojo del tema', async () => {
    renderizarPantalla(<Anfitrion {...base({ destructiva: true })} />)
    const dialogo = await screen.findByRole('alertdialog')

    expect(within(dialogo).getByRole('button', { name: 'Desactivar' }).className).toMatch(/destructive/)
  })

  it('muestra el `detalle` bajo la descripción', async () => {
    renderizarPantalla(<Anfitrion {...base({ detalle: <p>Afecta a dos registros.</p> })} />)
    const dialogo = await screen.findByRole('alertdialog')

    expect(within(dialogo).getByText('Afecta a dos registros.')).toBeInTheDocument()
  })
})
