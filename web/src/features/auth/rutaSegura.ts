/**
 * Destino seguro tras iniciar sesión (defensa contra *open redirect*).
 *
 * `RequireAuth` manda a `/login?volver=<ruta>` con la ruta que se pidió. Ese valor viaja en la URL, así que
 * cualquiera puede escribirlo: se trata como no confiable y solo se acepta una ruta interna, es decir, un texto
 * que empieza por UNA sola `/`.
 */

/** Ruta a la que se va cuando no hay destino o este no es seguro. */
export const RUTA_INICIO = '/'

/** Pantalla de acceso. */
export const RUTA_LOGIN = '/login'

/** Nombre del parámetro de la URL de acceso que lleva la ruta a la que volver. */
export const PARAMETRO_VOLVER = 'volver'

// Los navegadores quitan tabuladores y saltos de línea al interpretar una URL y
// tratan `\` como `/`: `"/\t/sitio.test"` acabaría siendo `"//sitio.test"`.
// Por eso se rechaza cualquier carácter de control (incluido DEL).
function tieneCaracteresDeControl(texto: string): boolean {
  for (let i = 0; i < texto.length; i++) {
    const codigo = texto.charCodeAt(i)
    if (codigo <= 0x1f || codigo === 0x7f) return true
  }
  return false
}

/** Quita la barra final y pasa a minúsculas (el enrutador no distingue mayúsculas). */
function sinBarraFinal(camino: string): string {
  const recortado = camino.length > 1 ? camino.replace(/\/+$/, '') : camino
  return recortado.toLowerCase()
}

/**
 * Segunda barrera: lo que el navegador entendería de verdad. Resuelve la ruta contra el origen actual, como haría
 * `history.pushState`, de modo que los trucos con puntos y barras (`/.//sitio.test`, `/..//sitio.test`,
 * `/./\sitio.test`) quedan al descubierto: una vez normalizados acaban en `//sitio.test`.
 */
function normalizarEnElOrigen(volver: string): string | null {
  let url: URL
  try {
    url = new URL(volver, globalThis.location.origin)
  } catch {
    return null
  }
  if (url.origin !== globalThis.location.origin) return null
  if (url.pathname.startsWith('//')) return null
  if (sinBarraFinal(url.pathname) === RUTA_LOGIN) return null
  return `${url.pathname}${url.search}${url.hash}`
}

/**
 * Devuelve `volver` (normalizada) si es una ruta interna segura; en cualquier otro caso `/`.
 *
 * Se acepta solo un string que:
 *  - empieza por `/` y la segunda posición NO es `/` ni `\` (nada de `//sitio.test` ni `/\sitio.test`, que el
 *    navegador interpreta como otro origen);
 *  - no contiene caracteres de control;
 *  - resuelta contra el origen actual sigue en ese origen, su ruta no empieza por `//` y no apunta a `/login`
 *    (evita rebotar en la pantalla de la que se acaba de salir).
 *
 * Quedan fuera, por no empezar por `/`: `http://…`, `javascript:…`, `data:…`, etc. El resultado es
 * `pathname + search + hash` ya normalizados (p. ej. los espacios pasan a `%20` y `/a/../b` a `/b`).
 */
export function rutaDestinoSegura(volver: unknown): string {
  if (typeof volver !== 'string') return RUTA_INICIO
  if (!volver.startsWith('/')) return RUTA_INICIO
  const segundo = volver.charAt(1)
  if (segundo === '/' || segundo === '\\') return RUTA_INICIO
  if (tieneCaracteresDeControl(volver)) return RUTA_INICIO
  return normalizarEnElOrigen(volver) ?? RUTA_INICIO
}

/**
 * La URL de la pantalla de acceso que, tras entrar, vuelve a `desde` (ruta con su consulta, p. ej. `/ejemplo?q=a`).
 * Si `desde` es el inicio no hace falta recordar nada: va a `/login` a secas.
 */
export function rutaDeAcceso(desde: string): string {
  if (desde === RUTA_INICIO) return RUTA_LOGIN
  return `${RUTA_LOGIN}?${PARAMETRO_VOLVER}=${encodeURIComponent(desde)}`
}
