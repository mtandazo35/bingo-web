/** Piezas de `EncabezadoDeFicha` que usan también otras fichas (aparte para que el refresco rápido funcione). */

/** Clase del enlace «Volver a …» de las fichas: gris, con objetivo táctil de 44 px. */
export const CLASE_VOLVER =
  'inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground pointer-coarse:min-h-11'

/** Hasta dos iniciales en mayúscula: la primera letra de las dos primeras palabras que empiezan con letra o número. */
export function inicialesDe(nombre: string): string {
  return nombre
    .trim()
    .split(/\s+/)
    .map((palabra) => Array.from(palabra)[0] ?? '')
    .filter((letra) => /[\p{L}\p{N}]/u.test(letra))
    .slice(0, 2)
    .join('')
    .toLocaleUpperCase('es')
}
