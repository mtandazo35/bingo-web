/**
 * Selector del tema de la interfaz: Claro, Oscuro o Sistema (el del equipo). Tres botones de alternancia; el
 * activo lleva `aria-pressed`. En pantallas estrechas (menos de 640 px) se ven solo los iconos —el nombre sigue
 * ahí para lectores de pantalla— y cada botón mide 44 px.
 */
import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react'
import { useTema, type Tema } from '@/lib/tema'
import { cn } from '@/lib/utils'

const OPCIONES: { valor: Tema; etiqueta: string; icono: LucideIcon }[] = [
  { valor: 'claro', etiqueta: 'Claro', icono: Sun },
  { valor: 'oscuro', etiqueta: 'Oscuro', icono: Moon },
  { valor: 'sistema', etiqueta: 'Sistema', icono: Monitor },
]

export function SelectorTema({ className }: { className?: string }) {
  const { tema, cambiar } = useTema()

  return (
    <div
      role="group"
      aria-label="Tema de la interfaz"
      className={cn('grid grid-cols-3 gap-1 rounded-lg bg-muted p-1', className)}
    >
      {OPCIONES.map(({ valor, etiqueta, icono: Icono }) => {
        const activo = tema === valor
        return (
          <button
            key={valor}
            type="button"
            aria-pressed={activo}
            onClick={() => cambiar(valor)}
            className={cn(
              'flex min-h-10 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors',
              'pointer-coarse:min-h-11 max-sm:min-h-11 max-sm:min-w-11',
              activo
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Icono aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="max-sm:sr-only">{etiqueta}</span>
          </button>
        )
      })}
    </div>
  )
}
