import type { Me } from '@/features/auth/contract'

/**
 * Personas de prueba, con los permisos tal como los devuelve el servidor (catálogo de `api/internal/authz`,
 * ordenados por texto). Cuando un sistema añade roles o permisos, los añade aquí y en `fixtures.test.ts`.
 *
 *  - Administrador: todos los permisos.
 *  - Operador: prepara los bingos y sus hojas; no gestiona usuarios.
 *
 * Datos inventados (dominio `.test`).
 */
export const PERMISOS_ADMINISTRADOR = ['auditoria:ver', 'eventos:eliminar', 'eventos:gestionar', 'eventos:jugar', 'eventos:ver', 'sistema:actualizar', 'usuarios:gestionar'] as const

export const PERMISOS_OPERADOR = ['eventos:eliminar', 'eventos:gestionar', 'eventos:jugar', 'eventos:ver'] as const

/** Crea un `Me` válido; lo que se pase sustituye a los valores del Administrador de prueba. */
export function crearMe(parcial: Partial<Me> = {}): Me {
  return {
    id: 1,
    nombre: 'Ana',
    apellido: 'Pérez',
    correo: 'ana@ejemplo.test',
    rol: 1,
    rol_nombre: 'Administrador',
    permisos: [...PERMISOS_ADMINISTRADOR],
    ...parcial,
  }
}

export const meAdministrador: Me = crearMe()

export const meOperador: Me = crearMe({
  id: 2,
  nombre: 'Luis',
  apellido: 'Gómez',
  correo: 'luis@ejemplo.test',
  rol: 2,
  rol_nombre: 'Operador',
  permisos: [...PERMISOS_OPERADOR],
})
