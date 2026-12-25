/** Tipos de `/api/usuarios`, `/api/roles` y `/api/perfil` (docs/modulos/usuarios.md). */

export interface DatosPersonales {
  nombre: string
  apellido: string
  telefono: string
  direccion: string
}

export interface DatosUsuario extends DatosPersonales {
  correo: string
  rol: number
}

export interface Usuario extends DatosUsuario {
  id: number
  rol_nombre: string
  activo: boolean
  creado_en: string
}

export interface Rol {
  id: number
  nombre: string
  permisos: string[]
  /** El Administrador: no se edita ni se elimina. */
  fijo: boolean
  usuarios: number
}

export interface Cambio {
  id: number
  actor_id: number | null
  /** Vacío si lo hizo el sistema. */
  actor_nombre: string
  accion: string
  detalle: { cambios?: Record<string, { antes: unknown; despues: unknown }> } | null
  ip: string
  creado_en: string
}
