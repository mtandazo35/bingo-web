import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import { BuscadorConLista, type ConsultaDeBusqueda } from './BuscadorConLista'

interface Persona {
  id: number
  nombre: string
}

const PERSONAS: readonly Persona[] = [
  { id: 1, nombre: 'Ana' },
  { id: 2, nombre: 'Ana María' },
  { id: 3, nombre: 'Luis (inactivo)' },
]

function consultaCon(parcial: Partial<ConsultaDeBusqueda<Persona>> = {}): ConsultaDeBusqueda<Persona> {
  return { items: PERSONAS, cargando: false, error: null, reintentar: vi.fn(), ...parcial }
}

interface Props {
  consulta?: ConsultaDeBusqueda<Persona>
  pendiente?: boolean
  alElegir?: (persona: Persona) => void
  alSalir?: () => void
  alEnviar?: () => void
}

/** El buscador controlado como lo usa un formulario: el texto vive fuera, en el estado de quien lo monta. */
function Anfitrion({ consulta = consultaCon(), pendiente = false, alElegir = vi.fn(), alSalir, alEnviar }: Props) {
  const [texto, setTexto] = useState('')
  return (
    <form
      onSubmit={(evento) => {
        evento.preventDefault()
        alEnviar?.()
      }}
    >
      <BuscadorConLista<Persona>
        etiqueta="Persona"
        ayuda="Escribe al menos 2 letras."
        placeholder="Buscar persona"
        texto={texto}
        alCambiarTexto={setTexto}
        minimo={2}
        pendiente={pendiente}
        consulta={consulta}
        aOpcion={(p) => ({ clave: p.id, contenido: <span>{p.nombre}</span>, deshabilitada: p.id === 3 })}
        alElegir={alElegir}
        mensajeSinResultados="Ninguna persona coincide."
        alSalir={alSalir}
      />
    </form>
  )
}

const campo = () => screen.getByRole('combobox', { name: 'Persona' })

function pintar(props: Props = {}) {
  return { user: userEvent.setup(), ...render(<Anfitrion {...props} />) }
}

