/**
 * Menú por secciones (`app/menu.ts`): lógica pura, con módulos de ejemplo. Se prueba que el menú se arma SOLO
 * de `seccion`, `submenu` y `permiso` (sin nombres de módulo cableados), que una sección sin elementos
 * visibles no existe, que un submenú agrupa a sus hijos visibles (y no existe sin ninguno) y que el estado
 * «contraído», las secciones plegadas y los submenús abiertos se guardan sin romperse si el almacenamiento
 * falla.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Box, Package, Settings, Users } from 'lucide-react'
import { crearMe, meAdministrador, meOperador } from '@/test/fixtures'
import {
  CLAVE_MENU_CONTRAIDO,
  CLAVE_SECCIONES_PLEGADAS,
  CLAVE_SUBMENUS_ABIERTOS,
  guardarMenuContraido,
  guardarSeccionesPlegadas,
  guardarSubmenusAbiertos,
  gruposDeMenu,
  INICIO,
  leerMenuContraido,
  leerSeccionesPlegadas,
  leerSubmenusAbiertos,
  submenusDeLaRuta,
  type GrupoDeMenu,
} from './menu'
import { esSubmenu, type DefinicionDeSubmenu, type Modulo, type SeccionDeMenu, type SubmenuNav } from './modulos'

function modulo(ruta: string, etiqueta: string, permiso: string, seccion: SeccionDeMenu, icono = Package): Modulo {
  return { ruta, etiqueta, icono, permiso, seccion, rutas: [] }
}

/** Un módulo en cada sección (los nombres son inventados: el menú no debe conocerlos). */
const UNO_POR_SECCION: Modulo[] = [
  modulo('/alfa', 'Alfa', 'alfa:ver', 'principal', Box),
  modulo('/beta', 'Beta', 'beta:ver', 'administracion', Users),
]

type Grupos = ReturnType<typeof gruposDeMenu>

const rotulos = (grupos: Grupos) => grupos.map((g) => g.etiqueta)
const elementos = (grupos: Grupos) => grupos.map((g) => [g.etiqueta, g.elementos.map((e) => e.etiqueta)])

