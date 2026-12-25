/**
 * Un submenú desplegable del menú lateral (`AppLayout`): el padre es un botón (`aria-expanded` y `aria-controls`)
 * con su icono y una flecha, y los hijos son enlaces indentados debajo, en una lista que lleva el nombre del padre.
 *
 * Con el menú contraído a iconos no hay sitio para los hijos: solo se ve el botón del padre (con su nombre accesible) y
 * al pulsarlo `AppLayout` expande el menú y abre este submenú.
 */
import { useId } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { EnlaceDeMenu } from './EnlaceDeMenu'
import type { SubmenuNav } from './modulos'

interface SubmenuDeMenuProps {
  submenu: SubmenuNav
  /** Desplegado por la persona (o porque la página actual es de uno de sus hijos). */
  abierto: boolean
  /** La página actual es de uno de sus hijos: si está plegado, el padre se resalta para no perder la posición. */
  activo: boolean
  contraido: boolean
  alAlternar: () => void
  alNavegar?: () => void
}

/** El padre (botón) y la lista de hijos de un submenú. */
export function SubmenuDeMenu({ submenu, abierto, activo, contraido, alAlternar, alNavegar }: SubmenuDeMenuProps) {
  const idBase = useId()
  const idBoton = `${idBase}-boton`
  const idLista = `${idBase}-lista`
  const { etiqueta, icono: Icono, hijos } = submenu
  // Contraído a iconos los hijos no caben: el botón se ve plegado aunque el submenú esté abierto.
  const desplegado = abierto && !contraido
  return (
    <>
      <button
        type="button"
        id={idBoton}
        aria-expanded={desplegado}
        aria-controls={idLista}
        onClick={alAlternar}
        title={contraido ? etiqueta : undefined}
        className={cn(
          'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium transition-colors',
          contraido && 'justify-center px-0',
          activo && !desplegado
            ? 'bg-sidebar-accent font-semibold text-sidebar-accent-foreground'
            : 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
        )}
      >
        <Icono aria-hidden="true" className="size-4 shrink-0" />
        <span className={cn('min-w-0 flex-1 truncate', contraido && 'sr-only')}>{etiqueta}</span>
        {!contraido && (
          <ChevronDown
            aria-hidden="true"
            className={cn('size-4 shrink-0 transition-transform', !desplegado && '-rotate-90')}
          />
        )}
      </button>
      <ul id={idLista} aria-labelledby={idBoton} className="mt-1 ml-5 space-y-1 border-l pl-2" hidden={!desplegado}>
        {hijos.map((hijo) => (
          <li key={hijo.a}>
            <EnlaceDeMenu elemento={hijo} contraido={false} alNavegar={alNavegar} />
          </li>
        ))}
      </ul>
    </>
  )
}
