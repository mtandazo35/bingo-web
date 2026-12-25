/**
 * El diseño de la aplicación (`AppLayout`) con módulos de ejemplo inyectados en la prueba (nunca en `MODULOS`):
 * barra superior (nombre, tema, persona), menú por secciones según los permisos, submenús desplegables, menú
 * contraíble que se recuerda, panel móvil y lo básico de accesibilidad (landmarks, nombres, teclado).
 */
import { useRoutes } from 'react-router'
import { screen, waitFor, within } from '@testing-library/react'
import { Box, Package, Settings, Users, Wrench } from 'lucide-react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NOMBRE_APLICACION } from '@/lib/useTituloDeDocumento'
import { crearMe, meAdministrador, meOperador } from '@/test/fixtures'
import { renderConAplicacion, type OpcionesRender } from '@/test/render'
import { crearPuerta } from '@/test/soporte'
import { AppLayout } from './AppLayout'
import { CLAVE_MENU_CONTRAIDO, CLAVE_SECCIONES_PLEGADAS, CLAVE_SUBMENUS_ABIERTOS } from './menu'
import { rutasDeModulos, type DefinicionDeSubmenu, type Modulo } from './modulos'
import { NotFoundPage } from './NotFoundPage'

/** Un módulo de ejemplo con su única pantalla (un `h1`), para poder entrar en su ruta. */
function ejemplo(parcial: Omit<Modulo, 'rutas'> & { titulo: string }): Modulo {
  const { titulo, ...modulo } = parcial
  return { ...modulo, rutas: [{ index: true, element: <h1>{titulo}</h1> }] }
}

/** Principal: suelto, pide `usuarios:gestionar`. */
const ALFA = ejemplo({
  ruta: '/alfa',
  etiqueta: 'Alfa',
  icono: Box,
  permiso: 'usuarios:gestionar',
  seccion: 'principal',
  titulo: 'Pantalla de alfa',
})
/** Administración, dentro del submenú «Ajustes»: pide `auditoria:ver`. */
const BETA = ejemplo({
  ruta: '/beta',
  etiqueta: 'Beta',
  icono: Package,
  permiso: 'auditoria:ver',
  seccion: 'administracion',
  submenu: 'ajustes',
  titulo: 'Pantalla de beta',
})
/** Administración, dentro del submenú «Ajustes», con otro nombre dentro de él: pide `usuarios:gestionar`. */
const GAMMA = ejemplo({
  ruta: '/gamma',
  etiqueta: 'Gamma',
  etiquetaEnSubmenu: 'Gamma del submenú',
  icono: Users,
  permiso: 'usuarios:gestionar',
  seccion: 'administracion',
  submenu: 'ajustes',
  titulo: 'Pantalla de gamma',
})
/** Administración, suelto, después del submenú: pide `auditoria:ver`. */
const DELTA = ejemplo({
  ruta: '/delta',
  etiqueta: 'Delta',
  icono: Wrench,
  permiso: 'auditoria:ver',
  seccion: 'administracion',
  titulo: 'Pantalla de delta',
})

const MODULOS_DE_PRUEBA: readonly Modulo[] = [ALFA, BETA, GAMMA, DELTA]
const SUBMENUS_DE_PRUEBA: readonly DefinicionDeSubmenu[] = [
  { clave: 'ajustes', etiqueta: 'Ajustes', icono: Settings, seccion: 'administracion' },
]

function Rutas() {
  return useRoutes([
    {
      element: <AppLayout modulos={MODULOS_DE_PRUEBA} submenus={SUBMENUS_DE_PRUEBA} />,
      children: [
        { path: '/', element: <h1>Pantalla de inicio</h1> },
        ...rutasDeModulos(MODULOS_DE_PRUEBA),
        { path: '*', element: <NotFoundPage /> },
      ],
    },
  ])
}

beforeEach(() => {
  window.localStorage.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
})

function renderizar(opciones: OpcionesRender = {}) {
  return renderConAplicacion(<Rutas />, { ruta: '/', usuario: meAdministrador, ...opciones })
}

const menu = () => screen.getByRole('navigation', { name: 'Navegación principal' })
const barra = () => screen.getByRole('complementary')
const cabecera = () => screen.getByRole('banner')

/** El menú dentro de un contenedor (el panel móvil): la barra superior también tiene su propio contenido. */
const menuDe = (raiz: HTMLElement) => within(raiz).getByRole('navigation', { name: 'Navegación principal' })

const ROTULOS_DE_SECCION = ['Principal', 'Administración']

/** Los rótulos de sección del menú, en orden (las listas de los submenús también llevan nombre: no cuentan). */
function rotulos(): string[] {
  return within(menu())
    .queryAllByRole('list')
    .filter((lista) => lista.hasAttribute('aria-labelledby'))
    .map((lista) => lista.getAttribute('aria-labelledby') ?? '')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .filter((texto) => ROTULOS_DE_SECCION.includes(texto))
}

