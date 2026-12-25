/** Formato y lectura de datos que comparten todas las pantallas. */

/** Zona horaria del sistema: Ecuador continental (UTC-5, sin horario de verano). Decisión del 2026-11-09. */
export const ZONA_HORARIA = 'America/Guayaquil'

const formatoFecha = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short', timeZone: ZONA_HORARIA })

/**
 * Fecha legible en español y SIEMPRE en hora de Ecuador (el servidor da UTC), aunque el navegador esté en otra
 * zona horaria.
 * Un valor que no es una fecha —p. ej. la cadena vacía de los registros heredados con fecha
 * inválida— devuelve un guion largo en vez de "Invalid Date".
 */
export function formatearFecha(iso: string): string {
  const fecha = new Date(iso)
  if (Number.isNaN(fecha.getTime())) return '—'
  return formatoFecha.format(fecha)
}

/**
 * Interpreta el parámetro `:id` de la ruta. Devuelve `null` si no es un entero
 * positivo (p. ej. `/usuarios/abc`), para no hacer una petición con un id absurdo.
 */
export function leerIdDeRuta(valor: string | undefined): number | null {
  if (valor === undefined || !/^\d+$/.test(valor)) return null
  const id = Number(valor)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}