describe('gruposDeMenu', () => {
  it('reparte los módulos por su sección, en el orden de SECCIONES, con Inicio primero en Principal', () => {
    const yo = crearMe({ permisos: ['alfa:ver', 'beta:ver'] })

    expect(elementos(gruposDeMenu(UNO_POR_SECCION, yo))).toEqual([
      ['Principal', ['Inicio', 'Alfa']],
      ['Administración', ['Beta']],
    ])
  })

  it('el orden de las secciones no depende del orden de los módulos', () => {
    const yo = crearMe({ permisos: ['alfa:ver', 'beta:ver'] })
    const alReves = [...UNO_POR_SECCION].reverse()

    expect(rotulos(gruposDeMenu(alReves, yo))).toEqual(['Principal', 'Administración'])
  })

  it('dentro de una sección los módulos conservan el orden de MODULOS', () => {
    const modulos = [
      modulo('/z', 'Zeta', 'z:ver', 'administracion'),
      modulo('/a', 'Alfa', 'a:ver', 'administracion'),
      modulo('/m', 'Mu', 'm:ver', 'administracion'),
    ]
    const yo = crearMe({ permisos: ['z:ver', 'a:ver', 'm:ver'] })

    expect(elementos(gruposDeMenu(modulos, yo))).toEqual([
      ['Principal', ['Inicio']],
      ['Administración', ['Zeta', 'Alfa', 'Mu']],
    ])
  })

  it('una sección SIN ningún elemento visible no aparece (ni su rótulo)', () => {
    const yo = crearMe({ permisos: ['alfa:ver'] })
    const grupos = gruposDeMenu(UNO_POR_SECCION, yo)

    expect(rotulos(grupos)).toEqual(['Principal'])
    expect(grupos.every((g) => g.elementos.length > 0)).toBe(true)
  })

  it('una sección sin módulos montados tampoco aparece', () => {
    const modulos = [modulo('/beta', 'Beta', 'beta:ver', 'administracion')]
    const yo = crearMe({ permisos: [] })

    expect(rotulos(gruposDeMenu(modulos, yo))).toEqual(['Principal'])
  })

  it('un módulo sin el permiso exacto no se muestra, aunque tenga otro de su familia', () => {
    const modulos = [modulo('/beta', 'Beta', 'beta:ver', 'administracion')]
    const yo = crearMe({ permisos: ['beta:gestionar', 'beta'] })

    expect(rotulos(gruposDeMenu(modulos, yo))).toEqual(['Principal'])
  })

  it('sin permisos, o sin sesión, solo queda «Inicio» (no pide permiso)', () => {
    expect(elementos(gruposDeMenu(UNO_POR_SECCION, meOperador))).toEqual([['Principal', ['Inicio']]])
    expect(elementos(gruposDeMenu(UNO_POR_SECCION, null))).toEqual([['Principal', ['Inicio']]])
  })

  it('sin módulos ni permisos el menú es solo «Inicio»', () => {
    expect(elementos(gruposDeMenu([], meAdministrador))).toEqual([['Principal', ['Inicio']]])
  })

  it('«Inicio» es «Inicio», va a «/», es exacto, tiene icono y no exige permiso', () => {
    expect(INICIO).toMatchObject({ a: '/', etiqueta: 'Inicio', exacto: true })
    expect(INICIO.permiso).toBeUndefined()
    expect(INICIO.icono).toBeDefined()
  })

  it('el elemento de inicio se puede cambiar, y si pide un permiso que falta, no sale', () => {
    const tablero = { a: '/', etiqueta: 'Tablero', icono: Box, permiso: 'tablero:ver', exacto: true }

    expect(elementos(gruposDeMenu([], crearMe({ permisos: ['tablero:ver'] }), tablero))).toEqual([
      ['Principal', ['Tablero']],
    ])
    expect(gruposDeMenu([], meOperador, tablero)).toEqual([])
  })

  it('cada elemento lleva la ruta, la etiqueta, el icono y el permiso de su módulo', () => {
    const yo = crearMe({ permisos: ['beta:ver'] })
    const grupo = gruposDeMenu(UNO_POR_SECCION, yo).find((g) => g.clave === 'administracion')

    expect(grupo?.elementos[0]).toEqual({ a: '/beta', etiqueta: 'Beta', icono: Users, permiso: 'beta:ver' })
  })
})

describe('gruposDeMenu — por rol, con los permisos reales de la plantilla', () => {
  const MODULOS_DE_EJEMPLO: Modulo[] = [
    modulo('/usuarios', 'Usuarios', 'usuarios:gestionar', 'administracion'),
    modulo('/auditoria', 'Auditoría', 'auditoria:ver', 'administracion'),
    modulo('/inicio-de-ejemplo', 'Ejemplo', 'usuarios:gestionar', 'principal'),
  ]

  it('Administrador: todas las secciones que tienen módulos', () => {
    expect(elementos(gruposDeMenu(MODULOS_DE_EJEMPLO, meAdministrador))).toEqual([
      ['Principal', ['Inicio', 'Ejemplo']],
      ['Administración', ['Usuarios', 'Auditoría']],
    ])
  })

  it('Operador (sin permisos): solo Inicio; la sección Administración DESAPARECE', () => {
    expect(elementos(gruposDeMenu(MODULOS_DE_EJEMPLO, meOperador))).toEqual([['Principal', ['Inicio']]])
  })

  it('quien solo tiene «auditoria:ver» ve Auditoría y no Usuarios', () => {
    const yo = crearMe({ permisos: ['auditoria:ver'] })

    expect(elementos(gruposDeMenu(MODULOS_DE_EJEMPLO, yo))).toEqual([
      ['Principal', ['Inicio']],
      ['Administración', ['Auditoría']],
    ])
  })
})

