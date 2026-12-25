/**
 * La barra de filtros común de las listas: el buscador y el resto de los filtros.
 *
 * En escritorio todo va en una fila que se parte en líneas. En pantallas compactas (teléfono y tableta) el
 * buscador se queda arriba y el resto de los filtros pasan a una hoja inferior (`Sheet`) que se abre con
 * «Filtros» y dice cuántos hay activos, para no ocupar media pantalla. Cada lista decide QUÉ filtros hay
 * (`campos`); aquí solo se decide dónde se ponen.
 */
import type { ReactNode } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'

interface BarraDeFiltrosProps {
  buscador: ReactNode
  /** Los filtros que no son el buscador, con las mismas etiquetas en la barra y en la hoja. */
  campos: ReactNode
  /** Pantalla compacta: los filtros van en una hoja inferior. */
  compacta: boolean
  /** Cuántos de los filtros de la hoja se apartan del valor inicial. */
  activos: number
  /** Hay algo que «limpiar» (buscador incluido). */
  hayFiltros: boolean
  alLimpiar: () => void
  /** Oculta «Limpiar filtros» cuando el estado vacío de la lista ya lo ofrece. */
  mostrarLimpiar: boolean
  /** Lo que dice la hoja bajo su título: «Elige qué registros ver. Los cambios se aplican al instante.» */
  descripcion: string
}

export function BarraDeFiltros({
  buscador,
  campos,
  compacta,
  activos,
  hayFiltros,
  alLimpiar,
  mostrarLimpiar,
  descripcion,
}: BarraDeFiltrosProps) {
  if (compacta) {
    return (
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">{buscador}</div>
        <Sheet>
          <SheetTrigger asChild>
            <Button type="button" variant="outline" className="h-11 shrink-0 px-3">
              <SlidersHorizontal aria-hidden="true" data-icon="inline-start" />
              Filtros
              {activos > 0 && (
                <>
                  <span className="sr-only">: {activos === 1 ? '1 activo' : `${String(activos)} activos`}</span>
                  <Badge aria-hidden="true" variant="secondary">
                    {activos}
                  </Badge>
                </>
              )}
            </Button>
          </SheetTrigger>
          <SheetContent side="bottom" showCloseButton={false} className="max-h-[85dvh] overflow-y-auto">
            <SheetHeader>
              <SheetTitle>Filtros</SheetTitle>
              <SheetDescription>{descripcion}</SheetDescription>
            </SheetHeader>
            <div className="grid gap-4 px-4">{campos}</div>
            <SheetFooter>
              {hayFiltros && (
                <Button type="button" variant="outline" className="h-11" onClick={alLimpiar}>
                  Limpiar filtros
                </Button>
              )}
              <SheetClose asChild>
                <Button type="button" className="h-11">
                  Cerrar
                </Button>
              </SheetClose>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="min-w-56 flex-1 sm:max-w-sm">{buscador}</div>
      {campos}
      {mostrarLimpiar && hayFiltros && (
        <Button type="button" variant="ghost" className="pointer-coarse:h-11" onClick={alLimpiar}>
          Limpiar filtros
        </Button>
      )}
    </div>
  )
}
