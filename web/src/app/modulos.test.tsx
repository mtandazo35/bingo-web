/**
 * La lista de módulos (`app/modulos.tsx`): añadir un módulo es UNA entrada y de ella salen el elemento del
 * menú y la ruta protegida. Se prueba con módulos de ejemplo definidos aquí, sin añadir ninguno real a
 * `MODULOS`; las comprobaciones sobre `MODULOS` y `SUBMENUS` valen con cualquier contenido.
 */
import { useRoutes, type RouteObject } from 'react-router'
import { screen } from '@testing-library/react'
import { Box, Package } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { crearMe, meAdministrador, meOperador } from '@/test/fixtures'
import { renderConAplicacion } from '@/test/render'
import {
  elementosDeMenu,
  elementosVisibles,
  esSubmenu,
  MODULOS,
  rutasDeModulos,
  SECCIONES,
  SUBMENUS,
  type Modulo,
  type SubmenuNav,
} from './modulos'

const INICIO = { a: '/', etiqueta: 'Inicio', icono: Box, exacto: true }

/** Un módulo de ejemplo que pide `usuarios:gestionar` (solo el Administrador lo tiene). */
const ALFA: Modulo = {
  ruta: '/alfa',
  etiqueta: 'Alfa',
  icono: Box,
  permiso: 'usuarios:gestionar',
  seccion: 'principal',
  rutas: [
    { index: true, element: <h1>Lista de alfa</h1> },
    { path: 'nuevo', element: <h1>Nuevo alfa</h1> },
    { path: ':id', element: <h1>Detalle de alfa</h1> },
  ],
}

/** Un módulo de ejemplo que pide `auditoria:ver`. */
const BETA: Modulo = {
  ruta: '/beta',
  etiqueta: 'Beta',
  icono: Package,
  permiso: 'auditoria:ver',
  seccion: 'administracion',
  rutas: [{ index: true, element: <h1>Lista de beta</h1> }],
}

function Rutas({ modulos }: { modulos: readonly Modulo[] }) {
  const rutas: RouteObject[] = [...rutasDeModulos(modulos), { path: '/', element: <h1>Inicio</h1> }]
  return useRoutes(rutas)
}

describe('MODULOS y SECCIONES: lo que debe cumplir cualquier módulo montado', () => {
  it('las rutas de cada módulo son relativas (React Router las cuelga de la ruta base)', () => {
    for (const m of MODULOS) {
      expect(m.ruta.startsWith('/')).toBe(true)
      for (const r of m.rutas) expect(r.path === undefined || !r.path.startsWith('/')).toBe(true)
    }
  })

  it('cada módulo cuelga de una sección que existe y no se repite ninguna ruta', () => {
    const claves = SECCIONES.map((s) => s.clave)
    for (const m of MODULOS) expect(claves, m.ruta).toContain(m.seccion)
    expect(new Set(MODULOS.map((m) => m.ruta)).size).toBe(MODULOS.length)
  })

  it('las secciones, en orden, son «Principal» y «Administración»', () => {
    expect(SECCIONES.map((s) => [s.clave, s.etiqueta])).toEqual([
      ['principal', 'Principal'],
      ['administracion', 'Administración'],
    ])
  })
})

describe('SUBMENUS: los submenús desplegables del menú lateral', () => {
  it('cada submenú tiene clave única, icono y una sección que existe', () => {
    const secciones = SECCIONES.map((s) => s.clave)
    for (const s of SUBMENUS) {
      expect(s.icono, s.clave).toBeDefined()
      expect(secciones, s.clave).toContain(s.seccion)
    }
    expect(new Set(SUBMENUS.map((s) => s.clave)).size).toBe(SUBMENUS.length)
  })

  it('todo módulo con submenú apunta a uno que existe y declara la misma sección que él', () => {
    for (const m of MODULOS) {
      if (m.submenu === undefined) continue
      const definicion = SUBMENUS.find((s) => s.clave === m.submenu)
      expect(definicion, `${m.ruta}: submenú «${m.submenu}»`).toBeDefined()
      expect(m.seccion, m.ruta).toBe(definicion?.seccion)
    }
  })

  it('los módulos de cada submenú van seguidos en MODULOS (el submenú ocupa el lugar del primero)', () => {
    for (const s of SUBMENUS) {
      const posiciones = MODULOS.flatMap((m, i) => (m.submenu === s.clave ? [i] : []))
      expect(posiciones, s.clave).toEqual(
        Array.from({ length: posiciones.length }, (_, k) => (posiciones[0] ?? 0) + k),
      )
    }
  })
})

