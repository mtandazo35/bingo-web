/**
 * LISTA DE MÓDULOS de la aplicación. Añadir un módulo es UNA SOLA ENTRADA en `MODULOS` (más su
 * importación): de ella salen la ruta protegida en `router.tsx` y el elemento del menú lateral
 * en `AppLayout.tsx`. No hay que tocar ni el enrutador ni el menú.
 *
 *   import { Box } from 'lucide-react'
 *   import { ejemploRoutes } from '@/features/ejemplo'
 *
 *   { ruta: '/ejemplo', etiqueta: 'Ejemplo', icono: Box, permiso: 'ejemplo:ver', seccion: 'principal',
 *     rutas: ejemploRoutes },
 *
 * - `ruta`     la ruta base absoluta (`/ejemplo`); las `rutas` hijas son relativas a ella.
 * - `permiso`  el que hace falta para ver el módulo: oculta la entrada del menú y protege TODAS sus rutas
 *              con `RequirePermission` (cada pantalla vuelve a comprobarlo). Para un catálogo es
 *              `<modulo>:ver`; `:gestionar` se comprueba dentro de la pantalla para ofrecer los botones
 *              de escribir.
 * - `rutas`    lo que exporta `features/<modulo>/index.ts` (`ejemploRoutes`).
 * - `submenu`  (opcional) la clave de un submenú de `SUBMENUS`: el módulo sale DENTRO de ese submenú
 *              desplegable y no suelto. El submenú ocupa en su sección el lugar de su primer módulo
 *              visible y sus hijos conservan el orden de esta lista: por eso los módulos de un mismo
 *              submenú van SEGUIDOS. `etiquetaEnSubmenu` es el texto del enlace dentro del submenú
 *              cuando difiere de `etiqueta` (que sigue siendo la del módulo).
 *
 * Este archivo solo exporta constantes y funciones (regla `react-refresh/only-export-components`).
 */
import type { ComponentType } from 'react'
import { Dices, Download, Grid3x3, LogIn, ScrollText, Users, type LucideIcon } from 'lucide-react'
import { Outlet, type RouteObject } from 'react-router'
import { RequirePermission } from '@/components/RequirePermission'
import { tienePermiso, type Me } from '@/features/auth/contract'
import { eventosRoutes } from '@/features/eventos'
import { jugarRoutes } from '@/features/juego'
import { accesosRoutes, auditoriaRoutes } from '@/features/registros'
import { actualizacionRoutes, InsigniaDeVersion } from '@/features/sistema'
import { usuariosRoutes } from '@/features/usuarios'

/**
 * Secciones del menú lateral. Un módulo se cuelga de una; el menú solo pinta las secciones que tienen
 * algún elemento visible para la persona. Un sistema que necesite más secciones las añade aquí y en
 * `SECCIONES`.
 */
export type SeccionDeMenu = 'principal' | 'administracion'

/** Orden y rótulo de cada sección (el rótulo se pinta en mayúsculas pequeñas). */
export const SECCIONES: readonly { clave: SeccionDeMenu; etiqueta: string }[] = [
  { clave: 'principal', etiqueta: 'Principal' },
  { clave: 'administracion', etiqueta: 'Administración' },
]

/** Un submenú desplegable del menú lateral: un elemento padre, sin ruta propia, con sus módulos como hijos. */
export interface DefinicionDeSubmenu {
  /** La que escriben los módulos en su campo `submenu`. */
  clave: string
  /** Texto del padre: «Sistema». */
  etiqueta: string
  icono: LucideIcon
  /** Sección del menú en la que se pinta; los módulos hijos deben declarar esa misma `seccion`. */
  seccion: SeccionDeMenu
}

/**
 * Los submenús del menú lateral. Arrancan vacíos: añadir uno es una entrada aquí y el campo `submenu`
 * en los módulos que contenga.
 *
 *   { clave: 'sistema', etiqueta: 'Sistema', icono: Settings, seccion: 'administracion' },
 */
export const SUBMENUS: readonly DefinicionDeSubmenu[] = []

