/**
 * CONTRATO DE SESIÓN (CONGELADO).
 *
 * Tipos, contexto y hook que comparten TODAS las funcionalidades. Lo escribe la
 * fundación; nadie más lo edita (ver `docs/contrato.md` sección 7). Si hace falta
 * algo distinto, se pide al orquestador en el informe.
 *
 * Los tipos reproducen el objeto `Me` de `docs/modulos/usuarios.md` sección 4 (lo mismo que `auth.Me` en Go).
 * El proveedor real (`AuthProvider`, con el login) llega con el módulo de Usuarios.
 */
import { createContext, useContext } from 'react'

/** Id del rol (catálogo `authz` de la API): 1 = Administrador, 2 = Operador; cada sistema añade los suyos. */
export type RolId = number

/** Usuario autenticado, tal como lo devuelve `GET /api/auth/me`. */
export interface Me {
  id: number
  nombre: string
  apellido: string
  correo: string
  rol: RolId
  rol_nombre: string
  /** Permisos del rol, p. ej. `usuarios:gestionar`, `auditoria:ver`. */
  permisos: string[]
}

export type EstadoAuth = 'cargando' | 'autenticado' | 'anonimo'

export interface AuthContextValue {
  estado: EstadoAuth
  /** `null` mientras se carga o si no hay sesión. */
  usuario: Me | null
  // Se declaran como propiedades (no como métodos) para poder desestructurarlas
  // —`const { login } = useAuth()`— sin que ESLint avise de `unbound-method`.
  /** Inicia sesión. Lanza `ApiError` si falla (credenciales, bloqueo, validación…). */
  login: (correo: string, clave: string) => Promise<void>
  /** Cierra la sesión en el servidor y pasa a anónimo. */
  logout: () => Promise<void>
  /** Vuelve a pedir `GET /api/auth/me` (p. ej. tras editar el propio perfil). */
  refrescar: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

/** Acceso a la sesión. Solo puede usarse dentro de `<AuthProvider>`. */
export function useAuth(): AuthContextValue {
  const valor = useContext(AuthContext)
  if (valor === null) {
    throw new Error('useAuth debe usarse dentro de <AuthProvider>.')
  }
  return valor
}

/** `true` si hay usuario y su lista de permisos incluye `permiso` (coincidencia exacta). */
export function tienePermiso(usuario: Me | null, permiso: string): boolean {
  if (usuario === null) return false
  return usuario.permisos.includes(permiso)
}