describe('esSubmenu', () => {
  it('distingue un submenú (con hijos) de un enlace', () => {
    const enlace = { a: '/alfa', etiqueta: 'Alfa', icono: Box, permiso: 'usuarios:gestionar' }
    const submenu: SubmenuNav = { clave: 'x', etiqueta: 'X', icono: Package, hijos: [enlace] }

    expect(esSubmenu(enlace)).toBe(false)
    expect(esSubmenu(submenu)).toBe(true)
  })
})

describe('elementosDeMenu y elementosVisibles', () => {
  it('Inicio primero y los módulos después, en su orden, con su ruta, icono y permiso', () => {
    const elementos = elementosDeMenu([ALFA, BETA], INICIO)

    expect(elementos.map((e) => [e.a, e.etiqueta, e.permiso])).toEqual([
      ['/', 'Inicio', undefined],
      ['/alfa', 'Alfa', 'usuarios:gestionar'],
      ['/beta', 'Beta', 'auditoria:ver'],
    ])
    expect(elementos[1]?.icono).toBe(Box)
  })

  it('sin módulos solo queda Inicio', () => {
    expect(elementosDeMenu([], INICIO).map((e) => e.etiqueta)).toEqual(['Inicio'])
  })

  it('cada elemento se muestra solo a quien tiene su permiso; Inicio, a cualquiera', () => {
    const elementos = elementosDeMenu([ALFA, BETA], INICIO)
    const etiquetas = (yo: Parameters<typeof elementosVisibles>[1]) =>
      elementosVisibles(elementos, yo).map((e) => e.etiqueta)

    expect(etiquetas(meAdministrador)).toEqual(['Inicio', 'Alfa', 'Beta'])
    expect(etiquetas(crearMe({ permisos: ['auditoria:ver'] }))).toEqual(['Inicio', 'Beta'])
    expect(etiquetas(meOperador)).toEqual(['Inicio'])
    expect(etiquetas(null)).toEqual(['Inicio'])
  })
})

describe('rutasDeModulos', () => {
  it('una ruta protegida por módulo, con sus hijas dentro', async () => {
    renderConAplicacion(<Rutas modulos={[ALFA, BETA]} />, { ruta: '/alfa', usuario: meAdministrador })

    expect(await screen.findByRole('heading', { name: 'Lista de alfa' })).toBeInTheDocument()
  })

  it('las hijas estáticas y el :id se resuelven bajo la ruta base', () => {
    const { unmount } = renderConAplicacion(<Rutas modulos={[ALFA]} />, {
      ruta: '/alfa/nuevo',
      usuario: meAdministrador,
    })
    expect(screen.getByRole('heading', { name: 'Nuevo alfa' })).toBeInTheDocument()
    unmount()
    renderConAplicacion(<Rutas modulos={[ALFA]} />, { ruta: '/alfa/7', usuario: meAdministrador })
    expect(screen.getByRole('heading', { name: 'Detalle de alfa' })).toBeInTheDocument()
  })

  it('sin el permiso del módulo, NINGUNA de sus rutas muestra el contenido', () => {
    for (const ruta of ['/alfa', '/alfa/nuevo', '/alfa/7']) {
      const { unmount } = renderConAplicacion(<Rutas modulos={[ALFA, BETA]} />, { ruta, usuario: meOperador })
      expect(screen.queryByRole('heading', { name: /alfa/i })).not.toBeInTheDocument()
      expect(screen.getByRole('heading', { level: 1, name: 'Sin permiso' })).toBeInTheDocument()
      expect(screen.getByText('No tienes permiso para ver esto')).toBeInTheDocument()
      unmount()
    }
  })

  it('con el permiso se ve el contenido, no el aviso', () => {
    renderConAplicacion(<Rutas modulos={[ALFA, BETA]} />, { ruta: '/beta', usuario: meAdministrador })

    expect(screen.getByRole('heading', { name: 'Lista de beta' })).toBeInTheDocument()
    expect(screen.queryByText('No tienes permiso para ver esto')).not.toBeInTheDocument()
  })

  it('cada módulo pide SU permiso: tener el de otro no sirve', () => {
    renderConAplicacion(<Rutas modulos={[ALFA, BETA]} />, {
      ruta: '/alfa',
      usuario: crearMe({ permisos: ['auditoria:ver'] }),
    })

    expect(screen.queryByRole('heading', { name: 'Lista de alfa' })).not.toBeInTheDocument()
    expect(screen.getByText('No tienes permiso para ver esto')).toBeInTheDocument()
  })

  it('sin sesión (usuario nulo) no se ve nada del módulo', () => {
    renderConAplicacion(<Rutas modulos={[ALFA]} />, { ruta: '/alfa', usuario: null })

    expect(screen.queryByRole('heading', { name: 'Lista de alfa' })).not.toBeInTheDocument()
    expect(screen.getByText('No tienes permiso para ver esto')).toBeInTheDocument()
  })

  it('sin módulos no hay rutas', () => {
    expect(rutasDeModulos([])).toEqual([])
  })
})
