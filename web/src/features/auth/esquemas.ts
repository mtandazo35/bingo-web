/**
 * Esquema del formulario de acceso (`docs/modulos/usuarios.md` sección 4: `{ correo, clave }`).
 */
import { z } from 'zod'

/** Máximo de caracteres del correo; es el mismo que exige el servidor (`maxCorreo`). */
export const MAX_CORREO = 100

/**
 * Formulario de inicio de sesión.
 *
 *  - `correo`: obligatorio (tras recortar espacios) y de hasta 100 caracteres, que es lo que exige el servidor.
 *    NO se valida el formato a propósito: el servidor solo lo compara (sin distinguir mayúsculas) y un filtro más
 *    estricto en el cliente impediría entrar a una cuenta válida sin que la petición llegara al servidor. Los
 *    caracteres se cuentan como los cuenta el servidor (por carácter, no por unidad UTF-16).
 *  - `clave`: obligatoria. NO se recorta ni se valida más: es lo que se tecleó, y el servidor decide si es
 *    correcta (en el acceso no se revelan reglas de claves).
 */
export const esquemaLogin = z.object({
  correo: z
    .string()
    .trim()
    .min(1, 'Escribe tu correo electrónico.')
    .refine((correo) => [...correo].length <= MAX_CORREO, {
      message: `El correo es demasiado largo (máximo ${MAX_CORREO} caracteres).`,
    }),
  clave: z.string().min(1, 'Escribe tu contraseña.'),
})

export type ValoresLogin = z.infer<typeof esquemaLogin>

/** Campos del formulario que el servidor puede señalar en un 422 `validacion`. */
export const CAMPOS_LOGIN = ['correo', 'clave'] as const satisfies readonly (keyof ValoresLogin)[]