/** Las entradas directas de una sección, por su rótulo y en orden: cada enlace suelto y el padre de cada submenú. */
function enSeccion(rotulo: string): string[] {
  const lista = screen.getByRole('list', { name: rotulo })
  return Array.from(lista.children).map((entrada) => entrada.querySelector('a, button')?.textContent ?? '')
}

/** Los elementos `<a>` de un submenú, por el nombre de su padre, AUNQUE esté plegado. */
function enlacesCrudosDe(submenu: string): HTMLAnchorElement[] {
  const padre = within(menu()).getByRole('button', { name: submenu })
  const lista = document.getElementById(padre.getAttribute('aria-controls') ?? '')
  return lista === null ? [] : Array.from(lista.querySelectorAll('a'))
}

/** Los enlaces de un submenú (texto y ruta), por el nombre de su padre. */
const enlacesDe = (submenu: string) =>
  enlacesCrudosDe(submenu).map((enlace) => [enlace.textContent ?? '', enlace.getAttribute('href') ?? ''])

/** Los nombres de los enlaces de un submenú, en orden. */
const hijosDe = (submenu: string) => enlacesDe(submenu).map(([nombre]) => nombre)

describe('AppLayout — menú por secciones', () => {
  it('Administrador: todas las secciones con módulos, el submenú y sus elementos, en el orden de la lista', () => {
    renderizar({ usuario: meAdministrador })

    expect(rotulos()).toEqual(['Principal', 'Administración'])
    expect(enSeccion('Principal')).toEqual(['Inicio', 'Alfa'])
    // El submenú ocupa el lugar de su primer hijo; «Delta», suelto, queda detrás.
    expect(enSeccion('Administración')).toEqual(['Ajustes', 'Delta'])
    expect(hijosDe('Ajustes')).toEqual(['Beta', 'Gamma del submenú'])
  })

  it('con un solo permiso ve solo lo suyo: cada entrada pide el suyo, también dentro del submenú', () => {
    renderizar({ usuario: crearMe({ permisos: ['auditoria:ver'] }) })

    expect(rotulos()).toEqual(['Principal', 'Administración'])
    expect(enSeccion('Principal')).toEqual(['Inicio'])
    expect(enSeccion('Administración')).toEqual(['Ajustes', 'Delta'])
    expect(hijosDe('Ajustes')).toEqual(['Beta'])
    expect(within(menu()).queryByText('Alfa')).not.toBeInTheDocument()
  })

  it('sin permisos (Operador) solo hay «Inicio»: la sección Administración y el submenú no existen', () => {
    renderizar({ usuario: meOperador })

    expect(rotulos()).toEqual(['Principal'])
    expect(enSeccion('Principal')).toEqual(['Inicio'])
    expect(within(menu()).queryByText('Administración')).not.toBeInTheDocument()
    expect(within(menu()).queryByRole('button', { name: 'Ajustes' })).not.toBeInTheDocument()
    expect(within(menu()).queryByText('Delta')).not.toBeInTheDocument()
  })

  it('sin usuario el menú muestra solo lo que no pide permiso', () => {
    renderizar({ usuario: null })

    expect(rotulos()).toEqual(['Principal'])
    expect(within(menu()).getAllByRole('link').map((e) => e.textContent)).toEqual(['Inicio'])
  })

  it('ninguna sección del menú queda vacía, para ningún rol', () => {
    for (const usuario of [meAdministrador, meOperador, crearMe({ permisos: ['auditoria:ver'] }), null]) {
      const { unmount } = renderizar({ usuario })
      for (const lista of within(menu()).getAllByRole('list')) {
        if (lista.hasAttribute('aria-labelledby')) {
          expect(within(lista).getAllByRole('listitem').length).toBeGreaterThan(0)
        }
      }
      unmount()
    }
  })

  it('los rótulos de sección son texto pequeño y gris en mayúsculas (CSS) y botones que pliegan la sección', () => {
    renderizar()

    const rotulo = within(menu()).getByRole('button', { name: 'Administración' })
    expect(rotulo.className).toMatch(/uppercase/)
    expect(rotulo.className).toMatch(/text-muted-foreground/)
    expect(rotulo.className).toMatch(/text-\[11px\]/)
    expect(rotulo.closest('a')).toBeNull()
  })

  it('cada elemento enlaza a la ruta de su módulo; los hijos del submenú, también', () => {
    renderizar()

    for (const [nombre, ruta] of [
      ['Inicio', '/'],
      ['Alfa', '/alfa'],
      ['Delta', '/delta'],
    ] as const) {
      expect(within(menu()).getByRole('link', { name: nombre }), nombre).toHaveAttribute('href', ruta)
    }
    expect(enlacesDe('Ajustes')).toEqual([
      ['Beta', '/beta'],
      ['Gamma del submenú', '/gamma'],
    ])
  })

  it('el elemento activo lleva aria-current, el fondo resaltado del menú y la barra de acento', () => {
    renderizar({ ruta: '/' })

    const inicio = within(menu()).getByRole('link', { name: 'Inicio' })
    expect(inicio).toHaveAttribute('aria-current', 'page')
    expect(inicio.className).toMatch(/bg-sidebar-accent /)
    expect(inicio.className).toMatch(/shadow-\[inset_3px_0_0_var\(--sidebar-ring\)\]/)
    const alfa = within(menu()).getByRole('link', { name: 'Alfa' })
    expect(alfa).not.toHaveAttribute('aria-current')
    expect(alfa.className).not.toMatch(/shadow-\[inset/)
  })

  it('«Inicio» solo está activo en «/», no en las demás pantallas', async () => {
    renderizar({ ruta: '/alfa' })

    await screen.findByRole('heading', { level: 1, name: 'Pantalla de alfa' })
    expect(within(menu()).getByRole('link', { name: 'Inicio' })).not.toHaveAttribute('aria-current')
    expect(within(menu()).getByRole('link', { name: 'Alfa' })).toHaveAttribute('aria-current', 'page')
  })

  it('cada elemento es un blanco táctil de al menos 44 px de alto', () => {
    renderizar()

    for (const enlace of within(menu()).getAllByRole('link')) {
      expect(enlace.className, enlace.textContent ?? '').toMatch(/min-h-11/)
    }
    // También el padre del submenú y sus hijos (aunque estén plegados).
    expect(within(menu()).getByRole('button', { name: 'Ajustes' }).className).toMatch(/min-h-11/)
    for (const hijo of enlacesCrudosDe('Ajustes')) {
      expect(hijo.className, hijo.textContent ?? '').toMatch(/min-h-11/)
    }
  })
})

describe('AppLayout — barra superior', () => {
  it('muestra el nombre de la aplicación, el selector de tema y la persona', () => {
    renderizar()

    expect(within(cabecera()).getByText(NOMBRE_APLICACION)).toBeInTheDocument()
    const tema = within(cabecera()).getByRole('group', { name: 'Tema de la interfaz' })
    expect(within(tema).getAllByRole('button').map((b) => b.textContent)).toEqual(['Claro', 'Oscuro', 'Sistema'])
    expect(within(cabecera()).getByText('Ana Pérez')).toBeInTheDocument()
    expect(within(cabecera()).getByText('Administrador')).toBeInTheDocument()
  })

  it('las iniciales de la persona son decorativas (el nombre ya está en el texto)', () => {
    renderizar()

    const iniciales = within(cabecera()).getByText('AP')
    expect(iniciales).toHaveAttribute('aria-hidden', 'true')
  })

  it('sin usuario no pinta la persona, ni dice «Sin sesión», ni ofrece salir', () => {
    renderizar({ usuario: null })

    expect(screen.queryByText('Sin sesión')).not.toBeInTheDocument()
    expect(within(cabecera()).queryByRole('button', { name: /cuenta de/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /cerrar sesión/i })).not.toBeInTheDocument()
  })

  it('el selector de tema funciona desde la barra superior', async () => {
    const { user } = renderizar()

    await user.click(within(cabecera()).getByRole('button', { name: 'Oscuro' }))

    expect(document.documentElement).toHaveClass('dark')
    expect(within(cabecera()).getByRole('button', { name: 'Oscuro' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(cabecera()).getByRole('button', { name: 'Claro' }))
    expect(document.documentElement).not.toHaveClass('dark')
  })

  it('el selector de tema no está en el menú lateral', () => {
    renderizar()

    expect(within(barra()).queryByRole('group', { name: 'Tema de la interfaz' })).not.toBeInTheDocument()
  })

  it('el botón que abre el menú en pantallas pequeñas mide 44 px y está oculto desde 1024 px', () => {
    renderizar()

    const boton = screen.getByRole('button', { name: 'Abrir el menú' })
    expect(boton.className).toMatch(/size-11/)
    expect(boton.className).toMatch(/lg:hidden/)
  })

  it('solo usa colores del tema: ni #hex ni escalas fijas como bg-red-500', () => {
    const { container } = renderizar()

    const colores = 'red|orange|amber|yellow|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|pink|rose'
    const grises = 'slate|gray|zinc|neutral|stone'
    const escalaFija = new RegExp(`\\b(?:bg|text|border|ring)-(?:${colores}|${grises})-\\d{2,3}\\b`)

    expect(container.innerHTML).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(container.innerHTML).not.toMatch(escalaFija)
  })
})

describe('AppLayout — menú de la persona', () => {
  const botonCuenta = () => within(cabecera()).getByRole('button', { name: 'Cuenta de Ana Pérez' })
  const opcionSalir = () => screen.findByRole('menuitem', { name: 'Cerrar sesión' })

  it('la persona es un botón de 44 px que abre un menú con sus datos y «Cerrar sesión»', async () => {
    const { user } = renderizar()
    // Con el menú abierto Radix oculta el resto de la página a las tecnologías de apoyo: se guarda el botón antes.
    const boton = botonCuenta()
    expect(boton).toHaveAttribute('aria-haspopup', 'menu')
    expect(boton).toHaveAttribute('aria-expanded', 'false')
    expect(boton.className).toMatch(/h-11/)

    await user.click(boton)

    const menuPersona = await screen.findByRole('menu')
    expect(boton).toHaveAttribute('aria-expanded', 'true')
    expect(within(menuPersona).getByText('Ana Pérez')).toBeInTheDocument()
    expect(within(menuPersona).getByText('ana@ejemplo.test')).toBeInTheDocument()
    expect(within(menuPersona).getByText('Administrador')).toBeInTheDocument()
    expect((await opcionSalir()).className).toMatch(/min-h-11/)
  })

  it('en pantallas pequeñas el nombre y el rol quedan solo para lectores de pantalla', () => {
    renderizar()

    expect(within(botonCuenta()).getByText('Ana Pérez').parentElement?.className).toMatch(/max-sm:sr-only/)
  })

  it('«Cerrar sesión» llama a logout del proveedor, una vez', async () => {
    const { user, auth } = renderizar()
    await user.click(botonCuenta())

    await user.click(await opcionSalir())

    expect(auth.logout).toHaveBeenCalledTimes(1)
    await waitFor(() => {
      expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    })
  })

  it('mientras el cierre sigue en curso no se repite la petición', async () => {
    const puerta = crearPuerta()
    const logout = vi.fn(() => puerta.cerrada)
    const { user } = renderizar({ auth: { logout } })
    await user.click(botonCuenta())
    await user.click(await opcionSalir())

    await user.click(botonCuenta())
    await user.click(await opcionSalir())

    expect(logout).toHaveBeenCalledTimes(1)
    // Terminado el cierre, se puede volver a pedir.
    puerta.abrir()
    await user.click(botonCuenta())
    await user.click(await opcionSalir())
    expect(logout).toHaveBeenCalledTimes(2)
  })

  it('con el teclado: Intro abre el menú, el foco entra en él y Escape lo cierra devolviendo el foco', async () => {
    const { user } = renderizar()
    botonCuenta().focus()

    await user.keyboard('{Enter}')

    expect(await opcionSalir()).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Cerrar sesión' })).toHaveFocus())
    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    })
    expect(botonCuenta()).toHaveFocus()
  })
})

describe('AppLayout — secciones plegables', () => {
  it('cada sección se pliega y despliega con su rótulo, y se recuerda', async () => {
    const { user, unmount } = renderizar()
    const rotulo = within(menu()).getByRole('button', { name: 'Administración' })
    expect(rotulo).toHaveAttribute('aria-expanded', 'true')
    expect(within(menu()).getByRole('link', { name: 'Delta' })).toBeVisible()

    await user.click(rotulo)

    expect(rotulo).toHaveAttribute('aria-expanded', 'false')
    expect(within(menu()).queryByRole('link', { name: 'Delta' })).not.toBeInTheDocument()
    // Las demás secciones siguen abiertas.
    expect(within(menu()).getByRole('link', { name: 'Alfa' })).toBeVisible()
    expect(window.localStorage.getItem(CLAVE_SECCIONES_PLEGADAS)).toContain('administracion')

    unmount()
    renderizar()
    expect(within(menu()).getByRole('button', { name: 'Administración' })).toHaveAttribute('aria-expanded', 'false')

    await user.click(within(menu()).getByRole('button', { name: 'Administración' }))
    expect(within(menu()).getByRole('link', { name: 'Delta' })).toBeVisible()
  })

  it('plegar una sección esconde también sus submenús', async () => {
    const { user } = renderizar()
    await user.click(within(menu()).getByRole('button', { name: 'Administración' }))

    expect(within(menu()).queryByRole('button', { name: 'Ajustes' })).not.toBeInTheDocument()
  })

  it('con el menú contraído a iconos se ven todas las secciones', async () => {
    window.localStorage.setItem(CLAVE_SECCIONES_PLEGADAS, JSON.stringify(['administracion']))
    const { user } = renderizar()
    await user.click(within(barra()).getByRole('button', { name: 'Contraer el menú lateral' }))

    expect(within(menu()).getByRole('link', { name: 'Delta' })).toBeInTheDocument()
  })

  it('un valor dañado en el almacenamiento no rompe el menú', () => {
    window.localStorage.setItem(CLAVE_SECCIONES_PLEGADAS, '{no es json')
    renderizar()

    expect(within(menu()).getByRole('button', { name: 'Administración' })).toHaveAttribute('aria-expanded', 'true')
  })
})

/** El padre de un submenú plegado que contiene la página actual lleva el fondo resaltado (no el `hover:` del resto). */
const RESALTADO = /(?:^|\s)bg-sidebar-accent(?:\s|$)/

describe('AppLayout — submenús desplegables', () => {
  it('«Ajustes» es un submenú de «Administración»: plegado, con su icono y sus hijos en orden', () => {
    renderizar()

    expect(enSeccion('Administración')).toEqual(['Ajustes', 'Delta'])
    expect(hijosDe('Ajustes')).toEqual(['Beta', 'Gamma del submenú'])
    const padre = within(menu()).getByRole('button', { name: 'Ajustes' })
    expect(padre).toHaveAttribute('aria-expanded', 'false')
    expect(padre.querySelector('svg')).not.toBeNull()
    // Plegado, sus hijos no se pueden alcanzar, y los módulos del submenú no salen sueltos con su nombre de módulo.
    expect(within(menu()).queryByRole('link', { name: 'Beta' })).not.toBeInTheDocument()
    expect(within(menu()).queryByText('Gamma')).not.toBeInTheDocument()
  })

  it('el submenú es un botón (no un enlace) con aria-expanded y aria-controls hacia su lista con nombre', () => {
    renderizar()

    const padre = within(menu()).getByRole('button', { name: 'Ajustes' })
    expect(padre.closest('a')).toBeNull()
    expect(padre).toHaveAttribute('aria-expanded', 'false')
    const lista = document.getElementById(padre.getAttribute('aria-controls') ?? '')
    expect(lista?.tagName).toBe('UL')
    expect(lista).toHaveAttribute('aria-labelledby', padre.id)
  })

  it('el padre despliega y pliega sus hijos con aria-expanded', async () => {
    const { user } = renderizar()
    const padre = within(menu()).getByRole('button', { name: 'Ajustes' })

    await user.click(padre)

    expect(padre).toHaveAttribute('aria-expanded', 'true')
    expect(within(menu()).getByRole('list', { name: 'Ajustes' })).toBeVisible()
    expect(within(menu()).getByRole('link', { name: 'Beta' })).toBeVisible()

    await user.click(padre)

    expect(padre).toHaveAttribute('aria-expanded', 'false')
    expect(within(menu()).queryByRole('link', { name: 'Beta' })).not.toBeInTheDocument()
  })

  it('se maneja con el teclado: Intro y Espacio lo alternan y el tabulador entra en sus hijos', async () => {
    const { user } = renderizar()
    const padre = within(menu()).getByRole('button', { name: 'Ajustes' })
    padre.focus()

    await user.keyboard('{Enter}')

    expect(padre).toHaveAttribute('aria-expanded', 'true')
    expect(padre).toHaveFocus()
    await user.tab()
    expect(within(menu()).getByRole('link', { name: 'Beta' })).toHaveFocus()

    padre.focus()
    await user.keyboard(' ')

    expect(padre).toHaveAttribute('aria-expanded', 'false')
    expect(padre).toHaveFocus()
  })

  it('al entrar por una página de un submenú llega desplegado y su hijo queda marcado como activo', () => {
    renderizar({ ruta: '/beta' })

    expect(screen.getByRole('heading', { level: 1, name: 'Pantalla de beta' })).toBeInTheDocument()
    expect(within(menu()).getByRole('button', { name: 'Ajustes' })).toHaveAttribute('aria-expanded', 'true')
    const beta = within(menu()).getByRole('link', { name: 'Beta' })
    expect(beta).toHaveAttribute('aria-current', 'page')
    expect(beta.className).toMatch(/bg-sidebar-accent /)
    expect(beta.className).toMatch(/shadow-\[inset_3px_0_0_var\(--sidebar-ring\)\]/)
    expect(within(menu()).getByRole('link', { name: 'Gamma del submenú' })).not.toHaveAttribute('aria-current')
  })

  it('una subruta de un hijo también abre su submenú', () => {
    renderizar({ ruta: '/beta/no/existe' })

    expect(screen.getByRole('heading', { name: 'Página no encontrada' })).toBeInTheDocument()
    expect(within(menu()).getByRole('button', { name: 'Ajustes' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('si se pliega el submenú de la página actual, el padre se resalta para no perder la posición', async () => {
    const { user } = renderizar({ ruta: '/beta' })
    const padre = within(menu()).getByRole('button', { name: 'Ajustes' })
    expect(padre.className).not.toMatch(RESALTADO)

    await user.click(padre)

    expect(padre).toHaveAttribute('aria-expanded', 'false')
    expect(padre.className).toMatch(RESALTADO)
  })

  it('se recuerda qué submenús están abiertos al volver a montar el diseño', async () => {
    const { user, unmount } = renderizar()
    await user.click(within(menu()).getByRole('button', { name: 'Ajustes' }))
    expect(window.localStorage.getItem(CLAVE_SUBMENUS_ABIERTOS)).toBe(JSON.stringify(['ajustes']))
    unmount()

    renderizar()

    expect(within(menu()).getByRole('button', { name: 'Ajustes' })).toHaveAttribute('aria-expanded', 'true')
    expect(within(menu()).getByRole('link', { name: 'Beta' })).toBeVisible()
  })

  it('un valor dañado en el almacenamiento no rompe el menú: el submenú queda plegado', () => {
    window.localStorage.setItem(CLAVE_SUBMENUS_ABIERTOS, '{no es json')
    renderizar()

    expect(within(menu()).getByRole('button', { name: 'Ajustes' })).toHaveAttribute('aria-expanded', 'false')
  })

  it('un valor guardado con datos ajenos solo abre los submenús que existen', () => {
    window.localStorage.setItem(CLAVE_SUBMENUS_ABIERTOS, JSON.stringify(['ajustes', 3, 'no-existe']))
    renderizar()

    expect(within(menu()).getByRole('button', { name: 'Ajustes' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('si el almacenamiento falla (leer y escribir), el submenú se despliega igual', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError')
    })
    const { user } = renderizar()

    await user.click(within(menu()).getByRole('button', { name: 'Ajustes' }))

    expect(within(menu()).getByRole('button', { name: 'Ajustes' })).toHaveAttribute('aria-expanded', 'true')
    expect(within(menu()).getByRole('link', { name: 'Beta' })).toBeVisible()
  })
})

describe('AppLayout — submenús con el menú contraído', () => {
  beforeEach(() => {
    window.localStorage.setItem(CLAVE_MENU_CONTRAIDO, '1')
  })

  it('solo se ve el icono del padre, con su nombre accesible, y sus hijos no se alcanzan', () => {
    renderizar()

    const padre = within(menu()).getByRole('button', { name: 'Ajustes' })
    expect(padre).toHaveAttribute('title', 'Ajustes')
    expect(padre).toHaveAttribute('aria-expanded', 'false')
    expect(within(padre).getByText('Ajustes').className).toMatch(/sr-only/)
    expect(padre.querySelector('svg')).not.toBeNull()
    expect(within(menu()).queryByRole('link', { name: 'Beta' })).not.toBeInTheDocument()
  })

  it('aunque el submenú estuviera abierto, contraído solo se ven los padres', () => {
    window.localStorage.setItem(CLAVE_SUBMENUS_ABIERTOS, JSON.stringify(['ajustes']))
    renderizar()

    expect(within(menu()).getByRole('button', { name: 'Ajustes' })).toHaveAttribute('aria-expanded', 'false')
    expect(within(menu()).queryByRole('link', { name: 'Beta' })).not.toBeInTheDocument()
  })

  it('pulsar el icono del padre expande el menú, deja ese submenú abierto y el foco en el padre', async () => {
    const { user } = renderizar()

    await user.click(within(menu()).getByRole('button', { name: 'Ajustes' }))

    expect(barra().className).toMatch(/\bw-72\b/)
    expect(window.localStorage.getItem(CLAVE_MENU_CONTRAIDO)).toBe('0')
    const padre = within(menu()).getByRole('button', { name: 'Ajustes' })
    expect(padre).toHaveAttribute('aria-expanded', 'true')
    expect(padre).not.toHaveAttribute('title')
    expect(padre).toHaveFocus()
    expect(within(menu()).getByRole('link', { name: 'Beta' })).toBeVisible()
    expect(window.localStorage.getItem(CLAVE_SUBMENUS_ABIERTOS)).toBe(JSON.stringify(['ajustes']))
  })

  it('si el submenú ya estaba abierto, al expandir el menú desde su icono sigue abierto (no se pliega)', async () => {
    window.localStorage.setItem(CLAVE_SUBMENUS_ABIERTOS, JSON.stringify(['ajustes']))
    const { user } = renderizar()

    await user.click(within(menu()).getByRole('button', { name: 'Ajustes' }))

    expect(within(menu()).getByRole('button', { name: 'Ajustes' })).toHaveAttribute('aria-expanded', 'true')
    expect(within(menu()).getByRole('link', { name: 'Beta' })).toBeVisible()
  })

  it('el padre del submenú de la página actual se resalta, para saber dónde se está', () => {
    renderizar({ ruta: '/beta' })

    const padre = within(menu()).getByRole('button', { name: 'Ajustes' })
    expect(padre).toHaveAttribute('aria-expanded', 'false')
    expect(padre.className).toMatch(RESALTADO)
  })
})

describe('AppLayout — contraer el menú', () => {
  it('por defecto está expandido y ofrece «Contraer el menú lateral»', () => {
    renderizar()

    expect(barra().className).toMatch(/\bw-72\b/)
    expect(within(barra()).getByRole('button', { name: 'Contraer el menú lateral' })).toBeInTheDocument()
  })

  it('contraer deja solo los iconos, mantiene los nombres accesibles y guarda el estado', async () => {
    const { user } = renderizar()

    await user.click(within(barra()).getByRole('button', { name: 'Contraer el menú lateral' }))

    expect(barra().className).toMatch(/\bw-16\b/)
    expect(barra().className).not.toMatch(/\bw-72\b/)
    expect(within(barra()).getByRole('button', { name: 'Expandir el menú lateral' })).toBeInTheDocument()
    // El texto sigue ahí para lectores de pantalla (y como `title` para el ratón).
    const alfa = within(menu()).getByRole('link', { name: 'Alfa' })
    expect(alfa).toHaveAttribute('title', 'Alfa')
    expect(within(alfa).getByText('Alfa').className).toMatch(/sr-only/)
    expect(within(menu()).getByText('Administración').className).toMatch(/sr-only/)
    expect(window.localStorage.getItem(CLAVE_MENU_CONTRAIDO)).toBe('1')
  })

  it('el contenido se hace sitio: el margen de la página sigue al ancho de la barra', async () => {
    const { user } = renderizar()
    const principal = () => screen.getByRole('main').parentElement

    expect(principal()?.className).toMatch(/lg:pl-72/)
    await user.click(within(barra()).getByRole('button', { name: 'Contraer el menú lateral' }))
    expect(principal()?.className).toMatch(/lg:pl-16/)
    expect(principal()?.className).not.toMatch(/lg:pl-72/)
  })

  it('expandir de nuevo lo deja como estaba y guarda 0', async () => {
    const { user } = renderizar()
    await user.click(within(barra()).getByRole('button', { name: 'Contraer el menú lateral' }))

    await user.click(within(barra()).getByRole('button', { name: 'Expandir el menú lateral' }))

    expect(barra().className).toMatch(/\bw-72\b/)
    expect(within(menu()).getByText('Administración').className).not.toMatch(/sr-only/)
    expect(window.localStorage.getItem(CLAVE_MENU_CONTRAIDO)).toBe('0')
  })

  it('se recuerda: al volver a montar el diseño sigue contraído', async () => {
    const { user, unmount } = renderizar()
    await user.click(within(barra()).getByRole('button', { name: 'Contraer el menú lateral' }))
    unmount()

    renderizar()

    expect(barra().className).toMatch(/\bw-16\b/)
    expect(within(barra()).getByRole('button', { name: 'Expandir el menú lateral' })).toBeInTheDocument()
  })

  it('un valor guardado «1» arranca contraído; cualquier otro, expandido', () => {
    window.localStorage.setItem(CLAVE_MENU_CONTRAIDO, '1')
    const { unmount } = renderizar()
    expect(barra().className).toMatch(/\bw-16\b/)
    unmount()

    window.localStorage.setItem(CLAVE_MENU_CONTRAIDO, 'basura')
    renderizar()
    expect(barra().className).toMatch(/\bw-72\b/)
  })

  it('si el almacenamiento falla (leer y escribir), el menú sigue funcionando', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError')
    })
    const { user } = renderizar()
    expect(barra().className).toMatch(/\bw-72\b/)

    await user.click(within(barra()).getByRole('button', { name: 'Contraer el menú lateral' }))

    expect(barra().className).toMatch(/\bw-16\b/)
    expect(within(menu()).getByRole('link', { name: 'Alfa' })).toBeInTheDocument()
    await user.click(within(barra()).getByRole('button', { name: 'Expandir el menú lateral' }))
    expect(barra().className).toMatch(/\bw-72\b/)
  })

  it('el botón de contraer es un blanco táctil de 44 px', () => {
    renderizar()

    expect(within(barra()).getByRole('button', { name: 'Contraer el menú lateral' }).className).toMatch(/size-11/)
  })

  it('navegar con el menú contraído funciona igual', async () => {
    window.localStorage.setItem(CLAVE_MENU_CONTRAIDO, '1')
    const { user } = renderizar()

    await user.click(within(menu()).getByRole('link', { name: 'Alfa' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Pantalla de alfa' })).toBeInTheDocument()
  })
})

describe('AppLayout — panel móvil', () => {
  it('abre el mismo menú por secciones, sin botón de contraer', async () => {
    const { user } = renderizar()

    await user.click(screen.getByRole('button', { name: 'Abrir el menú' }))

    const panel = await screen.findByRole('dialog', { name: 'Menú' })
    expect(within(panel).getByText('Principal')).toBeInTheDocument()
    expect(within(panel).getByText('Administración')).toBeInTheDocument()
    expect(within(panel).getByRole('link', { name: 'Inicio' })).toBeInTheDocument()
    expect(within(panel).getByRole('link', { name: 'Alfa' })).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: /menú lateral/ })).not.toBeInTheDocument()
  })

  it('los submenús del panel se despliegan con su padre y están plegados al abrirlo', async () => {
    const { user } = renderizar()
    await user.click(screen.getByRole('button', { name: 'Abrir el menú' }))
    const panel = await screen.findByRole('dialog')
    const padre = within(menuDe(panel)).getByRole('button', { name: 'Ajustes' })
    expect(padre).toHaveAttribute('aria-expanded', 'false')
    expect(within(panel).queryByRole('link', { name: 'Beta' })).not.toBeInTheDocument()

    await user.click(padre)

    expect(padre).toHaveAttribute('aria-expanded', 'true')
    expect(within(panel).getByRole('link', { name: 'Beta' })).toBeVisible()
  })

  it('al elegir un hijo de un submenú el panel se cierra y se abre su página', async () => {
    const { user } = renderizar()
    await user.click(screen.getByRole('button', { name: 'Abrir el menú' }))
    const panel = await screen.findByRole('dialog')
    await user.click(within(menuDe(panel)).getByRole('button', { name: 'Ajustes' }))

    await user.click(within(panel).getByRole('link', { name: 'Beta' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(await screen.findByRole('heading', { level: 1, name: 'Pantalla de beta' })).toBeInTheDocument()
  })

  it('aunque la barra de escritorio esté contraída, el panel se ve completo', async () => {
    window.localStorage.setItem(CLAVE_MENU_CONTRAIDO, '1')
    const { user } = renderizar()

    await user.click(screen.getByRole('button', { name: 'Abrir el menú' }))

    const panel = await screen.findByRole('dialog')
    expect(within(panel).getByText('Administración').className).not.toMatch(/sr-only/)
  })

  it('al elegir un elemento el panel se cierra', async () => {
    const { user } = renderizar({ ruta: '/alfa' })
    await user.click(screen.getByRole('button', { name: 'Abrir el menú' }))
    const panel = await screen.findByRole('dialog')

    await user.click(within(panel).getByRole('link', { name: 'Inicio' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(await screen.findByRole('heading', { level: 1, name: 'Pantalla de inicio' })).toBeInTheDocument()
  })

  it('se puede cerrar con Escape y el foco vuelve al botón que lo abrió', async () => {
    const { user } = renderizar()
    const boton = screen.getByRole('button', { name: 'Abrir el menú' })
    await user.click(boton)
    await screen.findByRole('dialog')

    await user.keyboard('{Escape}')

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(boton).toHaveFocus()
  })
})

describe('AppLayout — accesibilidad básica', () => {
  it('tiene un único main, una barra superior, una navegación con nombre y una barra lateral', () => {
    renderizar()

    expect(screen.getAllByRole('main')).toHaveLength(1)
    expect(screen.getAllByRole('banner')).toHaveLength(1)
    expect(screen.getAllByRole('navigation', { name: 'Navegación principal' })).toHaveLength(1)
    expect(screen.getAllByRole('complementary')).toHaveLength(1)
  })

  it('el primer tabulador lleva a «Saltar al contenido», que apunta al main', async () => {
    const { user } = renderizar()

    await user.tab()

    const salto = screen.getByRole('link', { name: 'Saltar al contenido' })
    expect(salto).toHaveFocus()
    expect(salto).toHaveAttribute('href', '#contenido')
    expect(screen.getByRole('main')).toHaveAttribute('id', 'contenido')
  })

  it('el foco entra en el menú con el teclado y los iconos no ensucian los nombres', async () => {
    const { user } = renderizar()
    const contraer = within(barra()).getByRole('button', { name: 'Contraer el menú lateral' })
    contraer.focus()

    await user.tab()
    expect(within(menu()).getByRole('button', { name: 'Principal' })).toHaveFocus()
    await user.tab()
    expect(within(menu()).getByRole('link', { name: 'Inicio' })).toHaveFocus()
    for (const icono of document.querySelectorAll('svg')) {
      expect(icono.getAttribute('aria-hidden')).toBe('true')
    }
  })

  it('contraer con el teclado (Intro) funciona y el foco se queda en el botón', async () => {
    const { user } = renderizar()
    const contraer = within(barra()).getByRole('button', { name: 'Contraer el menú lateral' })
    contraer.focus()

    await user.keyboard('{Enter}')

    expect(within(barra()).getByRole('button', { name: 'Expandir el menú lateral' })).toHaveFocus()
  })

  it('todos los enlaces y botones del diseño tienen nombre accesible', () => {
    renderizar()

    for (const elemento of [...screen.getAllByRole('link'), ...screen.getAllByRole('button')]) {
      expect(elemento).toHaveAccessibleName()
    }
  })
})
