/**
 * «En uso»: el servidor rechaza eliminar (o desactivar) un registro que otros usan con
 * un 409 `<modulo>_en_uso` y el recuento de lo que lo usa en `uso`
 * (docs/modulos/decisiones-tanda-2.md §2):
 *
 *   { "error": { "codigo": "zona_en_uso", "mensaje": "…",
 *                "uso": { "rangos_ip": 2, "contratos": 87 } } }
 *
 * Estas funciones leen ese `uso` con cuidado (viene del servidor, pero la interfaz no se
 * fía de la forma) y lo convierten en frases para que la persona sepa QUÉ lo usa.
 */
import { ApiError } from '@/lib/api'

/** Recuento de lo que usa un registro, por tabla o módulo: `{ rangos_ip: 2, contratos: 87 }`. */
export type Uso = Readonly<Record<string, number>>

/** Nombre en singular y plural de cada clave de `uso`: `{ rangos_ip: ['rango IP', 'rangos IP'] }`. */
export type EtiquetasDeUso = Readonly<Record<string, readonly [singular: string, plural: string]>>

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor)
}

/** `true` si el error es un 409 cuyo código termina en `_en_uso`. */
export function esErrorEnUso(error: unknown): boolean {
  return error instanceof ApiError && error.status === 409 && error.codigo.endsWith('_en_uso')
}

/**
 * El `uso` de un 409, o `null` si no hay: otro error, sin `uso`, con la forma equivocada
 * o con todo a cero. Solo se conservan los recuentos positivos y enteros (un valor
 * negativo, decimal, infinito o que no sea un número no explica nada y se descarta).
 */
export function usoDeError(error: unknown): Uso | null {
  if (!(error instanceof ApiError) || error.status !== 409) return null
  const crudo = error.extra?.uso
  if (!esObjeto(crudo)) return null
  const uso: Record<string, number> = {}
  for (const [clave, valor] of Object.entries(crudo)) {
    if (typeof valor === 'number' && Number.isFinite(valor) && valor >= 1) uso[clave] = Math.floor(valor)
  }
  return Object.keys(uso).length > 0 ? uso : null
}

/**
 * Frases del recuento, en el orden de `uso`: «2 rangos IP», «1 contrato». Una clave sin
 * etiqueta se muestra con su nombre (`rangos_ip` → «rangos ip»), nunca se oculta.
 */
export function describirUso(uso: Uso, etiquetas: EtiquetasDeUso = {}): string[] {
  return Object.entries(uso).map(([clave, cantidad]) => {
    const etiqueta = etiquetas[clave]
    const texto = etiqueta === undefined ? clave.replaceAll('_', ' ') : cantidad === 1 ? etiqueta[0] : etiqueta[1]
    return `${cantidad.toLocaleString('es')} ${texto}`
  })
}
