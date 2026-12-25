/**
 * Lectura defensiva de las respuestas de `/api/auth/login` y `/api/auth/me` (`docs/modulos/usuarios.md`
 * sección 4): `{ "usuario": Me }`.
 *
 * Si el servidor contestara 200 con otra forma, la interfaz no debe romperse más adelante (p. ej.
 * `usuario.nombre.trim()` sobre `undefined`): se trata como un error de respuesta inválida, igual que hace
 * `apiFetch` con un 2xx que no es JSON.
 */
import { z } from 'zod'
import { ApiError } from '@/lib/api'
import type { Me } from './contract'

const esquemaMe = z.object({
  id: z.number().int(),
  nombre: z.string(),
  apellido: z.string(),
  correo: z.string(),
  rol: z.number().int(),
  rol_nombre: z.string(),
  // Go serializa un `[]string` nulo como `null`: se lee como «sin permisos».
  permisos: z
    .array(z.string())
    .nullable()
    .transform((permisos) => permisos ?? []),
})

const esquemaRespuestaSesion = z.object({ usuario: esquemaMe })

const MENSAJE_RESPUESTA_INVALIDA = 'No se pudo completar la operación. Inténtalo de nuevo.'

/** Extrae el `Me` de una respuesta 200. Lanza `ApiError` `respuesta_invalida` si no cuadra. */
export function usuarioDeRespuesta(datos: unknown): Me {
  const resultado = esquemaRespuestaSesion.safeParse(datos)
  if (!resultado.success) {
    throw new ApiError(200, 'respuesta_invalida', MENSAJE_RESPUESTA_INVALIDA)
  }
  return resultado.data.usuario
}
