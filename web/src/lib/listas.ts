/**
 * Lo común de las listas paginadas: la forma de la respuesta del servidor (contrato §2) y
 * el estado de la vista en la URL (`?q=ana&orden=nombre&dir=desc&page=2&page_size=50`).
 *
 * Leer es tolerante: un valor inválido (p. ej. `?page=abc`) vuelve al valor por defecto en
 * vez de romper la pantalla. Escribir omite los valores por defecto para que la URL quede
 * corta y estable. Cada módulo compone estas piezas con SUS filtros (estado, rol…) y decide
 * el orden en que salen en la URL.
 */

/** Respuesta paginada del §2: `{ items, page, page_size, total }`. */
export interface Pagina<T> {
  items: T[]
  page: number
  page_size: number
  total: number
}

/** Respuesta de un catálogo sin paginar (`GET /api/roles`): `{ items }`. */
export interface Lista<T> {
  items: T[]
}

export type Direccion = 'asc' | 'desc'

export const TAMANOS_PAGINA = [10, 20, 50, 100] as const
export const TAMANO_PAGINA_INICIAL = 20
export const LARGO_MAXIMO_BUSQUEDA = 100
/**
 * El servidor topa `page` en 1.000.000 y responde 422 a lo que lo pase. Un número
 * mayor en la URL es un enlace manipulado o roto: se vuelve a la primera página.
 */
export const PAGINA_MAXIMA = 1_000_000

/** Entero positivo (solo dígitos) o `null`. */
export function enteroPositivo(valor: string | null): number | null {
  if (valor === null || !/^\d+$/.test(valor)) return null
  const numero = Number(valor)
  return Number.isSafeInteger(numero) && numero > 0 ? numero : null
}

/** `page` de la URL: entero entre 1 y `PAGINA_MAXIMA`; si no, la primera. */
export function leerPagina(valor: string | null): number {
  const pagina = enteroPositivo(valor)
  return pagina === null || pagina > PAGINA_MAXIMA ? 1 : pagina
}

/** `page_size` de la URL: solo uno de `TAMANOS_PAGINA`; si no, el inicial (nunca pasa de 100). */
export function leerTamanoPagina(valor: string | null): number {
  const tamano = enteroPositivo(valor)
  return TAMANOS_PAGINA.find((t) => t === tamano) ?? TAMANO_PAGINA_INICIAL
}

/** `q` de la URL: recortada y limitada a `LARGO_MAXIMO_BUSQUEDA` caracteres. */
export function leerBusqueda(valor: string | null): string {
  return (valor ?? '').trim().slice(0, LARGO_MAXIMO_BUSQUEDA)
}

/** `orden` de la URL: solo uno de `campos` (los de la lista blanca del servidor); si no, `null`. */
export function leerOrden<C extends string>(valor: string | null, campos: readonly C[]): C | null {
  return campos.find((c) => c === valor) ?? null
}

/** `dir` de la URL: `desc` o, para cualquier otra cosa, `asc`. */
export function leerDireccion(valor: string | null): Direccion {
  return valor === 'desc' ? 'desc' : 'asc'
}

/** Escribe `q` si hay búsqueda. */
export function escribirBusqueda(busqueda: URLSearchParams, q: string): void {
  if (q !== '') busqueda.set('q', q)
}

/** Escribe `orden` y `dir` si hay un orden elegido (`null` = el del servidor, nada que escribir). */
export function escribirOrden(busqueda: URLSearchParams, orden: string | null, dir: Direccion): void {
  if (orden !== null) {
    busqueda.set('orden', orden)
    busqueda.set('dir', dir)
  }
}

/** Escribe `page` y `page_size` solo si se apartan de los valores iniciales. */
export function escribirPaginacion(busqueda: URLSearchParams, page: number, pageSize: number): void {
  if (page > 1) busqueda.set('page', String(page))
  if (pageSize !== TAMANO_PAGINA_INICIAL) busqueda.set('page_size', String(pageSize))
}

/** Cantidad de páginas de `total` filas (al menos 1: una lista vacía tiene una página). */
export function totalDePaginas(total: number, tamano: number): number {
  return Math.max(1, Math.ceil(total / tamano))
}
