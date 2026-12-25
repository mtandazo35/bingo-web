/**
 * Marca de «la persona acaba de cerrar sesión a propósito».
 *
 * Al pasar a `anonimo`, `RequireAuth` redirige a `/login?volver=<ruta>` para volver a esa ruta tras entrar.
 * Eso solo tiene sentido si la sesión se perdió (caducó, la revocaron: 401 a mitad de sesión). Tras un
 * «Cerrar sesión» voluntario NO debe guardarse: otra persona que use esa pestaña aterrizaría en la página de la
 * anterior, con su búsqueda y sus filtros en la URL.
 *
 * `AuthContextValue` está congelado y no puede llevar este dato, así que se comunica con una marca de módulo:
 *  - `AuthProvider.logout()` la activa (solo si había sesión);
 *  - `RequireAuth` la LEE al renderizar (lectura sin efectos, segura en StrictMode) y la apaga en un efecto,
 *    cuando la redirección ya está hecha;
 *  - `AuthProvider` también la apaga al abrirse una sesión y al desmontarse, para que no quede activa si ninguna
 *    ruta protegida estaba montada.
 */
let activa = false

/** Anota que el cierre de sesión que viene lo pidió la persona. */
export function marcarCierreVoluntario(): void {
  activa = true
}

/** ¿El cierre de sesión en curso lo pidió la persona? */
export function hayCierreVoluntario(): boolean {
  return activa
}

/** Apaga la marca: la redirección ya se hizo o empieza una sesión nueva. */
export function olvidarCierreVoluntario(): void {
  activa = false
}
