import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { meAdministrador, meOperador } from '@/test/fixtures'
import { renderConAplicacion } from '@/test/render'
import { RequirePermission } from './RequirePermission'

describe('RequirePermission', () => {
  it('muestra los hijos cuando la persona tiene el permiso', () => {
    renderConAplicacion(
      <RequirePermission permiso="usuarios:gestionar">
        <p>Área de administración</p>
      </RequirePermission>,
      { usuario: meAdministrador },
    )

    expect(screen.getByText('Área de administración')).toBeInTheDocument()
    expect(screen.queryByText('No tienes permiso para ver esto')).not.toBeInTheDocument()
  })

  it('por defecto muestra la pantalla «sin permiso» (con su h1 y el motivo en texto) cuando falta el permiso', () => {
    renderConAplicacion(
      <RequirePermission permiso="usuarios:gestionar">
        <p>Área de administración</p>
      </RequirePermission>,
      { usuario: meOperador },
    )

    expect(screen.queryByText('Área de administración')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Sin permiso' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('No tienes permiso para ver esto')
    expect(screen.getByRole('alert')).toHaveTextContent('consúltalo con un administrador')
  })

  it('el título de la pestaña dice «Sin permiso»', () => {
    renderConAplicacion(
      <RequirePermission permiso="usuarios:gestionar">
        <p>Área de administración</p>
      </RequirePermission>,
      { usuario: meOperador },
    )

    expect(document.title).toMatch(/^Sin permiso — /)
  })

  it('muestra la pantalla también cuando no hay sesión', () => {
    renderConAplicacion(
      <RequirePermission permiso="usuarios:gestionar">
        <p>Área de administración</p>
      </RequirePermission>,
    )

    expect(screen.queryByText('Área de administración')).not.toBeInTheDocument()
    expect(screen.getByText('No tienes permiso para ver esto')).toBeInTheDocument()
  })

  it('exige el permiso exacto: tener otro no sirve', () => {
    renderConAplicacion(
      <RequirePermission permiso="auditoria:ver">
        <p>Área de auditoría</p>
      </RequirePermission>,
      { usuario: { ...meOperador, permisos: ['usuarios:gestionar'] } },
    )

    expect(screen.queryByText('Área de auditoría')).not.toBeInTheDocument()
  })

  it('usa el contenido alternativo (fallback) cuando se indica', () => {
    renderConAplicacion(
      <RequirePermission permiso="usuarios:gestionar" fallback={<p>Solo para administradores</p>}>
        <p>Área de administración</p>
      </RequirePermission>,
      { usuario: meOperador },
    )

    expect(screen.getByText('Solo para administradores')).toBeInTheDocument()
    expect(screen.queryByText('No tienes permiso para ver esto')).not.toBeInTheDocument()
  })

  it('con fallback={null} oculta el contenido sin mostrar ningún aviso', () => {
    const { container } = renderConAplicacion(
      <RequirePermission permiso="usuarios:gestionar" fallback={null}>
        <p>Área de administración</p>
      </RequirePermission>,
      { usuario: meOperador },
    )

    expect(screen.queryByText('Área de administración')).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(container).toBeEmptyDOMElement()
  })
})
