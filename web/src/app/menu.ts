/**
 * Menú lateral por secciones (docs/interfaz.md sección 2). Lógica pura, sin pintar nada:
 *
 *  - `gruposDeMenu` reparte los módulos en las secciones de `SECCIONES` según su campo `seccion`, deja
 *    «Inicio» en «Principal» y OMITE las secciones sin ningún elemento visible para la persona (nunca un
 *    rótulo suelto). Los módulos que declaran `submenu` no salen sueltos: se agrupan bajo un elemento
 *    padre con los hijos que la persona puede ver; si no puede ver ninguno, el padre no existe. No hay
 *    nombres de módulo cableados: un módulo nuevo en `MODULOS` aparece solo, en la sección y el submenú
 *    que declare.
 *  - `submenusDeLaRuta` dice qué submenús contienen la página actual (el menú los abre solos).
 *  - `leerMenuContraido` / `guardarMenuContraido`, `leerSeccionesPlegadas` / `guardarSeccionesPlegadas` y
 *    `leerSubmenusAbiertos` / `guardarSubmenusAbiertos` recuerdan el estado del menú. El almacenamiento
 *    puede no existir o fallar (ventana privada, datos bloqueados): todo va dentro de `try/catch` y, si
 *    falla, el menú sigue funcionando (solo no se recuerda).
 */
import { House } from 'lucide-react'
import { tienePermiso, type Me } from '@/features/auth/contract'
import {
  elementosVisibles,
  esSubmenu,
  SECCIONES,
  SUBMENUS,
  type DefinicionDeSubmenu,
  type ElementoNav,
  type EntradaDeMenu,
  type Modulo,
  type SeccionDeMenu,
  type SubmenuNav,
} from './modulos'

/** «Inicio»: ruta `/`, sección «Principal». No pide permiso: lo ve cualquiera, también sin sesión. */
export const INICIO: ElementoNav = { a: '/', etiqueta: 'Inicio', icono: House, exacto: true }

export interface GrupoDeMenu {
  clave: SeccionDeMenu
  /** Rótulo de la sección: «Administración». */
  etiqueta: string
  /** Siempre al menos uno: enlaces sueltos y submenús, en el orden del menú. */
  elementos: EntradaDeMenu[]
}

/**
 * Las secciones del menú, en el orden de `SECCIONES`, con lo que `usuario` puede ver. Un submenú ocupa el
 * lugar de su primer hijo visible y sus hijos conservan el orden de `modulos`. Cada hijo respeta su
 * permiso; sin hijos visibles no hay submenú. `submenus` son las definiciones de los padres.
 */
export function gruposDeMenu(
  modulos: readonly Modulo[],
  usuario: Me | null,
  inicio: ElementoNav = INICIO,
  submenus: readonly DefinicionDeSubmenu[] = SUBMENUS,
): GrupoDeMenu[] {
  const grupos: GrupoDeMenu[] = []
  for (const { clave, etiqueta } of SECCIONES) {
    const elementos: EntradaDeMenu[] = []
    const submenusDeLaSeccion = new Map<string, SubmenuNav>()
    if (clave === 'principal' && elementosVisibles([inicio], usuario).length > 0) {
      elementos.push(inicio)
    }
    for (const m of modulos) {
      if (!tienePermiso(usuario, m.permiso)) continue
      // Un submenú no definido se trata como si el módulo no lo declarara: sale suelto en su sección.
      const definicion = submenus.find((s) => s.clave === m.submenu)
      if ((definicion?.seccion ?? m.seccion) !== clave) continue
      if (definicion === undefined) {
        elementos.push({ a: m.ruta, etiqueta: m.etiqueta, icono: m.icono, permiso: m.permiso, ...(m.insignia && { insignia: m.insignia }) })
        continue
      }
      const hijo: ElementoNav = {
        a: m.ruta,
        etiqueta: m.etiquetaEnSubmenu ?? m.etiqueta,
        icono: m.icono,
        permiso: m.permiso,
        ...(m.insignia && { insignia: m.insignia }),
      }
      const existente = submenusDeLaSeccion.get(definicion.clave)
      if (existente !== undefined) {
        existente.hijos.push(hijo)
        continue
      }
      const submenu: SubmenuNav = {
        clave: definicion.clave,
        etiqueta: definicion.etiqueta,
        icono: definicion.icono,
        hijos: [hijo],
      }
      submenusDeLaSeccion.set(definicion.clave, submenu)
      elementos.push(submenu)
    }
    if (elementos.length > 0) grupos.push({ clave, etiqueta, elementos })
  }
  return grupos
}

