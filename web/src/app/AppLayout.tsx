/**
 * Estructura de la aplicación (docs/interfaz.md sección 2): barra superior con el nombre de la aplicación, el
 * selector de tema y la persona; menú lateral por secciones; y el contenido de cada pantalla en `<main>`.
 *
 *  - Desde 1024 px el menú es una barra lateral fija, contraíble a iconos (la elección se recuerda).
 *  - Bajo 1024 px el menú se abre desde la barra superior en un panel deslizable (`Sheet`).
 *  - La persona de la barra superior (iniciales, nombre y rol) abre un menú con «Cerrar sesión» (`MenuDePersona`).
 *  - Solo se monta con sesión iniciada: el router lo envuelve en `RequireAuth`. Si `usuario` fuera `null`, no se
 *    pinta la persona y el menú muestra solo lo que no pide permiso.
 *
 * `modulos` y `submenus` valen `MODULOS` y `SUBMENUS`; solo las pruebas pasan otros.
 */
import { useId, useState } from 'react'
import { Outlet, useLocation } from 'react-router'
import { ChevronDown, ChevronLeft, ChevronRight, Menu } from 'lucide-react'
import { SelectorTema } from '@/components/SelectorTema'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { useAuth } from '@/features/auth/contract'
import { VersionInstalada } from '@/features/sistema'
import { NOMBRE_APLICACION } from '@/lib/useTituloDeDocumento'
import { cn } from '@/lib/utils'
import { EnlaceDeMenu } from './EnlaceDeMenu'
import {
  guardarMenuContraido,
  guardarSeccionesPlegadas,
  guardarSubmenusAbiertos,
  gruposDeMenu,
  leerMenuContraido,
  leerSeccionesPlegadas,
  leerSubmenusAbiertos,
  submenusDeLaRuta,
} from './menu'
import { MenuDePersona } from './MenuDePersona'
import { esSubmenu, MODULOS, SUBMENUS, type DefinicionDeSubmenu, type Modulo } from './modulos'
import { SubmenuDeMenu } from './SubmenuDeMenu'

interface MenuNavegacionProps {
  modulos: readonly Modulo[]
  submenus: readonly DefinicionDeSubmenu[]
  contraido?: boolean
  /** Sin esta función (el panel móvil) no se ofrece contraer. */
  alAlternar?: () => void
  alNavegar?: () => void
}

