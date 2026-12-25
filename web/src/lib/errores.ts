/**
 * Traduce un error del servidor a los campos de un formulario de react-hook-form.
 * Es genérico: lo usan TODOS los formularios de la aplicación (Usuarios, Zonas…).
 *
 *  - 422 `validacion`            → `campos` a cada campo (`setError`). Incluye la
 *    contraseña actual incorrecta (`campos.clave_actual`) y la clave que rechaza
 *    `ValidarNueva` (`campos.clave` o `campos.clave_nueva`, según el endpoint).
 *  - 409 con código propio de un campo (`correo_duplicado`, `descripcion_duplicada`…)
 *    → ese campo; el módulo lo indica en `porCodigo`.
 *  - 429 `demasiados_intentos`   → mensaje de espera con los segundos que indica
 *    el servidor en `extra.reintentar_en_segundos`.
 *  - cualquier otro (409 de regla de negocio como `ultimo_administrador`, 404, 5xx,
 *    sin conexión…) → su mensaje, tal cual, para mostrar en un `Alert`.
 *
 * Tras asignar los errores lleva el foco al PRIMER campo con error (en el orden
 * en que aparecen en pantalla) para que quien usa teclado o lector de pantalla
 * llegue directo al problema. Un campo de `campos` que el formulario no tiene NO se
 * pierde: va al aviso general.
 */
import type { FieldPath, FieldValues, UseFormReturn } from 'react-hook-form'
import { formatearEspera, segundosDeEspera } from '@/features/auth/espera'
import { ApiError, mensajeDeError } from '@/lib/api'

/**
 * Como `mensajeDeError`, pero un 429 `demasiados_intentos` se explica como una
 * espera («Vuelve a intentarlo en 45 segundos») si el servidor dijo cuánto.
 */
export function textoDeError(error: unknown): string {
  if (error instanceof ApiError && error.codigo === 'demasiados_intentos') {
    // Mismo formato de espera que el Login («45 segundos», «2 minutos y 5 segundos»).
    const segundos = segundosDeEspera(error.extra)
    if (segundos !== null) {
      return `Demasiados intentos. Vuelve a intentarlo en ${formatearEspera(segundos)}.`
    }
  }
  return mensajeDeError(error)
}

export interface OpcionesErrorServidor<T extends FieldValues> {
  /** Campos del formulario en el orden en que se ven. */
  campos: readonly FieldPath<T>[]
  /** Nombres de campo del servidor que se muestran en otro campo (`clave_nueva` → `clave`). */
  alias?: Readonly<Record<string, FieldPath<T>>>
  /** Códigos de error que pertenecen a un campo (`correo_duplicado` → `correo`). */
  porCodigo?: Readonly<Record<string, FieldPath<T>>>
}

/**
 * Aplica el error a los campos y devuelve el texto que NO pudo asignarse a un
 * campo (para un `Alert`), o `null` si todo quedó en sus campos.
 */
export function aplicarErrorDeServidor<T extends FieldValues>(
  error: unknown,
  formulario: UseFormReturn<T>,
  opciones: OpcionesErrorServidor<T>,
): string | null {
  if (!(error instanceof ApiError)) return textoDeError(error)

  const asignados = new Set<FieldPath<T>>()
  const sueltos: string[] = []

  const asignar = (campo: FieldPath<T>, mensaje: string) => {
    formulario.setError(campo, { type: 'server', message: mensaje })
    asignados.add(campo)
  }

  const campoDelCodigo = opciones.porCodigo?.[error.codigo]
  if (campoDelCodigo !== undefined) asignar(campoDelCodigo, error.mensaje)

  if (error.campos !== undefined) {
    for (const [clave, mensaje] of Object.entries(error.campos)) {
      const campo = opciones.alias?.[clave] ?? opciones.campos.find((c) => c === clave)
      if (campo !== undefined) asignar(campo, mensaje)
      else sueltos.push(mensaje)
    }
  }

  const primero = opciones.campos.find((c) => asignados.has(c))
  if (primero !== undefined) formulario.setFocus(primero)

  if (asignados.size === 0 && sueltos.length === 0) return textoDeError(error)
  return sueltos.length > 0 ? sueltos.join(' ') : null
}