describe('menú contraído — almacenamiento', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('las claves llevan el prefijo del sistema', () => {
    expect(CLAVE_MENU_CONTRAIDO).toBe('bingo-web.menu-contraido')
    expect(CLAVE_SECCIONES_PLEGADAS).toBe('bingo-web.menu-secciones-plegadas')
    expect(CLAVE_SUBMENUS_ABIERTOS).toBe('bingo-web.menu-submenus-abiertos')
  })

  it('por defecto está expandido', () => {
    expect(leerMenuContraido()).toBe(false)
  })

  it('guarda y recuerda el estado', () => {
    guardarMenuContraido(true)
    expect(window.localStorage.getItem(CLAVE_MENU_CONTRAIDO)).toBe('1')
    expect(leerMenuContraido()).toBe(true)

    guardarMenuContraido(false)
    expect(window.localStorage.getItem(CLAVE_MENU_CONTRAIDO)).toBe('0')
    expect(leerMenuContraido()).toBe(false)
  })

  it('un valor desconocido en el almacenamiento se trata como expandido', () => {
    window.localStorage.setItem(CLAVE_MENU_CONTRAIDO, 'quizás')
    expect(leerMenuContraido()).toBe(false)
  })

  it('si el almacenamiento falla al leer, no lanza y devuelve expandido', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError')
    })
    expect(() => leerMenuContraido()).not.toThrow()
    expect(leerMenuContraido()).toBe(false)
  })

  it('si el almacenamiento falla al escribir, no lanza', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('cuota', 'QuotaExceededError')
    })
    expect(() => {
      guardarMenuContraido(true)
    }).not.toThrow()
  })
})

// ─── Submenús ────────────────────────────────────────────────────────────────

/** Dos submenús inventados: uno en «Principal» y otro en «Administración» (el menú no conoce sus nombres). */
const SUBMENUS_FALSOS: DefinicionDeSubmenu[] = [
  { clave: 'rojo', etiqueta: 'Rojo', icono: Box, seccion: 'principal' },
  { clave: 'azul', etiqueta: 'Azul', icono: Users, seccion: 'administracion' },
]

/** Un módulo que se pinta dentro del submenú `submenu`. */
function hijo(ruta: string, etiqueta: string, permiso: string, submenu: string, seccion: SeccionDeMenu): Modulo {
  return { ...modulo(ruta, etiqueta, permiso, seccion), submenu }
}

/** Cómo queda una sección: el nombre de cada enlace suelto o `[padre, [hijos]]` de cada submenú. */
function forma(grupos: GrupoDeMenu[], clave: SeccionDeMenu): unknown[] {
  const grupo = grupos.find((g) => g.clave === clave)
  const entradas = grupo?.elementos ?? []
  return entradas.map((e) => (esSubmenu(e) ? [e.etiqueta, e.hijos.map((h) => h.etiqueta)] : e.etiqueta))
}

/** El submenú de clave `clave`, esté en la sección que esté. */
function submenuDe(grupos: GrupoDeMenu[], clave: string): SubmenuNav | undefined {
  for (const grupo of grupos) {
    for (const entrada of grupo.elementos) {
      if (esSubmenu(entrada) && entrada.clave === clave) return entrada
    }
  }
  return undefined
}