export interface Modulo {
  ruta: string
  etiqueta: string
  icono: LucideIcon
  permiso: string
  /** Sección del menú lateral de la que cuelga. */
  seccion: SeccionDeMenu
  rutas: RouteObject[]
  /** Clave del submenú de `SUBMENUS` en el que se pinta. Sin ella, el módulo sale suelto en su sección. */
  submenu?: string
  /** Aviso junto al nombre en el menú; solo se monta para quien puede ver el módulo. */
  insignia?: ComponentType<{ contraido: boolean }>
  /** Texto del enlace dentro de su submenú, si no es `etiqueta` (el nombre del módulo y de su página no cambia). */
  etiquetaEnSubmenu?: string
}

/**
 * Los módulos montados, en el orden del menú. Los de un submenú van seguidos y en el orden en que se
 * pintan dentro de él; el submenú ocupa el lugar de su primer módulo. Arranca vacía: cada módulo
 * nuevo añade aquí su entrada (ver el ejemplo de la cabecera de este archivo).
 */
export const MODULOS: readonly Modulo[] = [
  { ruta: '/eventos', etiqueta: 'Generador de bingos', icono: Grid3x3, permiso: 'eventos:ver', seccion: 'principal', rutas: eventosRoutes },
  { ruta: '/jugar', etiqueta: 'Iniciar jugada', icono: Dices, permiso: 'eventos:jugar', seccion: 'principal', rutas: jugarRoutes },
  { ruta: '/usuarios', etiqueta: 'Usuarios', icono: Users, permiso: 'usuarios:gestionar', seccion: 'administracion', rutas: usuariosRoutes },
  { ruta: '/auditoria', etiqueta: 'Auditoría', icono: ScrollText, permiso: 'auditoria:ver', seccion: 'administracion', rutas: auditoriaRoutes },
  { ruta: '/accesos', etiqueta: 'Accesos', icono: LogIn, permiso: 'auditoria:ver', seccion: 'administracion', rutas: accesosRoutes },
  {
    ruta: '/sistema/actualizacion', etiqueta: 'Actualización', icono: Download, permiso: 'sistema:actualizar', seccion: 'administracion',
    rutas: actualizacionRoutes, insignia: InsigniaDeVersion,
  },
]

/** Una entrada del menú lateral. */
export interface ElementoNav {
  a: string
  etiqueta: string
  icono: LucideIcon
  /** Solo se muestra si la persona tiene este permiso. Sin permiso, lo ve cualquiera. */
  permiso?: string
  insignia?: ComponentType<{ contraido: boolean }>
  /** Coincidencia exacta de la ruta (para `/`). */
  exacto?: boolean
}

/** Un submenú del menú lateral ya armado para una persona: el padre (sin ruta) y los hijos que puede ver. */
export interface SubmenuNav {
  clave: string
  etiqueta: string
  icono: LucideIcon
  /** Siempre al menos uno, en el orden de `MODULOS`. */
  hijos: ElementoNav[]
}

/** Lo que cabe dentro de una sección del menú: un enlace suelto o un submenú. */
export type EntradaDeMenu = ElementoNav | SubmenuNav

/** `true` si la entrada es un submenú (tiene hijos) y no un enlace. */
export function esSubmenu(entrada: EntradaDeMenu): entrada is SubmenuNav {
  return 'hijos' in entrada
}

/**
 * Elementos del menú: el de inicio al principio y los módulos después. Lista PLANA (no conoce los submenús)
 * y sin filtrar por permiso: el menú de verdad se arma con `gruposDeMenu` (`app/menu.ts`); esta lista sirve
 * para comprobar permisos con `elementosVisibles`.
 */
export function elementosDeMenu(modulos: readonly Modulo[], inicio: ElementoNav): ElementoNav[] {
  return [inicio, ...modulos.map(({ ruta, etiqueta, icono, permiso }) => ({ a: ruta, etiqueta, icono, permiso }))]
}

/** Los elementos del menú que la persona puede ver. */
export function elementosVisibles(elementos: readonly ElementoNav[], usuario: Me | null): ElementoNav[] {
  return elementos.filter((e) => e.permiso === undefined || tienePermiso(usuario, e.permiso))
}

/**
 * Las rutas de los módulos: cada una protegida con el permiso del módulo y con sus rutas hijas
 * (relativas) dentro. Se insertan dentro del diseño de la aplicación (`AppLayout`).
 */
export function rutasDeModulos(modulos: readonly Modulo[]): RouteObject[] {
  return modulos.map((m) => ({
    path: m.ruta,
    element: (
      <RequirePermission permiso={m.permiso}>
        <Outlet />
      </RequirePermission>
    ),
    children: m.rutas,
  }))
}
