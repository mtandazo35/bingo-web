import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { meAdministrador, meOperador } from '@/test/fixtures'
import { AuthContext, tienePermiso, useAuth, type AuthContextValue } from './contract'

describe('tienePermiso', () => {
  it('es falso sin usuario', () => {
    expect(tienePermiso(null, 'usuarios:gestionar')).toBe(false)
  })

  it('es verdadero cuando el permiso está en la lista', () => {
    expect(tienePermiso(meAdministrador, 'usuarios:gestionar')).toBe(true)
    expect(tienePermiso(meAdministrador, 'auditoria:ver')).toBe(true)
  })

  it('es falso cuando el rol no tiene el permiso (sección 2 de usuarios.md)', () => {
    expect(tienePermiso(meOperador, 'usuarios:gestionar')).toBe(false)
    expect(tienePermiso(meOperador, 'auditoria:ver')).toBe(false)
  })

  it('exige coincidencia exacta (no por prefijo ni por mayúsculas)', () => {
    expect(tienePermiso(meAdministrador, 'usuarios')).toBe(false)
    expect(tienePermiso(meAdministrador, 'USUARIOS:GESTIONAR')).toBe(false)
    expect(tienePermiso(meAdministrador, '')).toBe(false)
  })

  it('no se deja engañar por el rol: solo cuenta la lista de permisos', () => {
    expect(tienePermiso({ ...meOperador, rol: 1 }, 'usuarios:gestionar')).toBe(false)
  })
})

describe('useAuth', () => {
  it('lanza un error claro fuera del proveedor', () => {
    expect(() => renderHook(() => useAuth())).toThrow(/dentro de <AuthProvider>/)
  })

  it('devuelve el valor del contexto dentro del proveedor', () => {
    const valor: AuthContextValue = {
      estado: 'autenticado',
      usuario: meAdministrador,
      login: () => Promise.resolve(),
      logout: () => Promise.resolve(),
      refrescar: () => Promise.resolve(),
    }
    const envoltorio = ({ children }: { children: ReactNode }) => (
      <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
    )

    const { result } = renderHook(() => useAuth(), { wrapper: envoltorio })

    expect(result.current).toBe(valor)
  })
})
