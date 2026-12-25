/** Cómo dejó cada persona las columnas de una tabla: orden, ocultas y anchos. Se recuerda en este navegador. */

export interface Columnas {
  orden: string[]
  ocultas: string[]
  /** En píxeles. Vacío: cada columna mide su contenido. */
  anchos: Record<string, number>
}

export const ANCHO_MINIMO = 56
const claveDe = (tabla: string) => `bingo-web.columnas.${tabla}`
const textos = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : [])

/** Ajusta lo guardado a las columnas que hoy existen: ignora las que ya no están y pone las nuevas en su sitio. */
export function ajustar(guardado: unknown, ids: readonly string[]): Columnas {
  const g = (typeof guardado === 'object' && guardado !== null ? guardado : {}) as Record<string, unknown>
  const orden = textos(g.orden).filter((id) => ids.includes(id))
  ids.forEach((id, i) => {
    if (!orden.includes(id)) orden.splice(i === 0 ? 0 : orden.indexOf(ids[i - 1]) + 1, 0, id)
  })
  const ocultas = textos(g.ocultas).filter((id) => ids.includes(id))
  const anchos = Object.entries(typeof g.anchos === 'object' && g.anchos !== null ? g.anchos : {})
    .filter((x): x is [string, number] => ids.includes(x[0]) && typeof x[1] === 'number' && x[1] >= ANCHO_MINIMO && x[1] <= 2000)
  // Nunca una tabla sin columnas.
  return { orden, ocultas: ocultas.length === ids.length ? [] : ocultas, anchos: Object.fromEntries(anchos) }
}

/** Pone `id` en el lugar de `destino`: detrás si venía de la izquierda, delante si venía de la derecha. */
export function mover(orden: readonly string[], id: string, destino: string): string[] {
  const j = orden.indexOf(destino)
  if (!orden.includes(id) || j < 0) return [...orden]
  const resto = orden.filter((x) => x !== id)
  resto.splice(j, 0, id)
  return resto
}

export function leerColumnas(tabla: string, ids: readonly string[]): Columnas {
  try {
    return ajustar(JSON.parse(window.localStorage.getItem(claveDe(tabla)) ?? 'null'), ids)
  } catch {
    return ajustar(null, ids)
  }
}

/** `null` olvida lo guardado. Si el almacenamiento falla, la tabla cambia igual, solo que no se recuerda. */
export function guardarColumnas(tabla: string, columnas: Columnas | null): void {
  try {
    if (columnas === null) window.localStorage.removeItem(claveDe(tabla))
    else window.localStorage.setItem(claveDe(tabla), JSON.stringify(columnas))
  } catch {
    // Sin almacenamiento.
  }
}