describe('gruposDeMenu — submenús, con módulos de ejemplo', () => {
  const MODULOS_CON_SUBMENU: Modulo[] = [
    modulo('/suelto-a', 'Suelto A', 'a:ver', 'principal'),
    hijo('/h1', 'Hijo uno', 'h1:ver', 'rojo', 'principal'),
    hijo('/h2', 'Hijo dos', 'h2:ver', 'rojo', 'principal'),
    hijo('/h3', 'Hijo tres', 'h3:ver', 'rojo', 'principal'),
    modulo('/suelto-b', 'Suelto B', 'b:ver', 'principal'),
    hijo('/z1', 'Zeta uno', 'z1:ver', 'azul', 'administracion'),
    hijo('/z2', 'Zeta dos', 'z2:ver', 'azul', 'administracion'),
  ]
  const TODOS = ['a:ver', 'h1:ver', 'h2:ver', 'h3:ver', 'b:ver', 'z1:ver', 'z2:ver']
  const todos = crearMe({ permisos: TODOS })
  const armar = (yo: Parameters<typeof gruposDeMenu>[1]) =>
    gruposDeMenu(MODULOS_CON_SUBMENU, yo, undefined, SUBMENUS_FALSOS)

  it('agrupa los módulos con `submenu` bajo un padre, en el lugar de su primer hijo; los sueltos no se mueven', () => {
    const grupos = armar(todos)

    expect(forma(grupos, 'principal')).toEqual([
      'Inicio',
      'Suelto A',
      ['Rojo', ['Hijo uno', 'Hijo dos', 'Hijo tres']],
      'Suelto B',
    ])
    // El otro submenú se pinta en SU sección, con sus hijos en el orden de los módulos.
    expect(forma(grupos, 'administracion')).toEqual([['Azul', ['Zeta uno', 'Zeta dos']]])
  })

  it('el padre lleva su clave, su etiqueta y su icono; cada hijo, su ruta, su icono y su permiso', () => {
    const rojo = submenuDe(armar(crearMe({ permisos: ['h1:ver'] })), 'rojo')

    expect(rojo).toEqual({
      clave: 'rojo',
      etiqueta: 'Rojo',
      icono: Box,
      hijos: [{ a: '/h1', etiqueta: 'Hijo uno', icono: Package, permiso: 'h1:ver' }],
    })
  })

  it('el hijo puede llamarse distinto dentro del submenú (`etiquetaEnSubmenu`); fuera de él, no cuenta', () => {
    const modulos: Modulo[] = [
      { ...hijo('/h1', 'Hijo uno', 'h1:ver', 'rojo', 'principal'), etiquetaEnSubmenu: 'Uno en el submenú' },
      { ...modulo('/suelto', 'Suelto', 's:ver', 'principal'), etiquetaEnSubmenu: 'No debe verse' },
    ]
    const yo = crearMe({ permisos: ['h1:ver', 's:ver'] })

    const grupos = gruposDeMenu(modulos, yo, undefined, SUBMENUS_FALSOS)

    expect(forma(grupos, 'principal')).toEqual(['Inicio', ['Rojo', ['Uno en el submenú']], 'Suelto'])
  })

  it('cada hijo respeta su permiso: quien no tiene algunos ve solo los suyos, en el mismo orden', () => {
    const grupos = armar(crearMe({ permisos: ['a:ver', 'h1:ver', 'h3:ver'] }))

    expect(forma(grupos, 'principal')).toEqual(['Inicio', 'Suelto A', ['Rojo', ['Hijo uno', 'Hijo tres']]])
    // Sin ningún permiso del otro submenú, su sección tampoco sale.
    expect(grupos.map((g) => g.clave)).toEqual(['principal'])
  })

  it('sin ningún hijo visible no hay padre; el primero que falta no mueve el lugar del padre', () => {
    const sinHijos = armar(crearMe({ permisos: ['a:ver', 'b:ver'] }))
    expect(forma(sinHijos, 'principal')).toEqual(['Inicio', 'Suelto A', 'Suelto B'])
    expect(submenuDe(sinHijos, 'rojo')).toBeUndefined()

    // Si el primer hijo no se ve, el submenú ocupa el lugar del primero que sí.
    const sinElPrimero = armar(crearMe({ permisos: ['a:ver', 'h2:ver', 'b:ver'] }))
    expect(forma(sinElPrimero, 'principal')).toEqual(['Inicio', 'Suelto A', ['Rojo', ['Hijo dos']], 'Suelto B'])
  })

  it('una sección cuyo único contenido es un submenú sin hijos visibles no aparece', () => {
    expect(armar(crearMe({ permisos: ['a:ver'] })).map((g) => g.clave)).toEqual(['principal'])
    expect(armar(crearMe({ permisos: ['z1:ver'] })).map((g) => g.clave)).toEqual(['principal', 'administracion'])
    expect(armar(crearMe({ permisos: [] })).map((g) => g.clave)).toEqual(['principal'])
  })

  it('un `submenu` sin definición se trata como un módulo suelto, en su propia sección', () => {
    const modulos = [hijo('/huerfano', 'Huérfano', 'h:ver', 'no-existe', 'administracion')]
    const yo = crearMe({ permisos: ['h:ver'] })

    const grupos = gruposDeMenu(modulos, yo, undefined, SUBMENUS_FALSOS)

    expect(forma(grupos, 'administracion')).toEqual(['Huérfano'])
  })

  it('dos submenús de una misma sección conservan el orden en que aparece su primer hijo', () => {
    const modulos: Modulo[] = [
      hijo('/z1', 'Zeta uno', 'z:ver', 'azul', 'administracion'),
      hijo('/h1', 'Hijo uno', 'h:ver', 'rojo', 'administracion'),
    ]
    const dosEnAdministracion: DefinicionDeSubmenu[] = [
      { clave: 'rojo', etiqueta: 'Rojo', icono: Box, seccion: 'administracion' },
      { clave: 'azul', etiqueta: 'Azul', icono: Settings, seccion: 'administracion' },
    ]
    const yo = crearMe({ permisos: ['z:ver', 'h:ver'] })

    const grupos = gruposDeMenu(modulos, yo, undefined, dosEnAdministracion)

    expect(forma(grupos, 'administracion')).toEqual([['Azul', ['Zeta uno']], ['Rojo', ['Hijo uno']]])
  })
})

