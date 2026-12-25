/**
 * Los estados de «sin datos todavía» de toda lista: cargando y vacía. El tercero, el error al cargar, es
 * `ErrorDeCarga`. Mismo aspecto y mismos roles accesibles en todos los módulos.
 */
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Skeleton } from '@/components/ui/skeleton'

interface CargandoListaProps {
  /** Texto para lectores de pantalla: «Cargando usuarios…». */
  texto: string
  /** Cantidad de filas de esqueleto (por defecto 6). */
  filas?: number
}

/** Esqueleto de la lista mientras llegan los datos (`role="status"` con el texto oculto a la vista). */
export function CargandoLista({ texto, filas = 6 }: CargandoListaProps) {
  return (
    <div role="status" className="space-y-2">
      <span className="sr-only">{texto}</span>
      {Array.from({ length: filas }, (_, i) => (
        <Skeleton key={i} className="h-11 w-full" />
      ))}
    </div>
  )
}

interface ListaVaciaProps {
  icono: LucideIcon
  /** «Todavía no hay usuarios» o, con filtros, «Ningún usuario coincide con los filtros». */
  titulo: string
  descripcion: string
  /** Acción opcional (p. ej. el botón «Nuevo usuario» si la persona puede crear, o «Limpiar filtros»). */
  children?: ReactNode
}

/** Lista sin filas: con filtros se sugiere «Limpiar filtros»; sin ellos, cómo crear la primera. */
export function ListaVacia({ icono: Icono, titulo, descripcion, children }: ListaVaciaProps) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-12 text-center">
      <Icono aria-hidden="true" className="size-8 text-muted-foreground" />
      <h2 className="text-base font-medium">{titulo}</h2>
      <p className="max-w-prose text-sm text-muted-foreground">{descripcion}</p>
      {children}
    </div>
  )
}
