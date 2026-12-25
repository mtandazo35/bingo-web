/**
 * Un enlace del menú lateral (`AppLayout`): el de una sección o el de un hijo de un submenú.
 * Contraído solo se ve el icono; el nombre sigue ahí para lectores de pantalla.
 */
import { NavLink } from 'react-router'
import { cn } from '@/lib/utils'
import type { ElementoNav } from './modulos'

interface EnlaceDeMenuProps {
  elemento: ElementoNav
  contraido: boolean
  alNavegar?: () => void
}

/** Un elemento del menú. Contraído solo se ve el icono; el nombre sigue ahí para lectores de pantalla. */
export function EnlaceDeMenu({ elemento, contraido, alNavegar }: EnlaceDeMenuProps) {
  const { a, etiqueta, icono: Icono, exacto, insignia: Insignia } = elemento
  return (
    <NavLink
      to={a}
      end={exacto}
      onClick={alNavegar}
      title={contraido ? etiqueta : undefined}
      className={({ isActive }) =>
        cn(
          'relative flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
          contraido && 'justify-center px-0',
          // Activo: fondo resaltado y barra de acento a la izquierda (no solo color: también cambia el peso).
          isActive
            ? [
                'bg-sidebar-accent font-semibold text-sidebar-accent-foreground',
                'shadow-[inset_3px_0_0_var(--sidebar-ring)]',
              ]
            : 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
        )
      }
    >
      <Icono aria-hidden="true" className="size-4 shrink-0" />
      <span className={cn('min-w-0 truncate', contraido && 'sr-only')}>{etiqueta}</span>
      {Insignia !== undefined && <Insignia contraido={contraido} />}
    </NavLink>
  )
}