/** `true` si `ruta` (el `pathname` actual) es la del enlace `a` o una subruta suya (`/ejemplo` y `/ejemplo/nuevo`). */
function esRutaDelEnlace(a: string, ruta: string): boolean {
  return ruta === a || ruta.startsWith(`${a}/`)
}

/** Las claves de los submenús de `grupos` en cuyos hijos está la página `ruta`; el menú las deja desplegadas. */
export function submenusDeLaRuta(grupos: readonly GrupoDeMenu[], ruta: string): string[] {
  const claves: string[] = []
  for (const grupo of grupos) {
    for (const entrada of grupo.elementos) {
      if (!esSubmenu(entrada)) continue
      if (entrada.hijos.some((hijo) => esRutaDelEnlace(hijo.a, ruta))) claves.push(entrada.clave)
    }
  }
  return claves
}

// ─── Almacenamiento del estado del menú ──────────────────────────────────────

/** Lee una lista de textos guardada en `localStorage`; sin almacenamiento o con un valor dañado, vacía. */
function leerLista(clave: string): string[] {
  try {
    const crudo: unknown = JSON.parse(window.localStorage.getItem(clave) ?? '[]')
    return Array.isArray(crudo) ? crudo.filter((v): v is string => typeof v === 'string') : []
  } catch {
    return []
  }
}

/** Guarda una lista de textos. Si el almacenamiento falla se ignora: el menú sigue funcionando. */
function guardarLista(clave: string, valores: string[]): void {
  try {
    window.localStorage.setItem(clave, JSON.stringify(valores))
  } catch {
    // Sin almacenamiento: el menú cambia igual, solo que no se recuerda.
  }
}

// ─── Menú contraído ──────────────────────────────────────────────────────────

export const CLAVE_MENU_CONTRAIDO = 'bingo-web.menu-contraido'

/** `true` si la persona dejó el menú contraído. Sin almacenamiento (o si falla), `false`. */
export function leerMenuContraido(): boolean {
  try {
    return window.localStorage.getItem(CLAVE_MENU_CONTRAIDO) === '1'
  } catch {
    return false
  }
}

/** Recuerda el estado del menú. Si el almacenamiento falla, se ignora: el menú sigue funcionando. */
export function guardarMenuContraido(contraido: boolean): void {
  try {
    window.localStorage.setItem(CLAVE_MENU_CONTRAIDO, contraido ? '1' : '0')
  } catch {
    // Sin almacenamiento: el menú se contrae igual, solo que no se recuerda.
  }
}

// ─── Secciones plegadas ──────────────────────────────────────────────────────

export const CLAVE_SECCIONES_PLEGADAS = 'bingo-web.menu-secciones-plegadas'

/** Las secciones del menú que la persona dejó plegadas. Sin almacenamiento, o con un valor dañado, ninguna. */
export function leerSeccionesPlegadas(): string[] {
  return leerLista(CLAVE_SECCIONES_PLEGADAS)
}

/** Recuerda qué secciones están plegadas. */
export function guardarSeccionesPlegadas(claves: string[]): void {
  guardarLista(CLAVE_SECCIONES_PLEGADAS, claves)
}

// ─── Submenús abiertos ───────────────────────────────────────────────────────

export const CLAVE_SUBMENUS_ABIERTOS = 'bingo-web.menu-submenus-abiertos'

/** Los submenús que la persona dejó desplegados. Sin almacenamiento, o con un valor dañado, ninguno. */
export function leerSubmenusAbiertos(): string[] {
  return leerLista(CLAVE_SUBMENUS_ABIERTOS)
}

/** Recuerda qué submenús están desplegados. */
export function guardarSubmenusAbiertos(claves: string[]): void {
  guardarLista(CLAVE_SUBMENUS_ABIERTOS, claves)
}
