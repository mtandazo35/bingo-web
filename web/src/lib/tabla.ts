/** Ayudas de las tablas ordenables (TanStack Table con orden del servidor). */

/** Valor de `aria-sort` para un encabezado según el sentido en que está ordenada la columna. */
export function ariaSort(orden: false | 'asc' | 'desc'): 'ascending' | 'descending' | 'none' {
  if (orden === 'asc') return 'ascending'
  if (orden === 'desc') return 'descending'
  return 'none'
}