/** Contenido del menú: lo comparten la barra lateral y el panel móvil. */
function MenuNavegacion({ modulos, submenus, contraido = false, alAlternar, alNavegar }: MenuNavegacionProps) {
  const { usuario } = useAuth()
  const idBase = useId()
  const { pathname } = useLocation()

  const grupos = gruposDeMenu(modulos, usuario, undefined, submenus)
  // Secciones plegadas por la persona (se recuerdan). Con el menú contraído a iconos se muestran todas.
  const [plegadas, setPlegadas] = useState<string[]>(leerSeccionesPlegadas)
  // Submenús desplegados (se recuerdan). El que contiene la página con la que se entra arranca desplegado; si luego se
  // llega a otra página de un submenú plegado, el padre se resalta (`activo`) pero el menú no se mueve solo.
  const submenusActivos = submenusDeLaRuta(grupos, pathname)
  const [abiertos, setAbiertos] = useState<string[]>(() => {
    const recordados = leerSubmenusAbiertos()
    return [...recordados, ...submenusActivos.filter((clave) => !recordados.includes(clave))]
  })

  function alternarSeccion(clave: string) {
    const siguiente = plegadas.includes(clave) ? plegadas.filter((c) => c !== clave) : [...plegadas, clave]
    setPlegadas(siguiente)
    guardarSeccionesPlegadas(siguiente)
  }

  function recordarAbiertos(siguiente: string[]) {
    setAbiertos(siguiente)
    guardarSubmenusAbiertos(siguiente)
  }

  function alternarSubmenu(clave: string) {
    if (contraido && alAlternar) {
      // Contraído a iconos no caben los hijos: se expande el menú y se deja abierto este submenú.
      alAlternar()
      if (!abiertos.includes(clave)) recordarAbiertos([...abiertos, clave])
      return
    }
    recordarAbiertos(abiertos.includes(clave) ? abiertos.filter((c) => c !== clave) : [...abiertos, clave])
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {alAlternar && (
        <div className={cn('flex py-3', contraido ? 'justify-center px-2' : 'justify-end px-3')}>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 shrink-0"
            aria-label={contraido ? 'Expandir el menú lateral' : 'Contraer el menú lateral'}
            onClick={alAlternar}
          >
            {contraido ? <ChevronRight aria-hidden="true" /> : <ChevronLeft aria-hidden="true" />}
          </Button>
        </div>
      )}

      <nav
        aria-label="Navegación principal"
        className={cn('min-h-0 flex-1 overflow-y-auto pb-3', contraido ? 'px-2' : 'px-3')}
      >
        <ul>
          {grupos.map((grupo, posicion) => {
            const idRotulo = `${idBase}-${grupo.clave}`
            const idLista = `${idRotulo}-lista`
            const plegada = !contraido && plegadas.includes(grupo.clave)
            return (
              <li key={grupo.clave} className={cn(contraido && posicion > 0 && 'mt-2 border-t pt-2')}>
                {contraido ? (
                  <p id={idRotulo} className="sr-only">
                    {grupo.etiqueta}
                  </p>
                ) : (
                  <button
                    type="button"
                    id={idRotulo}
                    aria-expanded={!plegada}
                    aria-controls={idLista}
                    onClick={() => alternarSeccion(grupo.clave)}
                    className={cn(
                      'mt-2 flex min-h-9 w-full items-center justify-between rounded-md px-3 text-left',
                      'text-[11px] font-semibold tracking-wider text-muted-foreground uppercase',
                      'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                    )}
                  >
                    <span>{grupo.etiqueta}</span>
                    <ChevronDown
                      aria-hidden="true"
                      className={cn('size-4 shrink-0 transition-transform', plegada && '-rotate-90')}
                    />
                  </button>
                )}
                <ul id={idLista} aria-labelledby={idRotulo} className="space-y-1" hidden={plegada}>
                  {grupo.elementos.map((elemento) =>
                    esSubmenu(elemento) ? (
                      <li key={`submenu-${elemento.clave}`}>
                        <SubmenuDeMenu
                          submenu={elemento}
                          abierto={abiertos.includes(elemento.clave)}
                          activo={submenusActivos.includes(elemento.clave)}
                          contraido={contraido}
                          alAlternar={() => alternarSubmenu(elemento.clave)}
                          alNavegar={alNavegar}
                        />
                      </li>
                    ) : (
                      <li key={elemento.a}>
                        <EnlaceDeMenu elemento={elemento} contraido={contraido} alNavegar={alNavegar} />
                      </li>
                    ),
                  )}
                </ul>
              </li>
            )
          })}
        </ul>
      </nav>
      {usuario !== null && <VersionInstalada contraido={contraido} />}
    </div>
  )
}

interface AppLayoutProps {
  modulos?: readonly Modulo[]
  submenus?: readonly DefinicionDeSubmenu[]
}

/** Estructura de las pantallas: barra superior, menú (barra lateral o panel móvil) y contenido. */
export function AppLayout({ modulos = MODULOS, submenus = SUBMENUS }: AppLayoutProps) {
  const { usuario } = useAuth()
  const [menuAbierto, setMenuAbierto] = useState(false)
  const [contraido, setContraido] = useState(leerMenuContraido)

  function alternarMenu() {
    const siguiente = !contraido
    setContraido(siguiente)
    guardarMenuContraido(siguiente)
  }

  return (
    <div className="min-h-dvh bg-background">
      <a
        href="#contenido"
        className={cn(
          'sr-only z-50 rounded-md bg-primary px-3 py-2 text-primary-foreground',
          'focus:not-sr-only focus:fixed focus:top-3 focus:left-3',
        )}
      >
        Saltar al contenido
      </a>

      {/* Barra superior: en pantallas pequeñas también abre el menú en un panel lateral. */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background px-3 sm:gap-3 sm:px-4">
        <Sheet open={menuAbierto} onOpenChange={setMenuAbierto}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="size-11 shrink-0 lg:hidden" aria-label="Abrir el menú">
              <Menu aria-hidden="true" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="menu-lateral w-72 gap-0 bg-sidebar p-0 text-sidebar-foreground">
            <SheetHeader className="border-b px-4 py-3 pr-14">
              <SheetTitle>Menú</SheetTitle>
              <SheetDescription className="sr-only">Navegación principal de la aplicación</SheetDescription>
            </SheetHeader>
            <MenuNavegacion modulos={modulos} submenus={submenus} alNavegar={() => setMenuAbierto(false)} />
          </SheetContent>
        </Sheet>
        <p className="min-w-0 flex-1 truncate text-base font-semibold" title={NOMBRE_APLICACION}>
          {NOMBRE_APLICACION}
        </p>
        <SelectorTema />
        {usuario !== null && <MenuDePersona usuario={usuario} />}
      </header>

      {/* Escritorio: barra lateral fija (contraíble) bajo la barra superior. */}
      <aside
        className={cn(
          'menu-lateral fixed top-14 bottom-0 left-0 z-20 hidden flex-col lg:flex',
          'border-r bg-sidebar text-sidebar-foreground',
          contraido ? 'w-16' : 'w-72',
        )}
      >
        <MenuNavegacion modulos={modulos} submenus={submenus} contraido={contraido} alAlternar={alternarMenu} />
      </aside>

      <div className={contraido ? 'lg:pl-16' : 'lg:pl-72'}>
        <main
          id="contenido"
          tabIndex={-1}
          className="mx-auto w-full max-w-screen-2xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8"
        >
          <Outlet />
        </main>
      </div>
    </div>
  )
}