describe('BuscadorConLista', () => {
  it('es un combobox con etiqueta, ayuda asociada y la lista cerrada', () => {
    pintar()

    expect(campo()).toHaveAttribute('aria-expanded', 'false')
    expect(campo()).toHaveAttribute('aria-autocomplete', 'list')
    expect(campo()).toHaveAccessibleDescription('Escribe al menos 2 letras.')
    expect(campo()).toHaveAttribute('placeholder', 'Buscar persona')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('con menos caracteres que el mínimo no se abre la lista', async () => {
    const { user } = pintar()

    await user.type(campo(), 'A')

    expect(campo()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('option')).not.toBeInTheDocument()
  })

  it('con el mínimo de caracteres muestra los resultados y los anuncia (role="status")', async () => {
    const { user } = pintar()

    await user.type(campo(), 'An')

    expect(campo()).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Ana', 'Ana María', 'Luis (inactivo)'])
    expect(screen.getByRole('status')).toHaveTextContent('3 resultados.')
  })

  it('con un solo resultado lo dice en singular', async () => {
    const { user } = pintar({ consulta: consultaCon({ items: [PERSONAS[0]] }) })

    await user.type(campo(), 'An')

    expect(screen.getByRole('status')).toHaveTextContent('1 resultado.')
  })

  it('mientras busca dice «Buscando…» y no ofrece opciones', async () => {
    const { user } = pintar({ consulta: consultaCon({ cargando: true }) })

    await user.type(campo(), 'An')

    expect(screen.getAllByText('Buscando…').length).toBeGreaterThan(0)
    // La lista anterior se esconde mientras llega la nueva (con CSS: la clase `hidden`).
    expect(screen.getByRole('listbox')).toHaveClass('hidden')
  })

  it('con una pausa pendiente antes de consultar también dice «Buscando…»', async () => {
    const { user } = pintar({ pendiente: true })

    await user.type(campo(), 'An')

    expect(screen.getByRole('status')).toHaveTextContent('Buscando…')
  })

  it('sin resultados lo dice con texto, en la lista y para lectores de pantalla', async () => {
    const { user } = pintar({ consulta: consultaCon({ items: [] }) })

    await user.type(campo(), 'zz')

    expect(screen.getAllByText('Ninguna persona coincide.')).toHaveLength(2)
    expect(screen.queryByRole('option')).not.toBeInTheDocument()
  })

  it('si falla la consulta muestra el mensaje y «Reintentar» la vuelve a pedir', async () => {
    const reintentar = vi.fn()
    const error = new ApiError(500, 'error_interno', 'El servidor tuvo un problema.')
    const { user } = pintar({ consulta: consultaCon({ items: undefined, error, reintentar }) })

    await user.type(campo(), 'An')

    const aviso = screen.getByRole('alert')
    expect(aviso).toHaveTextContent('El servidor tuvo un problema.')
    expect(screen.getByRole('status')).toHaveTextContent('No se pudo buscar.')
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(reintentar).toHaveBeenCalledTimes(1)
  })

  it('con el teclado: ↓ marca la opción activa, Intro la elige y la lista se cierra', async () => {
    const alElegir = vi.fn()
    const { user } = pintar({ alElegir })
    await user.type(campo(), 'An')

    await user.keyboard('{ArrowDown}')
    const [primera, segunda] = screen.getAllByRole('option')
    expect(primera).toHaveAttribute('aria-selected', 'true')
    expect(campo()).toHaveAttribute('aria-activedescendant', primera.id)

    await user.keyboard('{ArrowDown}')
    expect(segunda).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{ArrowUp}')
    expect(primera).toHaveAttribute('aria-selected', 'true')

    await user.keyboard('{Enter}')

    expect(alElegir).toHaveBeenCalledWith(PERSONAS[0])
    expect(campo()).toHaveAttribute('aria-expanded', 'false')
  })

  it('Intro nunca envía el formulario desde este campo', async () => {
    const alEnviar = vi.fn()
    const { user } = pintar({ alEnviar })
    await user.type(campo(), 'An{Enter}')

    expect(alEnviar).not.toHaveBeenCalled()
  })

  it('un clic elige la opción', async () => {
    const alElegir = vi.fn()
    const { user } = pintar({ alElegir })
    await user.type(campo(), 'An')

    await user.click(screen.getByRole('option', { name: 'Ana María' }))

    expect(alElegir).toHaveBeenCalledWith(PERSONAS[1])
  })

  it('una opción deshabilitada se ve, con su motivo en el texto, pero no se elige', async () => {
    const alElegir = vi.fn()
    const { user } = pintar({ alElegir })
    await user.type(campo(), 'Lu')

    const opcion = screen.getByRole('option', { name: 'Luis (inactivo)' })
    expect(opcion).toHaveAttribute('aria-disabled', 'true')
    await user.click(opcion)

    expect(alElegir).not.toHaveBeenCalled()
  })

  it('Escape cierra la lista', async () => {
    const { user } = pintar()
    await user.type(campo(), 'An')
    expect(campo()).toHaveAttribute('aria-expanded', 'true')

    await user.keyboard('{Escape}')

    expect(campo()).toHaveAttribute('aria-expanded', 'false')
  })

  it('al salir del campo se cierra la lista y avisa con alSalir', async () => {
    const alSalir = vi.fn()
    const { user } = pintar({ alSalir })
    await user.type(campo(), 'An')

    await user.tab()

    expect(alSalir).toHaveBeenCalledTimes(1)
    expect(campo()).toHaveAttribute('aria-expanded', 'false')
  })

  it('las opciones miden 44 px en pantallas táctiles', async () => {
    const { user } = pintar()
    await user.type(campo(), 'An')

    for (const opcion of screen.getAllByRole('option')) {
      expect(opcion.className).toMatch(/pointer-coarse:min-h-11/)
    }
  })

  it('un texto con marcado se pinta como texto, nunca como HTML', async () => {
    const maliciosa: Persona = { id: 9, nombre: '<img src=x onerror=alert(1)>' }
    const { user } = pintar({ consulta: consultaCon({ items: [maliciosa] }) })

    await user.type(campo(), 'An')

    expect(screen.getByRole('option')).toHaveTextContent('<img src=x onerror=alert(1)>')
    expect(document.querySelector('img')).toBeNull()
  })
})