describe('submenusDeLaRuta', () => {
  const modulos: Modulo[] = [
    hijo('/alfa', 'Alfa', 'usuarios:gestionar', 'rojo', 'principal'),
    hijo('/beta', 'Beta', 'auditoria:ver', 'azul', 'administracion'),
    modulo('/suelto', 'Suelto', 'usuarios:gestionar', 'administracion'),
  ]
  const grupos = gruposDeMenu(modulos, meAdministrador, undefined, SUBMENUS_FALSOS)

  it.each([
    ['/alfa', ['rojo']],
    ['/alfa/12', ['rojo']],
    ['/alfa/', ['rojo']],
    ['/beta/3/editar', ['azul']],
  ])('%s abre %j', (ruta, esperado) => {
    expect(submenusDeLaRuta(grupos, ruta)).toEqual(esperado)
  })

  it.each(['/', '/suelto', '/suelto/5', '/alfax', '/alf', '/otra'])('%s no pertenece a ningún submenú', (ruta) => {
    expect(submenusDeLaRuta(grupos, ruta)).toEqual([])
  })

  it('solo cuenta los hijos que la persona ve: sin permiso para la página, no hay submenú que abrir', () => {
    const sinPermisos = gruposDeMenu(modulos, meOperador, undefined, SUBMENUS_FALSOS)

    expect(submenusDeLaRuta(sinPermisos, '/alfa')).toEqual([])
    expect(submenusDeLaRuta([], '/alfa')).toEqual([])
  })
})

describe('secciones plegadas y submenús abiertos — almacenamiento', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('por defecto no hay ninguna sección plegada ni ningún submenú abierto', () => {
    expect(leerSeccionesPlegadas()).toEqual([])
    expect(leerSubmenusAbiertos()).toEqual([])
  })

  it('guarda y recuerda cuáles están abiertos o plegados, cada lista en su clave', () => {
    guardarSubmenusAbiertos(['rojo', 'azul'])
    guardarSeccionesPlegadas(['administracion'])

    expect(window.localStorage.getItem(CLAVE_SUBMENUS_ABIERTOS)).toBe('["rojo","azul"]')
    expect(window.localStorage.getItem(CLAVE_SECCIONES_PLEGADAS)).toBe('["administracion"]')
    expect(leerSubmenusAbiertos()).toEqual(['rojo', 'azul'])
    expect(leerSeccionesPlegadas()).toEqual(['administracion'])

    guardarSubmenusAbiertos([])
    expect(leerSubmenusAbiertos()).toEqual([])
  })

  it('un valor dañado, o que no es una lista, se trata como ninguno', () => {
    window.localStorage.setItem(CLAVE_SUBMENUS_ABIERTOS, '{no es json')
    window.localStorage.setItem(CLAVE_SECCIONES_PLEGADAS, '{"rojo":true}')

    expect(leerSubmenusAbiertos()).toEqual([])
    expect(leerSeccionesPlegadas()).toEqual([])
  })

  it('de una lista mezclada solo se conservan las claves de texto', () => {
    window.localStorage.setItem(CLAVE_SUBMENUS_ABIERTOS, JSON.stringify(['rojo', 3, null, 'azul']))

    expect(leerSubmenusAbiertos()).toEqual(['rojo', 'azul'])
  })

  it('si el almacenamiento falla al leer, no lanza y devuelve ninguno', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError')
    })

    expect(() => leerSubmenusAbiertos()).not.toThrow()
    expect(leerSubmenusAbiertos()).toEqual([])
    expect(leerSeccionesPlegadas()).toEqual([])
  })

  it('si el almacenamiento falla al escribir, no lanza', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('cuota', 'QuotaExceededError')
    })

    expect(() => {
      guardarSubmenusAbiertos(['rojo'])
      guardarSeccionesPlegadas(['principal'])
    }).not.toThrow()
  })
})
