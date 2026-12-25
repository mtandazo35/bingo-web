import { apiFetch } from '@/lib/api'
import type { Direccion, Lista, Pagina } from '@/lib/listas'
import type { Cambio, DatosPersonales, DatosUsuario, Rol, Usuario } from './tipos'

const BASE = '/api/usuarios'

export const ESTADOS = ['activos', 'inactivos', 'todos'] as const
export const ORDENES = ['nombre', 'correo', 'rol', 'creado_en'] as const

export interface FiltrosUsuarios {
  q: string
  estado: (typeof ESTADOS)[number]
  /** 0 = todos los roles. */
  rol: number
  orden: (typeof ORDENES)[number]
  dir: Direccion
  pagina: number
  tamano: number
}

export function listarUsuarios(f: FiltrosUsuarios, signal?: AbortSignal) {
  const p = new URLSearchParams({
    estado: f.estado, orden: f.orden, dir: f.dir, page: String(f.pagina), page_size: String(f.tamano),
  })
  if (f.q !== '') p.set('q', f.q)
  if (f.rol !== 0) p.set('rol', String(f.rol))
  return apiFetch<Pagina<Usuario>>(`${BASE}?${p}`, { signal })
}
export const leerUsuario = (id: number, signal?: AbortSignal) => apiFetch<Usuario>(`${BASE}/${id}`, { signal })
export const crearUsuario = (cuerpo: DatosUsuario & { clave: string }) =>
  apiFetch<Usuario>(BASE, { method: 'POST', cuerpo })
export const editarUsuario = (id: number, cuerpo: DatosUsuario) =>
  apiFetch<Usuario>(`${BASE}/${id}`, { method: 'PUT', cuerpo })
export const activarUsuario = (id: number, activo: boolean) =>
  apiFetch<Usuario>(`${BASE}/${id}/${activo ? 'restaurar' : 'desactivar'}`, { method: 'POST' })
export const fijarClave = (id: number, clave: string) =>
  apiFetch<void>(`${BASE}/${id}/clave`, { method: 'POST', cuerpo: { clave } })
export const leerHistorial = (id: number, pagina: number, tamano: number, signal?: AbortSignal) =>
  apiFetch<Pagina<Cambio>>(`${BASE}/${id}/historial?page=${pagina}&page_size=${tamano}`, { signal })
export const listarRoles = (signal?: AbortSignal) => apiFetch<Lista<Rol>>('/api/roles', { signal })
export const guardarRol = (id: number | null, cuerpo: { nombre: string; permisos: string[] }) =>
  apiFetch<Rol>(id === null ? '/api/roles' : `/api/roles/${id}`, { method: id === null ? 'POST' : 'PUT', cuerpo })
export const eliminarRol = (id: number) => apiFetch<void>(`/api/roles/${id}`, { method: 'DELETE' })

export const leerPerfil = (signal?: AbortSignal) => apiFetch<Usuario>('/api/perfil', { signal })
export const editarPerfil = (cuerpo: DatosPersonales) => apiFetch<Usuario>('/api/perfil', { method: 'PUT', cuerpo })
export const cambiarClave = (clave_actual: string, clave_nueva: string) =>
  apiFetch<void>('/api/perfil/clave', { method: 'POST', cuerpo: { clave_actual, clave_nueva } })
